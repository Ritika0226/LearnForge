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
import { TextChunk } from '../ai/chunker.js';
import { sanitizeUserFreeText } from '../ai/guardrails.js';

const router = Router();

const idParam = z.object({ id: z.string().uuid() });
const courseIdParam = z.object({ courseId: z.string().uuid() });

const quizBodySchema = z.object({
  title: z.string().trim().min(3).max(200),
  instructions: z.string().trim().max(2000).optional().nullable(),
  durationMinutes: z.coerce.number().int().min(1).max(360).default(20),
  mode: z.enum(['EXAM', 'PRACTICE']).default('EXAM'),
  numQuestionsToServe: z.coerce.number().int().min(1).max(100).optional().nullable(),
  shuffleQuestions: z.boolean().default(true),
  shuffleOptions: z.boolean().default(true),
  passingScore: z.coerce.number().min(0).max(100).default(60),
  maxAttempts: z.coerce.number().int().min(1).max(50).optional().nullable(),
  partialCredit: z.boolean().default(false),
  opensAt: z.string().datetime().optional().nullable(),
  closesAt: z.string().datetime().optional().nullable(),
  showResults: z.enum(['IMMEDIATE', 'AFTER_CLOSE', 'NEVER']).default('IMMEDIATE'),
});

const generateSchema = z.object({
  materialIds: z.array(z.string().uuid()).min(1).max(10),
  numQuestions: z.coerce.number().int().min(5).max(20).default(8),
  difficulty: z.enum(['EASY', 'MEDIUM', 'HARD', 'MIXED']).default('MIXED'),
  types: z.array(z.enum(['MCQ', 'TRUE_FALSE', 'MULTI_SELECT'])).min(1).default(['MCQ', 'TRUE_FALSE']),
  topicHint: z.string().max(200).optional(),
});

async function assertCourseOwnerOrAdmin(courseId: string, userId: string, role: string) {
  const [course] = await query<RowDataPacket[]>('SELECT id, instructor_id FROM courses WHERE id = ? LIMIT 1', [courseId]);
  if (!course) throw notFound('Course not found');
  if (role !== 'ADMIN' && course.instructor_id !== userId) throw forbidden('You do not own this course');
  return course;
}

async function assertQuizOwnerOrAdmin(quizId: string, userId: string, role: string) {
  const [quiz] = await query<RowDataPacket[]>(
    `SELECT q.*, c.instructor_id FROM quizzes q JOIN courses c ON c.id = q.course_id WHERE q.id = ? LIMIT 1`,
    [quizId]
  );
  if (!quiz) throw notFound('Quiz not found');
  if (role !== 'ADMIN' && quiz.instructor_id !== userId) throw forbidden('You do not own this quiz');
  return quiz;
}

// Create quiz inside a course
router.post(
  '/courses/:courseId/quizzes',
  requireAuth,
  requireRole('INSTRUCTOR', 'ADMIN'),
  validate({ params: courseIdParam, body: quizBodySchema }),
  async (req, res, next) => {
    try {
      await assertCourseOwnerOrAdmin(req.params.courseId, req.user!.id, req.user!.role);
      const id = newId();
      const b = req.body;
      await execute(
        `INSERT INTO quizzes
         (id, course_id, title, instructions, duration_minutes, status, mode, num_questions_to_serve,
          shuffle_questions, shuffle_options, passing_score, max_attempts, partial_credit, opens_at, closes_at, show_results)
         VALUES (?, ?, ?, ?, ?, 'DRAFT', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          req.params.courseId,
          b.title,
          b.instructions ?? null,
          b.durationMinutes,
          b.mode,
          b.numQuestionsToServe ?? null,
          b.shuffleQuestions,
          b.shuffleOptions,
          b.passingScore,
          b.maxAttempts ?? null,
          b.partialCredit,
          b.opensAt ? new Date(b.opensAt) : null,
          b.closesAt ? new Date(b.closesAt) : null,
          b.showResults,
        ]
      );
      const [quiz] = await query<RowDataPacket[]>('SELECT * FROM quizzes WHERE id = ?', [id]);
      res.status(201).json({ quiz });
    } catch (err) {
      next(err);
    }
  }
);

// Get quiz detail with questions (instructor/admin sees all; student sees metadata only, no answers)
router.get('/quizzes/:id', requireAuth, validate({ params: idParam }), async (req, res, next) => {
  try {
    const [quiz] = await query<RowDataPacket[]>(
      `SELECT q.*, c.title AS course_title, c.instructor_id, c.status AS course_status
       FROM quizzes q JOIN courses c ON c.id = q.course_id
       WHERE q.id = ? LIMIT 1`,
      [req.params.id]
    );
    if (!quiz) throw notFound('Quiz not found');

    const isOwner = req.user!.id === quiz.instructor_id || req.user!.role === 'ADMIN';
    if (!isOwner) {
      if (quiz.status !== 'PUBLISHED' || quiz.course_status !== 'PUBLISHED') {
        throw notFound('Quiz not found');
      }
      const [approvedCnt] = await query<RowDataPacket[]>(
        "SELECT COUNT(*) AS cnt FROM questions WHERE quiz_id = ? AND status = 'APPROVED'",
        [quiz.id]
      );
      res.json({
        quiz: {
          ...quiz,
          approved_question_count: Number(approvedCnt.cnt),
        },
        questions: [],
      });
      return;
    }

    const questions = await query<RowDataPacket[]>(
      `SELECT * FROM questions WHERE quiz_id = ? ORDER BY sort_order ASC, created_at ASC`,
      [quiz.id]
    );
    res.json({ quiz, questions });
  } catch (err) {
    next(err);
  }
});

// Update quiz settings
router.put(
  '/quizzes/:id',
  requireAuth,
  requireRole('INSTRUCTOR', 'ADMIN'),
  validate({ params: idParam, body: quizBodySchema.partial() }),
  async (req, res, next) => {
    try {
      await assertQuizOwnerOrAdmin(req.params.id, req.user!.id, req.user!.role);
      const b = req.body;
      const fields: string[] = [];
      const params: unknown[] = [];

      if (b.title !== undefined) { fields.push('title = ?'); params.push(b.title); }
      if (b.instructions !== undefined) { fields.push('instructions = ?'); params.push(b.instructions); }
      if (b.durationMinutes !== undefined) { fields.push('duration_minutes = ?'); params.push(b.durationMinutes); }
      if (b.mode !== undefined) { fields.push('mode = ?'); params.push(b.mode); }
      if (b.numQuestionsToServe !== undefined) { fields.push('num_questions_to_serve = ?'); params.push(b.numQuestionsToServe); }
      if (b.shuffleQuestions !== undefined) { fields.push('shuffle_questions = ?'); params.push(b.shuffleQuestions); }
      if (b.shuffleOptions !== undefined) { fields.push('shuffle_options = ?'); params.push(b.shuffleOptions); }
      if (b.passingScore !== undefined) { fields.push('passing_score = ?'); params.push(b.passingScore); }
      if (b.maxAttempts !== undefined) { fields.push('max_attempts = ?'); params.push(b.maxAttempts); }
      if (b.partialCredit !== undefined) { fields.push('partial_credit = ?'); params.push(b.partialCredit); }
      if (b.opensAt !== undefined) { fields.push('opens_at = ?'); params.push(b.opensAt ? new Date(b.opensAt) : null); }
      if (b.closesAt !== undefined) { fields.push('closes_at = ?'); params.push(b.closesAt ? new Date(b.closesAt) : null); }
      if (b.showResults !== undefined) { fields.push('show_results = ?'); params.push(b.showResults); }

      if (fields.length > 0) {
        params.push(req.params.id);
        await execute(`UPDATE quizzes SET ${fields.join(', ')} WHERE id = ?`, params);
      }

      const [quiz] = await query<RowDataPacket[]>('SELECT * FROM quizzes WHERE id = ?', [req.params.id]);
      res.json({ quiz });
    } catch (err) {
      next(err);
    }
  }
);

// Publish/Unpublish quiz (gate: must have >= 1 APPROVED question to publish)
router.patch(
  '/quizzes/:id/status',
  requireAuth,
  requireRole('INSTRUCTOR', 'ADMIN'),
  validate({ params: idParam, body: z.object({ status: z.enum(['DRAFT', 'PUBLISHED']) }) }),
  async (req, res, next) => {
    try {
      await assertQuizOwnerOrAdmin(req.params.id, req.user!.id, req.user!.role);
      const { status } = req.body;

      if (status === 'PUBLISHED') {
        const [cnt] = await query<RowDataPacket[]>(
          "SELECT COUNT(*) AS cnt FROM questions WHERE quiz_id = ? AND status = 'APPROVED'",
          [req.params.id]
        );
        if (Number(cnt.cnt) < 1) {
          throw badRequest('Cannot publish a quiz with zero approved questions. Approve at least one question first.');
        }
      }

      await execute('UPDATE quizzes SET status = ? WHERE id = ?', [status, req.params.id]);
      await logAudit({
        actorId: req.user!.id,
        action: status === 'PUBLISHED' ? 'QUIZ_PUBLISH' : 'QUIZ_UNPUBLISH',
        entityType: 'quiz',
        entityId: req.params.id,
        ipAddress: req.ip,
      });

      const [quiz] = await query<RowDataPacket[]>('SELECT * FROM quizzes WHERE id = ?', [req.params.id]);
      res.json({ quiz });
    } catch (err) {
      next(err);
    }
  }
);

// Duplicate quiz (P1)
router.post(
  '/quizzes/:id/duplicate',
  requireAuth,
  requireRole('INSTRUCTOR', 'ADMIN'),
  validate({ params: idParam }),
  async (req, res, next) => {
    try {
      const original = await assertQuizOwnerOrAdmin(req.params.id, req.user!.id, req.user!.role);
      const newQuizId = newId();

      await withTransaction(async (conn) => {
        await conn.execute(
          `INSERT INTO quizzes
           (id, course_id, title, instructions, duration_minutes, status, mode, num_questions_to_serve,
            shuffle_questions, shuffle_options, passing_score, max_attempts, partial_credit, show_results)
           VALUES (?, ?, ?, ?, ?, 'DRAFT', ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            newQuizId,
            original.course_id,
            `${original.title} (Copy)`,
            original.instructions,
            original.duration_minutes,
            original.mode,
            original.num_questions_to_serve,
            original.shuffle_questions,
            original.shuffle_options,
            original.passing_score,
            original.max_attempts,
            original.partial_credit,
            original.show_results,
          ]
        );

        const [origQuestions] = await conn.execute<RowDataPacket[]>(
          'SELECT * FROM questions WHERE quiz_id = ? ORDER BY sort_order ASC',
          [original.id]
        );

        for (const q of origQuestions) {
          await conn.execute(
            `INSERT INTO questions
             (id, quiz_id, course_id, type, text, options, correct_indexes, explanation, difficulty,
              topic_tag, bloom_level, source_chunk_id, source_quote, status, ai_generated, verifier_verdict, sort_order)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              newId(),
              newQuizId,
              original.course_id,
              q.type,
              q.text,
              typeof q.options === 'string' ? q.options : JSON.stringify(q.options),
              typeof q.correct_indexes === 'string' ? q.correct_indexes : JSON.stringify(q.correct_indexes),
              q.explanation,
              q.difficulty,
              q.topic_tag,
              q.bloom_level,
              q.source_chunk_id,
              q.source_quote,
              q.status,
              q.ai_generated,
              q.verifier_verdict,
              q.sort_order,
            ]
          );
        }
      });

      const [quiz] = await query<RowDataPacket[]>('SELECT * FROM quizzes WHERE id = ?', [newQuizId]);
      res.status(201).json({ quiz });
    } catch (err) {
      next(err);
    }
  }
);

// Delete quiz
router.delete(
  '/quizzes/:id',
  requireAuth,
  requireRole('INSTRUCTOR', 'ADMIN'),
  validate({ params: idParam }),
  async (req, res, next) => {
    try {
      await assertQuizOwnerOrAdmin(req.params.id, req.user!.id, req.user!.role);
      await execute('DELETE FROM quizzes WHERE id = ?', [req.params.id]);
      await logAudit({
        actorId: req.user!.id,
        action: 'QUIZ_DELETE',
        entityType: 'quiz',
        entityId: req.params.id,
        ipAddress: req.ip,
      });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

// AI Generate Quiz Questions (stored as PENDING)
router.post(
  '/quizzes/:id/generate',
  requireAuth,
  requireRole('INSTRUCTOR', 'ADMIN'),
  aiLimiter,
  validate({ params: idParam, body: generateSchema }),
  async (req, res, next) => {
    try {
      const quiz = await assertQuizOwnerOrAdmin(req.params.id, req.user!.id, req.user!.role);
      const { materialIds, numQuestions, difficulty, types, topicHint } = req.body;

      const placeholders = materialIds.map(() => '?').join(',');
      const chunkRows = await query<RowDataPacket[]>(
        `SELECT id, material_id, course_id, chunk_index, content, token_estimate
         FROM material_chunks
         WHERE course_id = ? AND material_id IN (${placeholders})
         ORDER BY material_id ASC, chunk_index ASC
         LIMIT 6`,
        [quiz.course_id, ...materialIds]
      );

      if (chunkRows.length === 0) {
        throw badRequest('No readable text chunks found in the selected materials.');
      }

      const chunks: TextChunk[] = chunkRows.map((r) => ({
        id: r.id,
        materialId: r.material_id,
        courseId: r.course_id,
        chunkIndex: r.chunk_index,
        content: r.content,
        tokenEstimate: r.token_estimate,
      }));

      const safeTopicHint = topicHint ? sanitizeUserFreeText(topicHint, 200) : undefined;
      const result = await runQuestionGenerationPipeline({
        chunks,
        numQuestions,
        difficulty,
        types,
        topicHint: safeTopicHint,
      });

      const [maxOrder] = await query<RowDataPacket[]>(
        'SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM questions WHERE quiz_id = ?',
        [quiz.id]
      );
      let sortOrder = Number(maxOrder.max_order) + 1;

      const insertedIds: string[] = [];
      await withTransaction(async (conn) => {
        for (const q of result.accepted) {
          const qId = newId();
          await conn.execute(
            `INSERT INTO questions
             (id, quiz_id, course_id, type, text, options, correct_indexes, explanation, difficulty,
              topic_tag, bloom_level, source_chunk_id, source_quote, status, ai_generated, verifier_verdict, sort_order)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', TRUE, ?, ?)`,
            [
              qId,
              quiz.id,
              quiz.course_id,
              q.type,
              q.text,
              JSON.stringify(q.options),
              JSON.stringify(q.correctIndexes),
              q.explanation,
              q.difficulty,
              q.topicTag,
              q.bloomLevel,
              q.sourceChunkId,
              q.sourceQuote,
              q.verifierVerdict,
              sortOrder++,
            ]
          );
          insertedIds.push(qId);
        }
      });

      await logAudit({
        actorId: req.user!.id,
        action: 'AI_GENERATE_QUESTIONS',
        entityType: 'quiz',
        entityId: quiz.id,
        metadata: {
          provider: result.provider,
          generated: insertedIds.length,
          dropped: result.droppedCount,
          attemptsUsed: result.attemptsUsed,
        },
        ipAddress: req.ip,
      });

      res.status(201).json({
        provider: result.provider,
        generatedCount: insertedIds.length,
        droppedCount: result.droppedCount,
        dropReasons: result.dropReasons,
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
