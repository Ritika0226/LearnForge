import { Router } from 'express';
import { z } from 'zod';
import { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { execute, query, withTransaction } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { newId } from '../utils/crypto.js';
import { badRequest, forbidden, notFound } from '../utils/errors.js';
import { mapShuffledToOriginal, randomSeed, shuffledIndexes } from '../utils/prng.js';
import { scoreQuestion } from '../utils/scoring.js';

const router = Router();

const idParam = z.object({ id: z.string().uuid() });

const answerSchema = z.object({
  questionId: z.string().uuid(),
  selectedDisplayIndexes: z.array(z.number().int().min(0).max(5)).max(5),
  flagged: z.boolean().optional(),
});

const eventSchema = z.object({
  eventType: z.enum(['TAB_SWITCH', 'BLUR', 'FOCUS', 'COPY_ATTEMPT']).default('TAB_SWITCH'),
  metadata: z.record(z.unknown()).optional(),
});

const GRACE_MS = 5000;

function parseJson<T>(value: unknown, fallback: T): T {
  if (typeof value === 'string') {
    try {
      return JSON.parse(value) as T;
    } catch {
      return fallback;
    }
  }
  return (value as T) ?? fallback;
}

/**
 * Scores an attempt inside a transaction with row lock (SELECT ... FOR UPDATE).
 * Idempotent: if already SUBMITTED or EXPIRED, returns existing record.
 */
async function finalizeAttemptTx(
  conn: PoolConnection,
  attemptId: string,
  targetStatus: 'SUBMITTED' | 'EXPIRED'
) {
  const [attemptRows] = await conn.execute<RowDataPacket[]>(
    `SELECT a.*, q.passing_score, q.partial_credit, q.mode,
            UTC_TIMESTAMP(3) AS db_now
     FROM attempts a
     JOIN quizzes q ON q.id = a.quiz_id
     WHERE a.id = ?
     FOR UPDATE`,
    [attemptId]
  );

  if (attemptRows.length === 0) throw notFound('Attempt not found');
  const attempt = attemptRows[0];

  if (attempt.status === 'SUBMITTED' || attempt.status === 'EXPIRED') {
    return attempt;
  }

  const questionOrder = parseJson<string[]>(attempt.question_order, []);
  const optionOrders = parseJson<Record<string, number[]>>(attempt.option_orders, {});

  if (questionOrder.length === 0) {
    await conn.execute(
      `UPDATE attempts SET status = ?, submitted_at = UTC_TIMESTAMP(3), score = 0, total = 0, percentage = 0, passed = FALSE WHERE id = ?`,
      [targetStatus, attemptId]
    );
    const [updated] = await conn.execute<RowDataPacket[]>('SELECT * FROM attempts WHERE id = ?', [attemptId]);
    return updated[0];
  }

  const placeholders = questionOrder.map(() => '?').join(',');
  const [qRows] = await conn.execute<RowDataPacket[]>(
    `SELECT id, type, correct_indexes, options FROM questions WHERE id IN (${placeholders})`,
    questionOrder
  );
  const qMap = new Map(qRows.map((r) => [r.id, r]));

  const [aRows] = await conn.execute<RowDataPacket[]>(
    'SELECT * FROM answers WHERE attempt_id = ?',
    [attemptId]
  );
  const aMap = new Map(aRows.map((r) => [r.question_id, r]));

  let totalScore = 0;
  const totalQuestions = questionOrder.length;

  for (const qId of questionOrder) {
    const q = qMap.get(qId);
    if (!q) continue;

    const correctIndexes = parseJson<number[]>(q.correct_indexes, []);
    const options = parseJson<string[]>(q.options, []);
    const optOrder = optionOrders[qId] ?? options.map((_, i) => i);
    const answer = aMap.get(qId);
    const selectedDisplay = answer ? parseJson<number[]>(answer.selected_indexes, []) : [];
    const selectedOriginal = mapShuffledToOriginal(selectedDisplay, optOrder);

    const scored = scoreQuestion(
      q.type,
      correctIndexes,
      selectedOriginal,
      Boolean(attempt.partial_credit)
    );
    totalScore += scored.pointsAwarded;

    if (answer) {
      await conn.execute(
        'UPDATE answers SET is_correct = ?, points_awarded = ? WHERE id = ?',
        [scored.isCorrect, scored.pointsAwarded, answer.id]
      );
    }
  }

  const percentage =
    totalQuestions > 0 ? Number(((totalScore / totalQuestions) * 100).toFixed(2)) : 0;
  const passed = percentage >= Number(attempt.passing_score);

  await conn.execute(
    `UPDATE attempts
     SET status = ?, submitted_at = UTC_TIMESTAMP(3), score = ?, total = ?, percentage = ?, passed = ?
     WHERE id = ?`,
    [targetStatus, Number(totalScore.toFixed(2)), totalQuestions, percentage, passed, attemptId]
  );

  const [finalRows] = await conn.execute<RowDataPacket[]>('SELECT * FROM attempts WHERE id = ?', [attemptId]);
  return finalRows[0];
}

// Helper to format sanitized questions for active attempt (NO correct answers or explanations!)
async function buildActiveAttemptPayload(attempt: RowDataPacket) {
  const questionOrder = parseJson<string[]>(attempt.question_order, []);
  const optionOrders = parseJson<Record<string, number[]>>(attempt.option_orders, {});

  const [quiz] = await query<RowDataPacket[]>(
    `SELECT id, course_id, title, instructions, duration_minutes, mode, passing_score, show_results,
            UTC_TIMESTAMP(3) AS server_time
     FROM quizzes WHERE id = ? LIMIT 1`,
    [attempt.quiz_id]
  );

  let questions: Array<Record<string, unknown>> = [];
  if (questionOrder.length > 0) {
    const placeholders = questionOrder.map(() => '?').join(',');
    const qRows = await query<RowDataPacket[]>(
      `SELECT id, type, text, options, difficulty, topic_tag FROM questions WHERE id IN (${placeholders})`,
      questionOrder
    );
    const qMap = new Map(qRows.map((r) => [r.id, r]));

    questions = questionOrder
      .map((qId, idx) => {
        const q = qMap.get(qId);
        if (!q) return null;
        const originalOptions = parseJson<string[]>(q.options, []);
        const optOrder = optionOrders[qId] ?? originalOptions.map((_, i) => i);
        const shuffledOptions = optOrder.map((origIdx) => originalOptions[origIdx]);
        return {
          id: q.id,
          index: idx,
          type: q.type,
          text: q.text,
          options: shuffledOptions,
          difficulty: q.difficulty,
          topicTag: q.topic_tag,
        };
      })
      .filter(Boolean) as Array<Record<string, unknown>>;
  }

  const answerRows = await query<RowDataPacket[]>(
    'SELECT question_id, selected_indexes, flagged FROM answers WHERE attempt_id = ?',
    [attempt.id]
  );

  const answers = answerRows.map((a) => ({
    questionId: a.question_id,
    selectedDisplayIndexes: parseJson<number[]>(a.selected_indexes, []),
    flagged: Boolean(a.flagged),
  }));

  return {
    attempt: {
      id: attempt.id,
      quizId: attempt.quiz_id,
      status: attempt.status,
      startedAt: attempt.started_at,
      expiresAt: attempt.expires_at,
      tabSwitchCount: attempt.tab_switch_count,
    },
    quiz,
    questions,
    answers,
    serverTime: quiz?.server_time ?? new Date().toISOString(),
  };
}

// POST /api/quizzes/:id/start — Create or resume IN_PROGRESS attempt in a transaction
router.post('/quizzes/:id/start', requireAuth, validate({ params: idParam }), async (req, res, next) => {
  try {
    const quizId = req.params.id;
    const userId = req.user!.id;

    const result = await withTransaction(async (conn) => {
      const [quizRows] = await conn.execute<RowDataPacket[]>(
        `SELECT q.*, c.status AS course_status, c.instructor_id, UTC_TIMESTAMP(3) AS db_now
         FROM quizzes q JOIN courses c ON c.id = q.course_id
         WHERE q.id = ? LIMIT 1`,
        [quizId]
      );
      if (quizRows.length === 0) throw notFound('Quiz not found');
      const quiz = quizRows[0];

      const isOwner = req.user!.id === quiz.instructor_id || req.user!.role === 'ADMIN';
      if (!isOwner) {
        if (quiz.status !== 'PUBLISHED' || quiz.course_status !== 'PUBLISHED') {
          throw forbidden('This quiz is not published yet.');
        }
        const [enr] = await conn.execute<RowDataPacket[]>(
          'SELECT id FROM enrollments WHERE course_id = ? AND user_id = ? LIMIT 1',
          [quiz.course_id, userId]
        );
        if (enr.length === 0) {
          throw forbidden('Enroll in this course before starting the quiz.');
        }
      }

      const nowMs = new Date(quiz.db_now).getTime();
      if (quiz.opens_at && new Date(quiz.opens_at).getTime() > nowMs) {
        throw badRequest('This quiz is not open yet.');
      }
      if (quiz.closes_at && new Date(quiz.closes_at).getTime() < nowMs) {
        throw badRequest('This quiz has closed.');
      }

      // Resume existing IN_PROGRESS attempt if present
      const [activeRows] = await conn.execute<RowDataPacket[]>(
        `SELECT * FROM attempts WHERE user_id = ? AND quiz_id = ? AND status = 'IN_PROGRESS' LIMIT 1 FOR UPDATE`,
        [userId, quizId]
      );

      if (activeRows.length > 0) {
        const active = activeRows[0];
        if (new Date(active.expires_at).getTime() + GRACE_MS < nowMs) {
          await finalizeAttemptTx(conn, active.id, 'EXPIRED');
        } else {
          return active;
        }
      }

      // Enforce max attempts (unlimited in PRACTICE mode)
      if (quiz.mode === 'EXAM' && quiz.max_attempts !== null) {
        const [cntRows] = await conn.execute<RowDataPacket[]>(
          `SELECT COUNT(*) AS cnt FROM attempts WHERE user_id = ? AND quiz_id = ? AND status IN ('SUBMITTED', 'EXPIRED')`,
          [userId, quizId]
        );
        if (Number(cntRows[0].cnt) >= Number(quiz.max_attempts)) {
          throw badRequest(`Maximum attempts (${quiz.max_attempts}) reached for this quiz.`);
        }
      }

      const [approvedQuestions] = await conn.execute<RowDataPacket[]>(
        "SELECT id, options FROM questions WHERE quiz_id = ? AND status = 'APPROVED' ORDER BY sort_order ASC, created_at ASC",
        [quizId]
      );
      if (approvedQuestions.length === 0) {
        throw badRequest('This quiz has no approved questions available.');
      }

      const seed = randomSeed();
      let orderedIds = approvedQuestions.map((q) => q.id as string);
      if (quiz.shuffle_questions) {
        const perm = shuffledIndexes(orderedIds.length, seed);
        orderedIds = perm.map((idx) => orderedIds[idx]);
      }

      if (quiz.num_questions_to_serve && quiz.num_questions_to_serve < orderedIds.length) {
        orderedIds = orderedIds.slice(0, Number(quiz.num_questions_to_serve));
      }

      const optionOrders: Record<string, number[]> = {};
      const qOptCountMap = new Map(
        approvedQuestions.map((q) => [q.id, parseJson<string[]>(q.options, []).length])
      );

      orderedIds.forEach((qId, idx) => {
        const len = qOptCountMap.get(qId) ?? 0;
        optionOrders[qId] = quiz.shuffle_options
          ? shuffledIndexes(len, seed + idx * 97 + 13)
          : Array.from({ length: len }, (_, i) => i);
      });

      const attemptId = newId();
      const durationMinutes = quiz.mode === 'PRACTICE' ? 360 : Number(quiz.duration_minutes);

      await conn.execute(
        `INSERT INTO attempts
         (id, user_id, quiz_id, started_at, expires_at, status, seed, question_order, option_orders)
         VALUES (?, ?, ?, UTC_TIMESTAMP(3), DATE_ADD(UTC_TIMESTAMP(3), INTERVAL ? MINUTE), 'IN_PROGRESS', ?, ?, ?)`,
        [
          attemptId,
          userId,
          quizId,
          durationMinutes,
          seed,
          JSON.stringify(orderedIds),
          JSON.stringify(optionOrders),
        ]
      );

      const [newAttempt] = await conn.execute<RowDataPacket[]>('SELECT * FROM attempts WHERE id = ?', [attemptId]);
      return newAttempt[0];
    });

    const payload = await buildActiveAttemptPayload(result);
    res.status(201).json(payload);
  } catch (err) {
    next(err);
  }
});

// PUT /api/attempts/:id/answer — Autosave via INSERT ... ON DUPLICATE KEY UPDATE
router.put('/attempts/:id/answer', requireAuth, validate({ params: idParam, body: answerSchema }), async (req, res, next) => {
  try {
    const attemptId = req.params.id;
    const { questionId, selectedDisplayIndexes, flagged } = req.body;

    const [attempt] = await query<RowDataPacket[]>(
      `SELECT a.*, q.mode, UTC_TIMESTAMP(3) AS db_now
       FROM attempts a JOIN quizzes q ON q.id = a.quiz_id
       WHERE a.id = ? LIMIT 1`,
      [attemptId]
    );
    if (!attempt) throw notFound('Attempt not found');
    if (attempt.user_id !== req.user!.id) throw forbidden('Not your attempt');

    if (attempt.status !== 'IN_PROGRESS') {
      throw badRequest('This attempt has already been submitted or expired.');
    }

    const nowMs = new Date(attempt.db_now).getTime();
    if (new Date(attempt.expires_at).getTime() + GRACE_MS < nowMs) {
      await withTransaction((conn) => finalizeAttemptTx(conn, attemptId, 'EXPIRED'));
      throw badRequest('Attempt time expired. Saved answers have been auto-submitted.');
    }

    await execute(
      `INSERT INTO answers (id, attempt_id, question_id, selected_indexes, flagged)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         selected_indexes = VALUES(selected_indexes),
         flagged = COALESCE(VALUES(flagged), flagged)`,
      [newId(), attemptId, questionId, JSON.stringify(selectedDisplayIndexes), flagged ?? false]
    );

    // Practice mode immediate feedback (P1)
    let practiceFeedback = null;
    if (attempt.mode === 'PRACTICE' && selectedDisplayIndexes.length > 0) {
      const [q] = await query<RowDataPacket[]>(
        'SELECT type, options, correct_indexes, explanation FROM questions WHERE id = ? LIMIT 1',
        [questionId]
      );
      if (q) {
        const optionOrders = parseJson<Record<string, number[]>>(attempt.option_orders, {});
        const origOptions = parseJson<string[]>(q.options, []);
        const optOrder = optionOrders[questionId] ?? origOptions.map((_, i) => i);
        const correctOrig = parseJson<number[]>(q.correct_indexes, []);
        const selectedOrig = mapShuffledToOriginal(selectedDisplayIndexes, optOrder);
        const scored = scoreQuestion(q.type, correctOrig, selectedOrig, false);
        const correctDisplay = optOrder
          .map((origIdx, dispIdx) => (correctOrig.includes(origIdx) ? dispIdx : -1))
          .filter((i) => i >= 0);

        practiceFeedback = {
          isCorrect: scored.isCorrect,
          correctDisplayIndexes: correctDisplay,
          explanation: q.explanation,
        };
      }
    }

    res.json({ ok: true, serverTime: attempt.db_now, practiceFeedback });
  } catch (err) {
    next(err);
  }
});

// POST /api/attempts/:id/submit — Idempotent submit with InnoDB row lock
router.post('/attempts/:id/submit', requireAuth, validate({ params: idParam }), async (req, res, next) => {
  try {
    const attemptId = req.params.id;
    const [ownerCheck] = await query<RowDataPacket[]>(
      'SELECT user_id, expires_at, UTC_TIMESTAMP(3) AS db_now FROM attempts WHERE id = ? LIMIT 1',
      [attemptId]
    );
    if (!ownerCheck) throw notFound('Attempt not found');
    if (ownerCheck.user_id !== req.user!.id) throw forbidden('Not your attempt');

    const isLate =
      new Date(ownerCheck.expires_at).getTime() + GRACE_MS < new Date(ownerCheck.db_now).getTime();

    const finalAttempt = await withTransaction((conn) =>
      finalizeAttemptTx(conn, attemptId, isLate ? 'EXPIRED' : 'SUBMITTED')
    );

    res.json({
      attempt: {
        id: finalAttempt.id,
        quizId: finalAttempt.quiz_id,
        status: finalAttempt.status,
        score: Number(finalAttempt.score),
        total: Number(finalAttempt.total),
        percentage: Number(finalAttempt.percentage),
        passed: Boolean(finalAttempt.passed),
        submittedAt: finalAttempt.submitted_at,
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/attempts/:id/event — Log integrity events (non-punitive)
router.post('/attempts/:id/event', requireAuth, validate({ params: idParam, body: eventSchema }), async (req, res, next) => {
  try {
    const attemptId = req.params.id;
    const [attempt] = await query<RowDataPacket[]>('SELECT user_id, status FROM attempts WHERE id = ? LIMIT 1', [attemptId]);
    if (!attempt) throw notFound('Attempt not found');
    if (attempt.user_id !== req.user!.id) throw forbidden('Not your attempt');

    if (attempt.status === 'IN_PROGRESS') {
      await execute(
        'INSERT INTO attempt_events (id, attempt_id, event_type, metadata) VALUES (?, ?, ?, ?)',
        [newId(), attemptId, req.body.eventType, req.body.metadata ? JSON.stringify(req.body.metadata) : null]
      );
      if (req.body.eventType === 'TAB_SWITCH' || req.body.eventType === 'BLUR') {
        await execute('UPDATE attempts SET tab_switch_count = tab_switch_count + 1 WHERE id = ?', [attemptId]);
      }
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// GET /api/attempts/me/history — Student progress & score over time
router.get('/attempts/me/history', requireAuth, async (req, res, next) => {
  try {
    const rows = await query<RowDataPacket[]>(
      `SELECT a.id, a.quiz_id, a.status, a.score, a.total, a.percentage, a.passed,
              a.started_at, a.submitted_at, a.tab_switch_count,
              q.title AS quiz_title, q.mode, q.course_id, c.title AS course_title
       FROM attempts a
       JOIN quizzes q ON q.id = a.quiz_id
       JOIN courses c ON c.id = q.course_id
       WHERE a.user_id = ? AND a.status IN ('SUBMITTED', 'EXPIRED')
       ORDER BY a.submitted_at DESC`,
      [req.user!.id]
    );

    const bestScore = rows.reduce((max, r) => Math.max(max, Number(r.percentage ?? 0)), 0);
    const avgScore =
      rows.length > 0
        ? Number((rows.reduce((sum, r) => sum + Number(r.percentage ?? 0), 0) / rows.length).toFixed(1))
        : 0;

    res.json({
      attempts: rows,
      summary: {
        totalAttempts: rows.length,
        passedCount: rows.filter((r) => Boolean(r.passed)).length,
        bestScore,
        avgScore,
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/attempts/me/mistakes — Review missed questions (P1)
router.get('/attempts/me/mistakes', requireAuth, async (req, res, next) => {
  try {
    const rows = await query<RowDataPacket[]>(
      `SELECT ans.question_id, q.text, q.type, q.options, q.correct_indexes, q.explanation,
              q.difficulty, q.topic_tag, qz.title AS quiz_title, c.title AS course_title,
              MAX(a.submitted_at) AS last_missed_at
       FROM answers ans
       JOIN attempts a ON a.id = ans.attempt_id
       JOIN questions q ON q.id = ans.question_id
       JOIN quizzes qz ON qz.id = a.quiz_id
       JOIN courses c ON c.id = qz.course_id
       WHERE a.user_id = ? AND a.status IN ('SUBMITTED', 'EXPIRED') AND ans.is_correct = FALSE
       GROUP BY ans.question_id, q.text, q.type, q.options, q.correct_indexes, q.explanation,
                q.difficulty, q.topic_tag, qz.title, c.title
       ORDER BY last_missed_at DESC
       LIMIT 50`,
      [req.user!.id]
    );
    res.json({ mistakes: rows });
  } catch (err) {
    next(err);
  }
});

// GET /api/attempts/:id — Active attempt or results (with lazy expiry & show_results enforcement)
router.get('/attempts/:id', requireAuth, validate({ params: idParam }), async (req, res, next) => {
  try {
    const attemptId = req.params.id;
    let [attempt] = await query<RowDataPacket[]>(
      `SELECT a.*, q.title AS quiz_title, q.course_id, q.passing_score, q.show_results,
              q.closes_at, q.mode, c.title AS course_title, c.instructor_id,
              UTC_TIMESTAMP(3) AS db_now
       FROM attempts a
       JOIN quizzes q ON q.id = a.quiz_id
       JOIN courses c ON c.id = q.course_id
       WHERE a.id = ? LIMIT 1`,
      [attemptId]
    );

    if (!attempt) throw notFound('Attempt not found');
    const isOwner = attempt.user_id === req.user!.id;
    const isInstructor = attempt.instructor_id === req.user!.id || req.user!.role === 'ADMIN';
    if (!isOwner && !isInstructor) throw forbidden('Access denied');

    // Lazy expiry check
    if (
      attempt.status === 'IN_PROGRESS' &&
      new Date(attempt.expires_at).getTime() + GRACE_MS < new Date(attempt.db_now).getTime()
    ) {
      await withTransaction((conn) => finalizeAttemptTx(conn, attemptId, 'EXPIRED'));
      const [refreshed] = await query<RowDataPacket[]>(
        `SELECT a.*, q.title AS quiz_title, q.course_id, q.passing_score, q.show_results,
                q.closes_at, q.mode, c.title AS course_title, c.instructor_id,
                UTC_TIMESTAMP(3) AS db_now
         FROM attempts a
         JOIN quizzes q ON q.id = a.quiz_id
         JOIN courses c ON c.id = q.course_id
         WHERE a.id = ? LIMIT 1`,
        [attemptId]
      );
      attempt = refreshed;
    }

    if (attempt.status === 'IN_PROGRESS') {
      const payload = await buildActiveAttemptPayload(attempt);
      res.json(payload);
      return;
    }

    const nowMs = new Date(attempt.db_now).getTime();
    const canShowDetails =
      isInstructor ||
      attempt.show_results === 'IMMEDIATE' ||
      (attempt.show_results === 'AFTER_CLOSE' &&
        attempt.closes_at &&
        new Date(attempt.closes_at).getTime() <= nowMs);

    if (!canShowDetails) {
      res.json({
        attempt: {
          id: attempt.id,
          quizId: attempt.quiz_id,
          quizTitle: attempt.quiz_title,
          courseId: attempt.course_id,
          courseTitle: attempt.course_title,
          status: attempt.status,
          submittedAt: attempt.submitted_at,
          tabSwitchCount: attempt.tab_switch_count,
        },
        resultsHidden: true,
        hideReason:
          attempt.show_results === 'NEVER'
            ? 'Detailed results are hidden by the instructor.'
            : 'Detailed results will be available after the quiz closes.',
        questions: [],
      });
      return;
    }

    const questionOrder = parseJson<string[]>(attempt.question_order, []);
    const optionOrders = parseJson<Record<string, number[]>>(attempt.option_orders, {});
    const placeholders = questionOrder.map(() => '?').join(',');
    const qRows = questionOrder.length
      ? await query<RowDataPacket[]>(
          `SELECT * FROM questions WHERE id IN (${placeholders})`,
          questionOrder
        )
      : [];
    const qMap = new Map(qRows.map((r) => [r.id, r]));

    const aRows = await query<RowDataPacket[]>(
      'SELECT * FROM answers WHERE attempt_id = ?',
      [attemptId]
    );
    const aMap = new Map(aRows.map((r) => [r.question_id, r]));

    const detailedQuestions = questionOrder
      .map((qId) => {
        const q = qMap.get(qId);
        if (!q) return null;
        const origOptions = parseJson<string[]>(q.options, []);
        const optOrder = optionOrders[qId] ?? origOptions.map((_, i) => i);
        const correctOrig = parseJson<number[]>(q.correct_indexes, []);
        const answer = aMap.get(qId);
        const selectedDisp = answer ? parseJson<number[]>(answer.selected_indexes, []) : [];
        const selectedOrig = mapShuffledToOriginal(selectedDisp, optOrder);

        return {
          id: q.id,
          type: q.type,
          text: q.text,
          options: origOptions,
          correctIndexes: correctOrig,
          selectedIndexes: selectedOrig,
          isCorrect: answer ? Boolean(answer.is_correct) : false,
          pointsAwarded: answer ? Number(answer.points_awarded ?? 0) : 0,
          explanation: q.explanation,
          difficulty: q.difficulty,
          topicTag: q.topic_tag,
          sourceQuote: q.source_quote,
        };
      })
      .filter(Boolean);

    res.json({
      attempt: {
        id: attempt.id,
        quizId: attempt.quiz_id,
        quizTitle: attempt.quiz_title,
        courseId: attempt.course_id,
        courseTitle: attempt.course_title,
        status: attempt.status,
        score: Number(attempt.score),
        total: Number(attempt.total),
        percentage: Number(attempt.percentage),
        passed: Boolean(attempt.passed),
        passingScore: Number(attempt.passing_score),
        startedAt: attempt.started_at,
        submittedAt: attempt.submitted_at,
        tabSwitchCount: attempt.tab_switch_count,
      },
      resultsHidden: false,
      questions: detailedQuestions,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
