import { Router } from 'express';
import { z } from 'zod';
import { RowDataPacket } from 'mysql2/promise';
import { execute, query } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/roles.js';
import { validate } from '../middleware/validate.js';
import { badRequest, notFound } from '../utils/errors.js';
import { logAudit } from '../utils/audit.js';

const router = Router();
router.use(requireAuth, requireRole('ADMIN'));

const idParam = z.object({ id: z.string().uuid() });

router.get('/users', async (req, res, next) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const where = search ? 'WHERE name LIKE ? OR email LIKE ?' : '';
    const params = search ? [`%${search}%`, `%${search}%`] : [];
    const users = await query<RowDataPacket[]>(
      `SELECT id, name, email, role, is_active, failed_logins, locked_until, created_at
       FROM users ${where} ORDER BY created_at DESC LIMIT 200`,
      params
    );
    res.json({ users });
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/users/:id/role',
  validate({ params: idParam, body: z.object({ role: z.enum(['ADMIN', 'INSTRUCTOR', 'STUDENT']) }) }),
  async (req, res, next) => {
    try {
      const [user] = await query<RowDataPacket[]>('SELECT id, role FROM users WHERE id = ? LIMIT 1', [req.params.id]);
      if (!user) throw notFound('User not found');

      await execute('UPDATE users SET role = ? WHERE id = ?', [req.body.role, req.params.id]);
      await logAudit({
        actorId: req.user!.id,
        action: 'ADMIN_ROLE_CHANGE',
        entityType: 'user',
        entityId: req.params.id,
        metadata: { oldRole: user.role, newRole: req.body.role },
        ipAddress: req.ip,
      });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/users/:id/active',
  validate({ params: idParam, body: z.object({ isActive: z.boolean() }) }),
  async (req, res, next) => {
    try {
      if (req.params.id === req.user!.id && !req.body.isActive) {
        throw badRequest('You cannot deactivate your own admin account.');
      }
      await execute('UPDATE users SET is_active = ? WHERE id = ?', [req.body.isActive, req.params.id]);
      await logAudit({
        actorId: req.user!.id,
        action: req.body.isActive ? 'ADMIN_ACTIVATE_USER' : 'ADMIN_DEACTIVATE_USER',
        entityType: 'user',
        entityId: req.params.id,
        ipAddress: req.ip,
      });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/courses', async (_req, res, next) => {
  try {
    const courses = await query<RowDataPacket[]>(
      `SELECT c.*, u.name AS instructor_name,
              (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id) AS enrollment_count,
              (SELECT COUNT(*) FROM materials m WHERE m.course_id = c.id) AS material_count
       FROM courses c JOIN users u ON u.id = c.instructor_id
       ORDER BY c.created_at DESC`
    );
    res.json({ courses });
  } catch (err) {
    next(err);
  }
});

router.get('/audit-logs', async (_req, res, next) => {
  try {
    const logs = await query<RowDataPacket[]>(
      `SELECT l.*, u.name AS actor_name, u.email AS actor_email
       FROM audit_logs l LEFT JOIN users u ON u.id = l.actor_id
       ORDER BY l.created_at DESC LIMIT 200`
    );
    res.json({ logs });
  } catch (err) {
    next(err);
  }
});

export default router;
