import { Router } from 'express';
import { z } from 'zod';
import { RowDataPacket } from 'mysql2/promise';
import { execute, query } from '../db/pool.js';
import { requireAuth, optionalAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/roles.js';
import { validate } from '../middleware/validate.js';
import { newId } from '../utils/crypto.js';
import { badRequest, forbidden, notFound } from '../utils/errors.js';
import { logAudit } from '../utils/audit.js';
import { buildCsv } from '../utils/csv.js';
import { streamCertificatePdf } from '../utils/certificate.js';

const router = Router();

const courseBodySchema = z.object({
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().min(10).max(3000),
  category: z.string().trim().min(2).max(80),
  level: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']).default('BEGINNER'),
  coverColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#2563eb'),
  learningObjectives: z.array(z.string().trim().min(3).max(300)).max(12).optional(),
});

const statusSchema = z.object({
  status: z.enum(['DRAFT', 'PUBLISHED']),
});

const idParam = z.object({ id: z.string().uuid() });

async function ensureCourseOwnerOrAdmin(courseId: string, userId: string, role: string) {
  const rows = await query<RowDataPacket[]>('SELECT * FROM courses WHERE id = ? LIMIT 1', [courseId]);
  if (rows.length === 0) throw notFound('Course not found');
  const course = rows[0];
  if (role !== 'ADMIN' && course.instructor_id !== userId) {
    throw forbidden('You do not own this course');
  }
  return course;
}

// Public / Student catalog of published courses (with optional search/filter)
router.get('/', optionalAuth, async (req, res, next) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const level = typeof req.query.level === 'string' ? req.query.level.trim().toUpperCase() : '';
    const mine = req.query.mine === 'true';

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (mine && req.user) {
      if (req.user.role === 'INSTRUCTOR') {
        conditions.push('c.instructor_id = ?');
        params.push(req.user.id);
      } else if (req.user.role === 'STUDENT') {
        conditions.push('EXISTS (SELECT 1 FROM enrollments e WHERE e.course_id = c.id AND e.user_id = ?)');
        params.push(req.user.id);
      }
    } else if (!req.user || req.user.role === 'STUDENT') {
      conditions.push("c.status = 'PUBLISHED'");
    }

    if (search) {
      conditions.push('(c.title LIKE ? OR c.description LIKE ?)');
      const pattern = `%${search}%`;
      params.push(pattern, pattern);
    }
    if (category) {
      conditions.push('c.category = ?');
      params.push(category);
    }
    if (['BEGINNER', 'INTERMEDIATE', 'ADVANCED'].includes(level)) {
      conditions.push('c.level = ?');
      params.push(level);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const userIdForEnroll = req.user?.id ?? '';

    const rows = await query<RowDataPacket[]>(
      `SELECT c.id, c.title, c.description, c.category, c.level, c.cover_color,
              c.learning_objectives, c.status, c.instructor_id, c.created_at,
              u.name AS instructor_name,
              (SELECT COUNT(*) FROM materials m WHERE m.course_id = c.id) AS material_count,
              (SELECT COUNT(*) FROM quizzes q WHERE q.course_id = c.id AND q.status = 'PUBLISHED') AS published_quiz_count,
              (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id) AS enrollment_count,
              EXISTS (SELECT 1 FROM enrollments e WHERE e.course_id = c.id AND e.user_id = ?) AS is_enrolled
       FROM courses c
       JOIN users u ON u.id = c.instructor_id
       ${where}
       ORDER BY c.created_at DESC`,
      [userIdForEnroll, ...params]
    );

    res.json({ courses: rows });
  } catch (err) {
    next(err);
  }
});

// Distinct categories for filter dropdowns
router.get('/categories', async (_req, res, next) => {
  try {
    const rows = await query<RowDataPacket[]>(
      "SELECT DISTINCT category FROM courses WHERE status = 'PUBLISHED' ORDER BY category ASC"
    );
    res.json({ categories: rows.map((r) => r.category) });
  } catch (err) {
    next(err);
  }
});

// Instructor quick dashboard stats
router.get('/instructor/stats', requireAuth, requireRole('INSTRUCTOR', 'ADMIN'), async (req, res, next) => {
  try {
    const ownerFilter = req.user!.role === 'ADMIN' ? '' : 'WHERE c.instructor_id = ?';
    const params = req.user!.role === 'ADMIN' ? [] : [req.user!.id];

    const [stats] = await query<RowDataPacket[]>(
      `SELECT
         COUNT(DISTINCT c.id) AS total_courses,
         COUNT(DISTINCT CASE WHEN c.status = 'PUBLISHED' THEN c.id END) AS published_courses,
         COUNT(DISTINCT e.id) AS total_enrollments,
         COUNT(DISTINCT m.id) AS total_materials,
         COUNT(DISTINCT q.id) AS total_quizzes,
         COUNT(DISTINCT CASE WHEN qst.status = 'PENDING' THEN qst.id END) AS pending_questions
       FROM courses c
       LEFT JOIN enrollments e ON e.course_id = c.id
       LEFT JOIN materials m ON m.course_id = c.id
       LEFT JOIN quizzes q ON q.course_id = c.id
       LEFT JOIN questions qst ON qst.course_id = c.id
       ${ownerFilter}`,
      params
    );

    res.json({ stats });
  } catch (err) {
    next(err);
  }
});

// Course detail (authorized for owner, admin, or any user if published)
router.get('/:id', optionalAuth, validate({ params: idParam }), async (req, res, next) => {
  try {
    const courseId = req.params.id;
    const rows = await query<RowDataPacket[]>(
      `SELECT c.*, u.name AS instructor_name
       FROM courses c
       JOIN users u ON u.id = c.instructor_id
       WHERE c.id = ? LIMIT 1`,
      [courseId]
    );

    if (rows.length === 0) throw notFound('Course not found');
    const course = rows[0];

    const isOwner = req.user && course.instructor_id === req.user.id;
    const isAdmin = req.user?.role === 'ADMIN';

    if (course.status !== 'PUBLISHED' && !isOwner && !isAdmin) {
      throw notFound('Course not found');
    }

    let isEnrolled = false;
    if (req.user) {
      const enr = await query<RowDataPacket[]>(
        'SELECT id FROM enrollments WHERE course_id = ? AND user_id = ? LIMIT 1',
        [courseId, req.user.id]
      );
      isEnrolled = enr.length > 0;
    }

    const materials = await query<RowDataPacket[]>(
      `SELECT m.id, m.course_id, m.title, m.original_name, m.mime_type, m.size,
              m.study_notes, m.injection_flagged, m.injection_notes, m.sort_order, m.created_at,
              COALESCE(mp.completed, FALSE) AS completed
       FROM materials m
       LEFT JOIN material_progress mp ON mp.material_id = m.id AND mp.user_id = ?
       WHERE m.course_id = ?
       ORDER BY m.sort_order ASC, m.created_at ASC`,
      [req.user?.id ?? '', courseId]
    );

    const quizFilter = isOwner || isAdmin ? '' : "AND q.status = 'PUBLISHED'";
    const quizzes = await query<RowDataPacket[]>(
      `SELECT q.*,
              (SELECT COUNT(*) FROM questions qs WHERE qs.quiz_id = q.id AND qs.status = 'APPROVED') AS approved_question_count,
              (SELECT COUNT(*) FROM questions qs WHERE qs.quiz_id = q.id AND qs.status = 'PENDING') AS pending_question_count,
              (SELECT COUNT(*) FROM attempts a WHERE a.quiz_id = q.id AND a.user_id = ? AND a.status IN ('SUBMITTED', 'EXPIRED')) AS my_attempts_count,
              (SELECT MAX(a.percentage) FROM attempts a WHERE a.quiz_id = q.id AND a.user_id = ? AND a.status IN ('SUBMITTED', 'EXPIRED')) AS my_best_score
       FROM quizzes q
       WHERE q.course_id = ? ${quizFilter}
       ORDER BY q.created_at DESC`,
      [req.user?.id ?? '', req.user?.id ?? '', courseId]
    );

    const announcements = await query<RowDataPacket[]>(
      `SELECT a.id, a.title, a.body, a.created_at, u.name AS author_name
       FROM announcements a
       JOIN users u ON u.id = a.author_id
       WHERE a.course_id = ?
       ORDER BY a.created_at DESC`,
      [courseId]
    );

    const completedCount = materials.filter((m) => Boolean(m.completed)).length;
    const progressPercent = materials.length > 0 ? Math.round((completedCount / materials.length) * 100) : 0;

    res.json({
      course: {
        ...course,
        is_enrolled: isEnrolled,
        progress_percent: progressPercent,
        completed_materials: completedCount,
        total_materials: materials.length,
      },
      materials,
      quizzes,
      announcements,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, requireRole('INSTRUCTOR', 'ADMIN'), validate({ body: courseBodySchema }), async (req, res, next) => {
  try {
    const id = newId();
    const { title, description, category, level, coverColor, learningObjectives } = req.body;
    await execute(
      `INSERT INTO courses (id, title, description, category, level, cover_color, learning_objectives, status, instructor_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'DRAFT', ?)`,
      [id, title, description, category, level, coverColor, learningObjectives ? JSON.stringify(learningObjectives) : null, req.user!.id]
    );

    await logAudit({
      actorId: req.user!.id,
      action: 'COURSE_CREATE',
      entityType: 'course',
      entityId: id,
      metadata: { title },
      ipAddress: req.ip,
    });

    const [course] = await query<RowDataPacket[]>('SELECT * FROM courses WHERE id = ?', [id]);
    res.status(201).json({ course });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requireAuth, requireRole('INSTRUCTOR', 'ADMIN'), validate({ params: idParam, body: courseBodySchema.partial() }), async (req, res, next) => {
  try {
    await ensureCourseOwnerOrAdmin(req.params.id, req.user!.id, req.user!.role);
    const fields: string[] = [];
    const params: unknown[] = [];

    if (req.body.title !== undefined) { fields.push('title = ?'); params.push(req.body.title); }
    if (req.body.description !== undefined) { fields.push('description = ?'); params.push(req.body.description); }
    if (req.body.category !== undefined) { fields.push('category = ?'); params.push(req.body.category); }
    if (req.body.level !== undefined) { fields.push('level = ?'); params.push(req.body.level); }
    if (req.body.coverColor !== undefined) { fields.push('cover_color = ?'); params.push(req.body.coverColor); }
    if (req.body.learningObjectives !== undefined) {
      fields.push('learning_objectives = ?');
      params.push(JSON.stringify(req.body.learningObjectives));
    }

    if (fields.length > 0) {
      params.push(req.params.id);
      await execute(`UPDATE courses SET ${fields.join(', ')} WHERE id = ?`, params);
    }

    const [course] = await query<RowDataPacket[]>('SELECT * FROM courses WHERE id = ?', [req.params.id]);
    res.json({ course });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/status', requireAuth, requireRole('INSTRUCTOR', 'ADMIN'), validate({ params: idParam, body: statusSchema }), async (req, res, next) => {
  try {
    await ensureCourseOwnerOrAdmin(req.params.id, req.user!.id, req.user!.role);
    const { status } = req.body;

    if (status === 'PUBLISHED') {
      const [cnt] = await query<RowDataPacket[]>(
        'SELECT COUNT(*) AS cnt FROM materials WHERE course_id = ?',
        [req.params.id]
      );
      if (Number(cnt.cnt) === 0) {
        throw badRequest('Cannot publish a course with zero uploaded materials.');
      }
    }

    await execute('UPDATE courses SET status = ? WHERE id = ?', [status, req.params.id]);
    await logAudit({
      actorId: req.user!.id,
      action: status === 'PUBLISHED' ? 'COURSE_PUBLISH' : 'COURSE_UNPUBLISH',
      entityType: 'course',
      entityId: req.params.id,
      ipAddress: req.ip,
    });

    const [course] = await query<RowDataPacket[]>('SELECT * FROM courses WHERE id = ?', [req.params.id]);
    res.json({ course });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireAuth, requireRole('INSTRUCTOR', 'ADMIN'), validate({ params: idParam }), async (req, res, next) => {
  try {
    await ensureCourseOwnerOrAdmin(req.params.id, req.user!.id, req.user!.role);
    await execute('DELETE FROM courses WHERE id = ?', [req.params.id]);
    await logAudit({
      actorId: req.user!.id,
      action: 'COURSE_DELETE',
      entityType: 'course',
      entityId: req.params.id,
      ipAddress: req.ip,
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Enroll / Unenroll
router.post('/:id/enroll', requireAuth, requireRole('STUDENT', 'INSTRUCTOR', 'ADMIN'), validate({ params: idParam }), async (req, res, next) => {
  try {
    const [course] = await query<RowDataPacket[]>("SELECT id, status FROM courses WHERE id = ? AND status = 'PUBLISHED' LIMIT 1", [req.params.id]);
    if (!course) throw notFound('Published course not found');

    await execute(
      'INSERT IGNORE INTO enrollments (id, user_id, course_id) VALUES (?, ?, ?)',
      [newId(), req.user!.id, req.params.id]
    );
    res.status(201).json({ enrolled: true });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id/enroll', requireAuth, validate({ params: idParam }), async (req, res, next) => {
  try {
    await execute('DELETE FROM enrollments WHERE user_id = ? AND course_id = ?', [req.user!.id, req.params.id]);
    res.json({ enrolled: false });
  } catch (err) {
    next(err);
  }
});

// Student roster per course (P1)
router.get('/:id/roster', requireAuth, requireRole('INSTRUCTOR', 'ADMIN'), validate({ params: idParam }), async (req, res, next) => {
  try {
    await ensureCourseOwnerOrAdmin(req.params.id, req.user!.id, req.user!.role);
    const rows = await query<RowDataPacket[]>(
      `SELECT u.id, u.name, u.email, e.created_at AS enrolled_at,
              (SELECT COUNT(*) FROM materials m WHERE m.course_id = e.course_id) AS total_materials,
              (SELECT COUNT(*) FROM material_progress mp
               JOIN materials m ON m.id = mp.material_id
               WHERE m.course_id = e.course_id AND mp.user_id = u.id AND mp.completed = TRUE) AS completed_materials,
              (SELECT COUNT(*) FROM attempts a
               JOIN quizzes q ON q.id = a.quiz_id
               WHERE q.course_id = e.course_id AND a.user_id = u.id AND a.status IN ('SUBMITTED', 'EXPIRED')) AS attempts_count,
              (SELECT MAX(a.percentage) FROM attempts a
               JOIN quizzes q ON q.id = a.quiz_id
               WHERE q.course_id = e.course_id AND a.user_id = u.id AND a.status IN ('SUBMITTED', 'EXPIRED')) AS best_score
       FROM enrollments e
       JOIN users u ON u.id = e.user_id
       WHERE e.course_id = ?
       ORDER BY e.created_at DESC`,
      [req.params.id]
    );
    res.json({ roster: rows });
  } catch (err) {
    next(err);
  }
});

// Roster CSV Export (P1)
router.get('/:id/roster/export', requireAuth, requireRole('INSTRUCTOR', 'ADMIN'), validate({ params: idParam }), async (req, res, next) => {
  try {
    const course = await ensureCourseOwnerOrAdmin(req.params.id, req.user!.id, req.user!.role);
    const rows = await query<RowDataPacket[]>(
      `SELECT u.name, u.email, e.created_at AS enrolled_at,
              (SELECT COUNT(*) FROM materials m WHERE m.course_id = e.course_id) AS total_materials,
              (SELECT COUNT(*) FROM material_progress mp
               JOIN materials m ON m.id = mp.material_id
               WHERE m.course_id = e.course_id AND mp.user_id = u.id AND mp.completed = TRUE) AS completed_materials,
              (SELECT MAX(a.percentage) FROM attempts a
               JOIN quizzes q ON q.id = a.quiz_id
               WHERE q.course_id = e.course_id AND a.user_id = u.id AND a.status IN ('SUBMITTED', 'EXPIRED')) AS best_score
       FROM enrollments e
       JOIN users u ON u.id = e.user_id
       WHERE e.course_id = ?
       ORDER BY u.name ASC`,
      [req.params.id]
    );

    const csv = buildCsv(
      ['Name', 'Email', 'Enrolled At', 'Completed Materials', 'Total Materials', 'Progress %', 'Best Score %'],
      rows.map((r) => {
        const total = Number(r.total_materials) || 0;
        const comp = Number(r.completed_materials) || 0;
        const pct = total > 0 ? Math.round((comp / total) * 100) : 0;
        return [r.name, r.email, new Date(r.enrolled_at).toISOString(), comp, total, pct, r.best_score ?? 'N/A'];
      })
    );

    const safeTitle = String(course.title).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="roster-${safeTitle}.csv"`);
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

// Completion Certificate PDF (P1)
router.get('/:id/certificate', requireAuth, validate({ params: idParam }), async (req, res, next) => {
  try {
    const courseId = req.params.id;
    const [course] = await query<RowDataPacket[]>(
      `SELECT c.id, c.title, u.name AS instructor_name
       FROM courses c JOIN users u ON u.id = c.instructor_id
       WHERE c.id = ? LIMIT 1`,
      [courseId]
    );
    if (!course) throw notFound('Course not found');

    const [matCounts] = await query<RowDataPacket[]>(
      `SELECT
         (SELECT COUNT(*) FROM materials WHERE course_id = ?) AS total_materials,
         (SELECT COUNT(*) FROM material_progress mp
          JOIN materials m ON m.id = mp.material_id
          WHERE m.course_id = ? AND mp.user_id = ? AND mp.completed = TRUE) AS completed_materials`,
      [courseId, courseId, req.user!.id]
    );

    const total = Number(matCounts.total_materials);
    const completed = Number(matCounts.completed_materials);
    if (total === 0 || completed < total) {
      throw badRequest('Complete all course materials to unlock your completion certificate.');
    }

    const [quizPass] = await query<RowDataPacket[]>(
      `SELECT MAX(a.percentage) AS best_score
       FROM attempts a JOIN quizzes q ON q.id = a.quiz_id
       WHERE q.course_id = ? AND a.user_id = ? AND a.passed = TRUE AND a.status IN ('SUBMITTED', 'EXPIRED')`,
      [courseId, req.user!.id]
    );

    if (!quizPass || quizPass.best_score === null) {
      throw badRequest('Pass at least one quiz in this course to unlock your completion certificate.');
    }

    const now = new Date();
    const formattedDate = now.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    const certHash = `${req.user!.id.replace(/-/g, '').slice(0, 4)}${courseId.replace(/-/g, '').slice(0, 4)}`.toUpperCase();
    const formattedCertId = `LF-${now.getUTCFullYear()}-${certHash}`;

    streamCertificatePdf(res, {
      studentName: req.user!.name,
      courseTitle: course.title,
      instructorName: course.instructor_name,
      completedDate: formattedDate,
      bestScore: Number(quizPass.best_score),
      certificateId: formattedCertId,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
