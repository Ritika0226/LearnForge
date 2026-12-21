import { Router } from 'express';
import { z } from 'zod';
import { RowDataPacket } from 'mysql2/promise';
import { execute, query } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/roles.js';
import { validate } from '../middleware/validate.js';
import { newId } from '../utils/crypto.js';
import { forbidden, notFound } from '../utils/errors.js';

const router = Router();
const courseIdParam = z.object({ courseId: z.string().uuid() });
const idParam = z.object({ id: z.string().uuid() });
const bodySchema = z.object({
  title: z.string().trim().min(3).max(200),
  body: z.string().trim().min(5).max(3000),
});

router.post(
  '/courses/:courseId/announcements',
  requireAuth,
  requireRole('INSTRUCTOR', 'ADMIN'),
  validate({ params: courseIdParam, body: bodySchema }),
  async (req, res, next) => {
    try {
      const [course] = await query<RowDataPacket[]>('SELECT instructor_id FROM courses WHERE id = ? LIMIT 1', [req.params.courseId]);
      if (!course) throw notFound('Course not found');
      if (req.user!.role !== 'ADMIN' && course.instructor_id !== req.user!.id) {
        throw forbidden('You do not own this course');
      }

      const id = newId();
      await execute(
        'INSERT INTO announcements (id, course_id, author_id, title, body) VALUES (?, ?, ?, ?, ?)',
        [id, req.params.courseId, req.user!.id, req.body.title, req.body.body]
      );
      const [announcement] = await query<RowDataPacket[]>(
        `SELECT a.*, u.name AS author_name FROM announcements a JOIN users u ON u.id = a.author_id WHERE a.id = ?`,
        [id]
      );
      res.status(201).json({ announcement });
    } catch (err) {
      next(err);
    }
  }
);

router.delete('/announcements/:id', requireAuth, requireRole('INSTRUCTOR', 'ADMIN'), validate({ params: idParam }), async (req, res, next) => {
  try {
    const [row] = await query<RowDataPacket[]>(
      `SELECT a.id, c.instructor_id FROM announcements a JOIN courses c ON c.id = a.course_id WHERE a.id = ? LIMIT 1`,
      [req.params.id]
    );
    if (!row) throw notFound('Announcement not found');
    if (req.user!.role !== 'ADMIN' && row.instructor_id !== req.user!.id) {
      throw forbidden('You do not own this announcement');
    }
    await execute('DELETE FROM announcements WHERE id = ?', [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
