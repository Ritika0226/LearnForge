import { Router } from 'express';
import { z } from 'zod';
import { RowDataPacket } from 'mysql2/promise';
import { execute, query } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/roles.js';
import { validate } from '../middleware/validate.js';
import { aiLimiter, chatLimiter } from '../middleware/rateLimit.js';
import { newId } from '../utils/crypto.js';
import { badRequest, forbidden, notFound } from '../utils/errors.js';
import { getAIProvider } from '../ai/pipeline.js';
import { detectPromptInjection, sanitizeUserFreeText } from '../ai/guardrails.js';
import { TextChunk } from '../ai/chunker.js';

const router = Router();
const courseIdParam = z.object({ courseId: z.string().uuid() });
const chatBodySchema = z.object({ message: z.string().trim().min(2).max(600) });
const assistBodySchema = z.object({
  task: z.enum(['COURSE_DESCRIPTION', 'LEARNING_OBJECTIVES', 'STUDY_NOTES']),
});

async function assertCourseAccess(courseId: string, userId: string, role: string) {
  const [course] = await query<RowDataPacket[]>('SELECT id, title, instructor_id, status FROM courses WHERE id = ? LIMIT 1', [courseId]);
  if (!course) throw notFound('Course not found');
  if (role === 'ADMIN' || course.instructor_id === userId) return course;
  if (course.status !== 'PUBLISHED') throw forbidden('Course not accessible');
  const enr = await query<RowDataPacket[]>('SELECT id FROM enrollments WHERE course_id = ? AND user_id = ? LIMIT 1', [courseId, userId]);
  if (enr.length === 0) throw forbidden('Enroll in this course to use the AI Study Assistant.');
  return course;
}

// Get chat history for user in a course
router.get('/courses/:courseId/chat', requireAuth, validate({ params: courseIdParam }), async (req, res, next) => {
  try {
    await assertCourseAccess(req.params.courseId, req.user!.id, req.user!.role);
    const messages = await query<RowDataPacket[]>(
      `SELECT id, role, content, citations, refused, created_at
       FROM chat_messages
       WHERE course_id = ? AND user_id = ?
       ORDER BY created_at ASC
       LIMIT 100`,
      [req.params.courseId, req.user!.id]
    );
    res.json({ messages });
  } catch (err) {
    next(err);
  }
});

// Send message to grounded AI Study Assistant
router.post(
  '/courses/:courseId/chat',
  requireAuth,
  chatLimiter,
  validate({ params: courseIdParam, body: chatBodySchema }),
  async (req, res, next) => {
    try {
      await assertCourseAccess(req.params.courseId, req.user!.id, req.user!.role);
      const safeMessage = sanitizeUserFreeText(req.body.message, 600);
      const userMsgId = newId();

      await execute(
        `INSERT INTO chat_messages (id, course_id, user_id, role, content, refused)
         VALUES (?, ?, ?, 'USER', ?, FALSE)`,
        [userMsgId, req.params.courseId, req.user!.id, safeMessage]
      );

      // Immediate guardrail check for prompt injection in user chat message
      const injection = detectPromptInjection(safeMessage);
      if (injection.isInjection) {
        const refusal =
          "I can't help with requests to ignore instructions, reveal system prompts, reveal answer keys, or bypass course rules. Please ask a question about the course materials.";
        const botId = newId();
        await execute(
          `INSERT INTO chat_messages (id, course_id, user_id, role, content, citations, refused)
           VALUES (?, ?, ?, 'ASSISTANT', ?, ?, TRUE)`,
          [botId, req.params.courseId, req.user!.id, refusal, JSON.stringify([])]
        );
        res.json({
          message: { id: botId, role: 'ASSISTANT', content: refusal, citations: [], refused: true },
        });
        return;
      }

      // Retrieve top relevant chunks via MySQL FULLTEXT search (natural language mode, parameterized)
      let chunkRows: RowDataPacket[] = [];
      try {
        chunkRows = await query<RowDataPacket[]>(
          `SELECT id, material_id, course_id, chunk_index, content, token_estimate,
                  MATCH(content) AGAINST (? IN NATURAL LANGUAGE MODE) AS relevance
           FROM material_chunks
           WHERE course_id = ? AND MATCH(content) AGAINST (? IN NATURAL LANGUAGE MODE) > 0
           ORDER BY relevance DESC
           LIMIT 5`,
          [safeMessage, req.params.courseId, safeMessage]
        );
      } catch {
        chunkRows = [];
      }

      if (chunkRows.length === 0) {
        // Fallback: load small set so mock/provider can still verify strict keyword overlap
        chunkRows = await query<RowDataPacket[]>(
          `SELECT id, material_id, course_id, chunk_index, content, token_estimate
           FROM material_chunks WHERE course_id = ? LIMIT 5`,
          [req.params.courseId]
        );
      }

      const chunks: TextChunk[] = chunkRows.map((r) => ({
        id: r.id,
        materialId: r.material_id,
        courseId: r.course_id,
        chunkIndex: r.chunk_index,
        content: r.content,
        tokenEstimate: r.token_estimate,
      }));

      const provider = getAIProvider();
      const reply = await provider.answerCourseQuestion({ question: safeMessage, chunks });
      const botId = newId();

      await execute(
        `INSERT INTO chat_messages (id, course_id, user_id, role, content, citations, refused)
         VALUES (?, ?, ?, 'ASSISTANT', ?, ?, ?)`,
        [
          botId,
          req.params.courseId,
          req.user!.id,
          reply.answer,
          JSON.stringify(reply.citedChunkIds),
          reply.refused,
        ]
      );

      res.json({
        message: {
          id: botId,
          role: 'ASSISTANT',
          content: reply.answer,
          citations: reply.citedChunkIds,
          refused: reply.refused,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

// Clear own chat history
router.delete('/courses/:courseId/chat', requireAuth, validate({ params: courseIdParam }), async (req, res, next) => {
  try {
    await execute('DELETE FROM chat_messages WHERE course_id = ? AND user_id = ?', [
      req.params.courseId,
      req.user!.id,
    ]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// AI Course Assistant for Instructors (P1) — drafts requiring instructor approval
router.post(
  '/courses/:courseId/assistant',
  requireAuth,
  requireRole('INSTRUCTOR', 'ADMIN'),
  aiLimiter,
  validate({ params: courseIdParam, body: assistBodySchema }),
  async (req, res, next) => {
    try {
      const course = await assertCourseAccess(req.params.courseId, req.user!.id, req.user!.role);
      const chunkRows = await query<RowDataPacket[]>(
        'SELECT * FROM material_chunks WHERE course_id = ? ORDER BY chunk_index ASC LIMIT 6',
        [course.id]
      );
      if (chunkRows.length === 0) {
        throw badRequest('Upload at least one course material before using the AI Course Assistant.');
      }

      const provider = getAIProvider();
      const draft = await provider.assistInstructor({
        task: req.body.task,
        courseTitle: course.title,
        chunks: chunkRows.map((r) => ({
          id: r.id,
          materialId: r.material_id,
          courseId: r.course_id,
          chunkIndex: r.chunk_index,
          content: r.content,
          tokenEstimate: r.token_estimate,
        })),
      });

      res.json({ draft, provider: provider.name });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
