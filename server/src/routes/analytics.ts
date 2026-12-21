import { Router } from 'express';
import { z } from 'zod';
import { RowDataPacket } from 'mysql2/promise';
import { query } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/roles.js';
import { validate } from '../middleware/validate.js';
import { forbidden, notFound } from '../utils/errors.js';

const router = Router();
const courseIdParam = z.object({ courseId: z.string().uuid() });

router.get(
  '/courses/:courseId/analytics',
  requireAuth,
  requireRole('INSTRUCTOR', 'ADMIN'),
  validate({ params: courseIdParam }),
  async (req, res, next) => {
    try {
      const courseId = req.params.courseId;
      const [course] = await query<RowDataPacket[]>('SELECT id, instructor_id, title FROM courses WHERE id = ? LIMIT 1', [courseId]);
      if (!course) throw notFound('Course not found');
      if (req.user!.role !== 'ADMIN' && course.instructor_id !== req.user!.id) {
        throw forbidden('You do not own this course');
      }

      // Overview stats with median via MySQL 8 window functions (ROW_NUMBER / COUNT OVER)
      const [overview] = await query<RowDataPacket[]>(
        `SELECT
           COUNT(*) AS total_attempts,
           COALESCE(AVG(a.percentage), 0) AS average_score,
           COALESCE(SUM(CASE WHEN a.passed = TRUE THEN 1 ELSE 0 END) * 100.0 / NULLIF(COUNT(*), 0), 0) AS pass_rate,
           COALESCE(AVG(a.tab_switch_count), 0) AS avg_tab_switches
         FROM attempts a
         JOIN quizzes q ON q.id = a.quiz_id
         WHERE q.course_id = ? AND a.status IN ('SUBMITTED', 'EXPIRED')`,
        [courseId]
      );

      const medianRows = await query<RowDataPacket[]>(
        `WITH ordered AS (
           SELECT a.percentage,
                  ROW_NUMBER() OVER (ORDER BY a.percentage) AS rn,
                  COUNT(*) OVER () AS total_rows
           FROM attempts a
           JOIN quizzes q ON q.id = a.quiz_id
           WHERE q.course_id = ? AND a.status IN ('SUBMITTED', 'EXPIRED')
         )
         SELECT COALESCE(AVG(percentage), 0) AS median_score
         FROM ordered
         WHERE rn IN (FLOOR((total_rows + 1) / 2), FLOOR((total_rows + 2) / 2))`,
        [courseId]
      );

      // Score distribution buckets
      const distribution = await query<RowDataPacket[]>(
        `SELECT
           CASE
             WHEN a.percentage < 20 THEN '0-19%'
             WHEN a.percentage < 40 THEN '20-39%'
             WHEN a.percentage < 60 THEN '40-59%'
             WHEN a.percentage < 80 THEN '60-79%'
             ELSE '80-100%'
           END AS bucket,
           COUNT(*) AS count
         FROM attempts a
         JOIN quizzes q ON q.id = a.quiz_id
         WHERE q.course_id = ? AND a.status IN ('SUBMITTED', 'EXPIRED')
         GROUP BY bucket
         ORDER BY bucket ASC`,
        [courseId]
      );

      // Attempts over time (daily)
      const overTime = await query<RowDataPacket[]>(
        `SELECT DATE_FORMAT(a.submitted_at, '%Y-%m-%d') AS day,
                COUNT(*) AS attempts,
                ROUND(AVG(a.percentage), 1) AS avg_score
         FROM attempts a
         JOIN quizzes q ON q.id = a.quiz_id
         WHERE q.course_id = ? AND a.status IN ('SUBMITTED', 'EXPIRED')
         GROUP BY day
         ORDER BY day ASC
         LIMIT 30`,
        [courseId]
      );

      // Per-question difficulty index & most-missed (using PERCENT_RANK window function)
      const questionStats = await query<RowDataPacket[]>(
        `SELECT q.id, q.text, q.difficulty, q.type,
                COUNT(ans.id) AS total_responses,
                SUM(CASE WHEN ans.is_correct = TRUE THEN 1 ELSE 0 END) AS correct_responses,
                ROUND(SUM(CASE WHEN ans.is_correct = TRUE THEN 1 ELSE 0 END) / NULLIF(COUNT(ans.id), 0), 2) AS difficulty_index,
                ROUND(PERCENT_RANK() OVER (ORDER BY SUM(CASE WHEN ans.is_correct = TRUE THEN 1 ELSE 0 END) / NULLIF(COUNT(ans.id), 0)), 2) AS relative_rank
         FROM questions q
         LEFT JOIN answers ans ON ans.question_id = q.id
         LEFT JOIN attempts a ON a.id = ans.attempt_id AND a.status IN ('SUBMITTED', 'EXPIRED')
         WHERE q.course_id = ? AND q.status = 'APPROVED'
         GROUP BY q.id, q.text, q.difficulty, q.type
         HAVING total_responses > 0
         ORDER BY difficulty_index ASC
         LIMIT 15`,
        [courseId]
      );

      // Material completion rate
      const [completion] = await query<RowDataPacket[]>(
        `SELECT
           (SELECT COUNT(*) FROM enrollments WHERE course_id = ?) AS enrolled_students,
           (SELECT COUNT(*) FROM materials WHERE course_id = ?) AS total_materials,
           (SELECT COUNT(*) FROM material_progress mp
            JOIN materials m ON m.id = mp.material_id
            WHERE m.course_id = ? AND mp.completed = TRUE) AS completed_entries`,
        [courseId, courseId, courseId]
      );

      const totalPossible = Number(completion.enrolled_students) * Number(completion.total_materials);
      const completionRate =
        totalPossible > 0
          ? Number(((Number(completion.completed_entries) / totalPossible) * 100).toFixed(1))
          : 0;

      res.json({
        overview: {
          totalAttempts: Number(overview.total_attempts),
          averageScore: Number(Number(overview.average_score).toFixed(1)),
          medianScore: Number(Number(medianRows[0]?.median_score ?? 0).toFixed(1)),
          passRate: Number(Number(overview.pass_rate).toFixed(1)),
          avgTabSwitches: Number(Number(overview.avg_tab_switches).toFixed(1)),
          completionRate,
          enrolledStudents: Number(completion.enrolled_students),
        },
        distribution,
        overTime,
        questionStats,
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
