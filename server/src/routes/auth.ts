import { Router } from 'express';
import { z } from 'zod';
import { RowDataPacket } from 'mysql2/promise';
import { execute, query } from '../db/pool.js';
import { validate } from '../middleware/validate.js';
import { authLimiter } from '../middleware/rateLimit.js';
import { AUTH_COOKIE_NAME, requireAuth } from '../middleware/auth.js';
import {
  generateRandomToken,
  hashPassword,
  hashToken,
  newId,
  signAuthToken,
  verifyPassword,
} from '../utils/crypto.js';
import { badRequest, conflict, unauthorized } from '../utils/errors.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { logAudit } from '../utils/audit.js';

const router = Router();

const MAX_FAILED_LOGINS = 5;
const LOCK_MINUTES = 15;

const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters.')
    .max(120, 'Full name must be at most 120 characters.'),
  email: z
    .string()
    .trim()
    .email('Please enter a valid email address.')
    .max(255)
    .toLowerCase(),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters.')
    .max(100, 'Password must be at most 100 characters.'),
  role: z.enum(['STUDENT', 'INSTRUCTOR']).default('STUDENT'),
});

const loginSchema = z.object({
  email: z.string().trim().email().max(255).toLowerCase(),
  password: z.string().min(1).max(100),
});

const forgotSchema = z.object({
  email: z.string().trim().email().max(255).toLowerCase(),
});

const resetSchema = z.object({
  token: z.string().min(10).max(200),
  newPassword: z.string().min(8).max(100),
});

interface UserRow extends RowDataPacket {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  role: 'ADMIN' | 'INSTRUCTOR' | 'STUDENT';
  is_active: number;
  failed_logins: number;
  locked_until: Date | null;
}

function setAuthCookie(res: import('express').Response, token: string): void {
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: env.isProd ? 'none' : 'lax',
    secure: env.isProd,
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

router.post('/register', authLimiter, validate({ body: registerSchema }), async (req, res, next) => {
  try {
    const { name, email, password, role } = req.body;
    const existing = await query<RowDataPacket[]>('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
    if (existing.length > 0) {
      throw conflict('An account with this email already exists.');
    }

    const id = newId();
    const passwordHash = await hashPassword(password);
    await execute(
      'INSERT INTO users (id, name, email, password_hash, role, is_active) VALUES (?, ?, ?, ?, ?, TRUE)',
      [id, name, email, passwordHash, role]
    );

    const token = signAuthToken({ sub: id, role, email });
    setAuthCookie(res, token);

    await logAudit({
      actorId: id,
      action: 'USER_REGISTER',
      entityType: 'user',
      entityId: id,
      metadata: { role },
      ipAddress: req.ip,
    });

    res.status(201).json({
      user: { id, name, email, role, isActive: true },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/login', authLimiter, validate({ body: loginSchema }), async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const rows = await query<UserRow[]>(
      `SELECT id, name, email, password_hash, role, is_active, failed_logins, locked_until
       FROM users WHERE email = ? LIMIT 1`,
      [email]
    );

    if (rows.length === 0) {
      throw unauthorized('Invalid email or password.');
    }

    const user = rows[0];
    if (!user.is_active) {
      throw unauthorized('Account is deactivated. Please contact an administrator.');
    }

    if (user.locked_until && new Date(user.locked_until).getTime() > Date.now()) {
      throw unauthorized('Account temporarily locked due to repeated failed attempts. Try again later.');
    }

    const valid = await verifyPassword(password, user.password_hash);
    if (!valid) {
      const nextFails = user.failed_logins + 1;
      if (nextFails >= MAX_FAILED_LOGINS) {
        await execute(
          'UPDATE users SET failed_logins = ?, locked_until = DATE_ADD(UTC_TIMESTAMP(3), INTERVAL ? MINUTE) WHERE id = ?',
          [nextFails, LOCK_MINUTES, user.id]
        );
      } else {
        await execute('UPDATE users SET failed_logins = ? WHERE id = ?', [nextFails, user.id]);
      }
      throw unauthorized('Invalid email or password.');
    }

    await execute('UPDATE users SET failed_logins = 0, locked_until = NULL WHERE id = ?', [user.id]);
    const token = signAuthToken({ sub: user.id, role: user.role, email: user.email });
    setAuthCookie(res, token);

    res.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        isActive: Boolean(user.is_active),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', (_req, res) => {
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    sameSite: env.isProd ? 'none' : 'lax',
    secure: env.isProd,
    path: '/',
  });
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

router.post('/forgot-password', authLimiter, validate({ body: forgotSchema }), async (req, res, next) => {
  try {
    const { email } = req.body;
    const rows = await query<RowDataPacket[]>('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
    if (rows.length > 0) {
      const { raw, hash } = generateRandomToken();
      await execute(
        'UPDATE users SET reset_token_hash = ?, reset_token_expires_at = DATE_ADD(UTC_TIMESTAMP(3), INTERVAL 1 HOUR) WHERE id = ?',
        [hash, rows[0].id]
      );
      // Stub email delivery to server logs in development
      logger.info({ email, resetTokenPreview: env.isProd ? '[HIDDEN]' : raw }, 'Password reset token issued');
    }
    res.json({ message: 'If an account exists for that email, a password reset link has been sent.' });
  } catch (err) {
    next(err);
  }
});

router.post('/reset-password', authLimiter, validate({ body: resetSchema }), async (req, res, next) => {
  try {
    const { token, newPassword } = req.body;
    const hash = hashToken(token);
    const rows = await query<RowDataPacket[]>(
      `SELECT id FROM users
       WHERE reset_token_hash = ? AND reset_token_expires_at > UTC_TIMESTAMP(3)
       LIMIT 1`,
      [hash]
    );
    if (rows.length === 0) {
      throw badRequest('Invalid or expired password reset token.');
    }
    const newHash = await hashPassword(newPassword);
    await execute(
      'UPDATE users SET password_hash = ?, reset_token_hash = NULL, reset_token_expires_at = NULL, failed_logins = 0, locked_until = NULL WHERE id = ?',
      [newHash, rows[0].id]
    );
    res.json({ message: 'Password updated successfully.' });
  } catch (err) {
    next(err);
  }
});

export default router;
