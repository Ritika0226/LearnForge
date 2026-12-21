import { Request, Response, NextFunction } from 'express';
import { verifyAuthToken, UserRole } from '../utils/crypto.js';
import { unauthorized } from '../utils/errors.js';
import { query } from '../db/pool.js';
import { RowDataPacket } from 'mysql2/promise';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  isActive: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export const AUTH_COOKIE_NAME = 'lms_token';

interface UserRow extends RowDataPacket {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  is_active: number;
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const token = req.cookies?.[AUTH_COOKIE_NAME];
    if (!token || typeof token !== 'string') {
      throw unauthorized('Authentication required');
    }

    const payload = verifyAuthToken(token);
    const rows = await query<UserRow[]>(
      'SELECT id, name, email, role, is_active FROM users WHERE id = ? LIMIT 1',
      [payload.sub]
    );

    if (rows.length === 0 || !rows[0].is_active) {
      throw unauthorized('Account is invalid or deactivated');
    }

    req.user = {
      id: rows[0].id,
      name: rows[0].name,
      email: rows[0].email,
      role: rows[0].role,
      isActive: Boolean(rows[0].is_active),
    };
    next();
  } catch (err) {
    next(unauthorized('Authentication required'));
  }
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const token = req.cookies?.[AUTH_COOKIE_NAME];
    if (token && typeof token === 'string') {
      const payload = verifyAuthToken(token);
      const rows = await query<UserRow[]>(
        'SELECT id, name, email, role, is_active FROM users WHERE id = ? LIMIT 1',
        [payload.sub]
      );
      if (rows.length > 0 && rows[0].is_active) {
        req.user = {
          id: rows[0].id,
          name: rows[0].name,
          email: rows[0].email,
          role: rows[0].role,
          isActive: Boolean(rows[0].is_active),
        };
      }
    }
  } catch {
    // Ignore invalid optional token
  }
  next();
}
