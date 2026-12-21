import { Router } from 'express';
import { z } from 'zod';
import { RowDataPacket } from 'mysql2/promise';
import { execute, query } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/roles.js';
import { validate } from '../middleware/validate.js';
import { aiLimiter } from '../middleware/rateLimit.js';
import { newId } from '../utils/crypto.js';
import { badRequest, forbidden, notFound } from '../utils/errors.js';
import { getAIProvider } from '../ai/pipeline.js';

const router = Router();
const courseIdParam = z.object({ courseId: z.string().uuid() });
const idParam = z.object({ id: z.string().uuid() });

router.get('/courses/:courseId/flashcards', requireAuth, validate({ params: courseIdParam }), async (req, res, next) => {
  try {
    const [course] = await query<RowDataPacket[]>('SELECT instructor_id, status FROM courses WHERE id = ? LIMIT 1', [req.params.courseId]);
    if (!course) throw notFound('Course not found');
    const isOwner = req.user!.id === course.instructor_id || req.user!.role === 'ADMIN';

    const statusFilter = isOwner ? '' : "AND f.status = 'APPROVED'";
    const rows = await query<RowDataPacket[]>(
      `SELECT f.*, COALESCE(fp.status, 'NEW') AS progress_status
       FROM flashcards f
       LEFT JOIN flashcard_progress fp ON fp.flashcard_id = f.id AND fp.user_id = ?
       WHERE f.course_id = ? ${statusFilter}
       ORDER BY f.created_at DESC`,
      [req.user!.id, req.params.courseId]
    );
    res.json({ flashcards: rows });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/courses/:courseId/flashcards',
  requireAuth,
  requireRole('INSTRUCTOR', 'ADMIN'),
  validate({
    params: courseIdParam,
    body: z.object({
      front: z.string().trim().min(3).max(300),
      back: z.string().trim().min(3).max(800),
    }),
  }),
  async (req, res, next) => {
    try {
      const [course] = await query<RowDataPacket[]>('SELECT instructor_id FROM courses WHERE id = ? LIMIT 1', [req.params.courseId]);
      if (!course) throw notFound('Course not found');
      if (req.user!.role !== 'ADMIN' && course.instructor_id !== req.user!.id) throw forbidden('Not course owner');

      const id = newId();
      await execute(
        `INSERT INTO flashcards (id, course_id, front, back, status, ai_generated)
         VALUES (?, ?, ?, ?, 'APPROVED', FALSE)`,
        [id, req.params.courseId, req.body.front, req.body.back]
      );
      const [card] = await query<RowDataPacket[]>('SELECT * FROM flashcards WHERE id = ?', [id]);
      res.status(201).json({ flashcard: card });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/courses/:courseId/flashcards/generate',
  requireAuth,
  requireRole('INSTRUCTOR', 'ADMIN'),
  aiLimiter,
  validate({ params: courseIdParam, body: z.object({ count: z.coerce.number().int().min(3).max(15).default(6) }) }),
  async (req, res, next) => {
    try {
      const [course] = await query<RowDataPacket[]>('SELECT instructor_id FROM courses WHERE id = ? LIMIT 1', [req.params.courseId]);
      if (!course) throw notFound('Course not found');
      if (req.user!.role !== 'ADMIN' && course.instructor_id !== req.user!.id) throw forbidden('Not course owner');

      const chunks = await query<RowDataPacket[]>(
        'SELECT * FROM material_chunks WHERE course_id = ? ORDER BY chunk_index ASC LIMIT 8',
        [req.params.courseId]
      );
      if (chunks.length === 0) throw badRequest('Upload course materials before generating flashcards.');

      const provider = getAIProvider();
      const generated = await provider.generateFlashcards({
        count: req.body.count,
        chunks: chunks.map((r) => ({
          id: r.id,
          materialId: r.material_id,
          courseId: r.course_id,
          chunkIndex: r.chunk_index,
          content: r.content,
          tokenEstimate: r.token_estimate,
        })),
      });

      for (const card of generated.flashcards) {
        await execute(
          `INSERT INTO flashcards (id, course_id, front, back, source_chunk_id, status, ai_generated)
           VALUES (?, ?, ?, ?, ?, 'PENDING', TRUE)`,
          [newId(), req.params.courseId, card.front, card.back, card.sourceChunkId]
        );
      }

      res.status(201).json({ generatedCount: generated.flashcards.length });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/flashcards/:id/status',
  requireAuth,
  requireRole('INSTRUCTOR', 'ADMIN'),
  validate({ params: idParam, body: z.object({ status: z.enum(['APPROVED', 'REJECTED', 'PENDING']) }) }),
  async (req, res, next) => {
    try {
      await execute('UPDATE flashcards SET status = ? WHERE id = ?', [req.body.status, req.params.id]);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/flashcards/:id/progress',
  requireAuth,
  validate({ params: idParam, body: z.object({ status: z.enum(['NEW', 'KNOWN', 'NEEDS_REVIEW']) }) }),
  async (req, res, next) => {
    try {
      await execute(
        `INSERT INTO flashcard_progress (id, user_id, flashcard_id, status)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE status = VALUES(status)`,
        [newId(), req.user!.id, req.params.id, req.body.status]
      );
      res.json({ ok: true, status: req.body.status });
    } catch (err) {
      next(err);
    }
  }
);

router.delete('/flashcards/:id', requireAuth, requireRole('INSTRUCTOR', 'ADMIN'), validate({ params: idParam }), async (req, res, next) => {
  try {
    await execute('DELETE FROM flashcards WHERE id = ?', [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
