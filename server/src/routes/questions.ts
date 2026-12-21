import { Router } from 'express';
import { z } from 'zod';
import { RowDataPacket } from 'mysql2/promise';
import { execute, query, withTransaction } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/roles.js';
import { validate } from '../middleware/validate.js';
import { aiLimiter } from '../middleware/rateLimit.js';
import { newId } from '../utils/crypto.js';
import { badRequest, forbidden, notFound } from '../utils/errors.js';
import { logAudit } from '../utils/audit.js';
import { runQuestionGenerationPipeline } from '../ai/pipeline.js';

const router = Router();

const idParam = z.object({ id: z.string().uuid() });
const quizIdParam = z.object({ quizId: z.string().uuid() });
const courseIdParam = z.object({ courseId: z.string().uuid() });

const questionSchema = z.object({
  type: z.enum(['MCQ', 'TRUE_FALSE', 'MULTI_SELECT']),
  text: z.string().trim().min(5).max(800),
  options: z.array(z.string().trim().min(1).max(300)).min(2).max(6),
  correctIndexes: z.array(z.number().int().min(0).max(5)).min(1).max(5),
  explanation: z.string().trim().min(2).max(1000).default('Instructor provided explanation.'),
  difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']).default('MEDIUM'),
  topicTag: z.string().trim().max(100).optional().nullable(),
  bloomLevel: z.string().trim().max(50).optional().nullable(),
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).optional(),
});

const bulkStatusSchema = z.object({
  questionIds: z.array(z.string().uuid()).min(1).max(100),
  status: z.enum(['APPROVED', 'REJECTED', 'PENDING']),
});

async function assertQuestionOwnerOrAdmin(questionId: string, userId: string, role: string) {
  const [q] = await query<RowDataPacket[]>(
    `SELECT q.*, c.instructor_id FROM questions q JOIN courses c ON c.id = q.course_id WHERE q.id = ? LIMIT 1`,
    [questionId]
  );
  if (!q) throw notFound('Question not found');
  if (role !== 'ADMIN' && q.instructor_id !== userId) throw forbidden('You do not own this question');
  return q;
}

// Add manual question to quiz
router.post(
  '/quizzes/:quizId/questions',
  requireAuth,
  requireRole('INSTRUCTOR', 'ADMIN'),
  validate({ params: quizIdParam, body: questionSchema }),
  async (req, res, next) => {
    try {
      const [quiz] = await query<RowDataPacket[]>(
        `SELECT q.id, q.course_id, c.instructor_id FROM quizzes q JOIN courses c ON c.id = q.course_id WHERE q.id = ? LIMIT 1`,
        [req.params.quizId]
      );
      if (!quiz) throw notFound('Quiz not found');
      if (req.user!.role !== 'ADMIN' && quiz.instructor_id !== req.user!.id) {
        throw forbidden('You do not own this quiz');
      }

      const [maxOrder] = await query<RowDataPacket[]>(
        'SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM questions WHERE quiz_id = ?',
        [quiz.id]
      );

      const id = newId();
      const b = req.body;
      await execute(
        `INSERT INTO questions
         (id, quiz_id, course_id, type, text, options, correct_indexes, explanation, difficulty,
          topic_tag, bloom_level, status, ai_generated, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, FALSE, ?)`,
        [
          id,
          quiz.id,
          quiz.course_id,
          b.type,
          b.text,
          JSON.stringify(b.options),
          JSON.stringify(b.correctIndexes),
          b.explanation,
          b.difficulty,
          b.topicTag ?? null,
          b.bloomLevel ?? null,
          b.status ?? 'APPROVED',
          Number(maxOrder.max_order) + 1,
        ]
      );

      const [question] = await query<RowDataPacket[]>('SELECT * FROM questions WHERE id = ?', [id]);
      res.status(201).json({ question });
    } catch (err) {
      next(err);
    }
  }
);

// Update question
router.put(
  '/questions/:id',
  requireAuth,
  requireRole('INSTRUCTOR', 'ADMIN'),
  validate({ params: idParam, body: questionSchema.partial() }),
  async (req, res, next) => {
    try {
      await assertQuestionOwnerOrAdmin(req.params.id, req.user!.id, req.user!.role);
      const b = req.body;
      const fields: string[] = [];
      const params: unknown[] = [];

      if (b.type !== undefined) { fields.push('type = ?'); params.push(b.type); }
      if (b.text !== undefined) { fields.push('text = ?'); params.push(b.text); }
      if (b.options !== undefined) { fields.push('options = ?'); params.push(JSON.stringify(b.options)); }
      if (b.correctIndexes !== undefined) { fields.push('correct_indexes = ?'); params.push(JSON.stringify(b.correctIndexes)); }
      if (b.explanation !== undefined) { fields.push('explanation = ?'); params.push(b.explanation); }
      if (b.difficulty !== undefined) { fields.push('difficulty = ?'); params.push(b.difficulty); }
      if (b.topicTag !== undefined) { fields.push('topic_tag = ?'); params.push(b.topicTag); }
      if (b.bloomLevel !== undefined) { fields.push('bloom_level = ?'); params.push(b.bloomLevel); }
      if (b.status !== undefined) { fields.push('status = ?'); params.push(b.status); }

      if (fields.length > 0) {
        params.push(req.params.id);
        await execute(`UPDATE questions SET ${fields.join(', ')} WHERE id = ?`, params);
      }

      const [question] = await query<RowDataPacket[]>('SELECT * FROM questions WHERE id = ?', [req.params.id]);
      res.json({ question });
    } catch (err) {
      next(err);
    }
  }
);

// Bulk approve / reject questions (wrapped in a transaction)
router.post(
  '/quizzes/:quizId/questions/bulk-status',
  requireAuth,
  requireRole('INSTRUCTOR', 'ADMIN'),
  validate({ params: quizIdParam, body: bulkStatusSchema }),
  async (req, res, next) => {
    try {
      const [quiz] = await query<RowDataPacket[]>(
        `SELECT q.id, c.instructor_id FROM quizzes q JOIN courses c ON c.id = q.course_id WHERE q.id = ? LIMIT 1`,
        [req.params.quizId]
      );
      if (!quiz) throw notFound('Quiz not found');
      if (req.user!.role !== 'ADMIN' && quiz.instructor_id !== req.user!.id) {
        throw forbidden('You do not own this quiz');
      }

      const { questionIds, status } = req.body;
      let updatedCount = 0;

      await withTransaction(async (conn) => {
        const placeholders = questionIds.map(() => '?').join(',');
        const [result] = await conn.execute<import('mysql2/promise').ResultSetHeader>(
          `UPDATE questions SET status = ? WHERE quiz_id = ? AND id IN (${placeholders})`,
          [status, quiz.id, ...questionIds]
        );
        updatedCount = result.affectedRows;
      });

      await logAudit({
        actorId: req.user!.id,
        action: `QUESTIONS_BULK_${status}`,
        entityType: 'quiz',
        entityId: quiz.id,
        metadata: { count: updatedCount },
        ipAddress: req.ip,
      });

      res.json({ ok: true, updatedCount });
    } catch (err) {
      next(err);
    }
  }
);

// Regenerate a single question using its source chunk
router.post(
  '/questions/:id/regenerate',
  requireAuth,
  requireRole('INSTRUCTOR', 'ADMIN'),
  aiLimiter,
  validate({ params: idParam }),
  async (req, res, next) => {
    try {
      const q = await assertQuestionOwnerOrAdmin(req.params.id, req.user!.id, req.user!.role);

      let chunks = await query<RowDataPacket[]>(
        q.source_chunk_id
          ? 'SELECT * FROM material_chunks WHERE id = ? LIMIT 1'
          : 'SELECT * FROM material_chunks WHERE course_id = ? ORDER BY chunk_index ASC LIMIT 2',
        [q.source_chunk_id ? q.source_chunk_id : q.course_id]
      );

      if (chunks.length === 0) {
        throw badRequest('No source material chunk available to regenerate this question.');
      }

      const result = await runQuestionGenerationPipeline({
        chunks: chunks.map((r) => ({
          id: r.id,
          materialId: r.material_id,
          courseId: r.course_id,
          chunkIndex: r.chunk_index,
          content: r.content,
          tokenEstimate: r.token_estimate,
        })),
        numQuestions: 1,
        difficulty: q.difficulty,
        types: [q.type],
      });

      if (result.accepted.length === 0) {
        throw badRequest('Regenerated question did not pass guardrail verification. Please try again.');
      }

      const replacement = result.accepted[0];
      await execute(
        `UPDATE questions
         SET type = ?, text = ?, options = ?, correct_indexes = ?, explanation = ?,
             difficulty = ?, topic_tag = ?, bloom_level = ?, source_chunk_id = ?, source_quote = ?,
             status = 'PENDING', ai_generated = TRUE, verifier_verdict = ?
         WHERE id = ?`,
        [
          replacement.type,
          replacement.text,
          JSON.stringify(replacement.options),
          JSON.stringify(replacement.correctIndexes),
          replacement.explanation,
          replacement.difficulty,
          replacement.topicTag,
          replacement.bloomLevel,
          replacement.sourceChunkId,
          replacement.sourceQuote,
          replacement.verifierVerdict,
          req.params.id,
        ]
      );

      const [updated] = await query<RowDataPacket[]>('SELECT * FROM questions WHERE id = ?', [req.params.id]);
      res.json({ question: updated });
    } catch (err) {
      next(err);
    }
  }
);

// Delete question
router.delete(
  '/questions/:id',
  requireAuth,
  requireRole('INSTRUCTOR', 'ADMIN'),
  validate({ params: idParam }),
  async (req, res, next) => {
    try {
      await assertQuestionOwnerOrAdmin(req.params.id, req.user!.id, req.user!.role);
      await execute('DELETE FROM questions WHERE id = ?', [req.params.id]);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

// Course Question Bank (P1)
router.get(
  '/courses/:courseId/question-bank',
  requireAuth,
  requireRole('INSTRUCTOR', 'ADMIN'),
  validate({ params: courseIdParam }),
  async (req, res, next) => {
    try {
      const [course] = await query<RowDataPacket[]>('SELECT instructor_id FROM courses WHERE id = ? LIMIT 1', [req.params.courseId]);
      if (!course) throw notFound('Course not found');
      if (req.user!.role !== 'ADMIN' && course.instructor_id !== req.user!.id) {
        throw forbidden('You do not own this course');
      }

      const rows = await query<RowDataPacket[]>(
        `SELECT q.*, qz.title AS quiz_title
         FROM questions q
         LEFT JOIN quizzes qz ON qz.id = q.quiz_id
         WHERE q.course_id = ?
         ORDER BY q.created_at DESC`,
        [req.params.courseId]
      );
      res.json({ questions: rows });
    } catch (err) {
      next(err);
    }
  }
);

// Bookmarks (P1)
router.get('/bookmarks', requireAuth, async (req, res, next) => {
  try {
    const rows = await query<RowDataPacket[]>(
      `SELECT b.id, b.question_id, b.note, b.created_at,
              q.text, q.options, q.correct_indexes, q.explanation, q.type, q.difficulty,
              c.title AS course_title, c.id AS course_id
       FROM bookmarks b
       JOIN questions q ON q.id = b.question_id
       JOIN courses c ON c.id = q.course_id
       WHERE b.user_id = ?
       ORDER BY b.created_at DESC`,
      [req.user!.id]
    );
    res.json({ bookmarks: rows });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/questions/:id/bookmark',
  requireAuth,
  validate({ params: idParam }),
  async (req, res, next) => {
    try {
      const note = typeof req.body?.note === 'string' ? req.body.note.slice(0, 500) : null;
      await execute(
        `INSERT INTO bookmarks (id, user_id, question_id, note)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE note = VALUES(note)`,
        [newId(), req.user!.id, req.params.id, note]
      );
      res.status(201).json({ bookmarked: true });
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/questions/:id/bookmark',
  requireAuth,
  validate({ params: idParam }),
  async (req, res, next) => {
    try {
      await execute('DELETE FROM bookmarks WHERE user_id = ? AND question_id = ?', [req.user!.id, req.params.id]);
      res.json({ bookmarked: false });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
