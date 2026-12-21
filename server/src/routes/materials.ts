import fs from 'node:fs/promises';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import pdfParse from 'pdf-parse';
import mammoth from 'mammoth';
import { z } from 'zod';
import { RowDataPacket } from 'mysql2/promise';
import { execute, query, withTransaction } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/roles.js';
import { validate } from '../middleware/validate.js';
import { env } from '../config/env.js';
import { newId } from '../utils/crypto.js';
import { badRequest, forbidden, notFound } from '../utils/errors.js';
import { sanitizeFilename, validateUploadedFile } from '../utils/fileValidation.js';
import { scanAndNeutralizeDocument } from '../ai/guardrails.js';
import { chunkText, normalizeText } from '../ai/chunker.js';
import { logAudit } from '../utils/audit.js';

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.MAX_UPLOAD_SIZE_MB * 1024 * 1024,
    files: 1,
  },
});

const courseIdParam = z.object({ courseId: z.string().uuid() });
const materialIdParam = z.object({ id: z.string().uuid() });
const renameSchema = z.object({ title: z.string().trim().min(2).max(200) });
const reorderSchema = z.object({ orderedIds: z.array(z.string().uuid()).min(1) });

async function ensureUploadDir(): Promise<string> {
  const dir = path.resolve(env.UPLOAD_DIR);
  await fs.mkdir(dir, { recursive: true });
  return dir;
}

async function assertCourseOwnerOrAdmin(courseId: string, userId: string, role: string) {
  const [course] = await query<RowDataPacket[]>('SELECT id, instructor_id FROM courses WHERE id = ? LIMIT 1', [courseId]);
  if (!course) throw notFound('Course not found');
  if (role !== 'ADMIN' && course.instructor_id !== userId) throw forbidden('You do not own this course');
}

async function extractTextFromBuffer(buffer: Buffer, ext: '.pdf' | '.docx'): Promise<string> {
  if (ext === '.pdf') {
    const parsed = await pdfParse(buffer);
    return parsed.text ?? '';
  }
  const result = await mammoth.extractRawText({ buffer });
  return result.value ?? '';
}

// Upload PDF/DOCX material to a course
router.post(
  '/courses/:courseId/materials',
  requireAuth,
  requireRole('INSTRUCTOR', 'ADMIN'),
  validate({ params: courseIdParam }),
  upload.single('file'),
  async (req, res, next) => {
    try {
      const courseId = req.params.courseId;
      await assertCourseOwnerOrAdmin(courseId, req.user!.id, req.user!.role);

      if (!req.file) {
        throw badRequest('Please attach a PDF or DOCX file.');
      }

      const validated = validateUploadedFile(
        req.file.originalname,
        req.file.mimetype,
        req.file.buffer
      );

      let extractedRaw = '';
      try {
        extractedRaw = await extractTextFromBuffer(req.file.buffer, validated.ext);
      } catch {
        throw badRequest('Could not extract text from this file. Ensure it is a valid, unencrypted PDF or DOCX.');
      }

      const normalized = normalizeText(extractedRaw);
      if (normalized.length < 20) {
        throw badRequest('No readable text found in document (scanned/image-only PDFs are not supported).');
      }

      // Prompt-injection pre-scan & neutralization
      const scan = scanAndNeutralizeDocument(normalized);

      const materialId = newId();
      const storedName = `${materialId}${validated.ext}`;
      const uploadDir = await ensureUploadDir();
      await fs.writeFile(path.join(uploadDir, storedName), req.file.buffer);

      const chunks = chunkText(materialId, courseId, scan.sanitizedText);
      const originalSafeName = sanitizeFilename(req.file.originalname);
      const title =
        typeof req.body.title === 'string' && req.body.title.trim().length >= 2
          ? req.body.title.trim().slice(0, 200)
          : originalSafeName.replace(/\.(pdf|docx)$/i, '');

      const [maxOrderRow] = await query<RowDataPacket[]>(
        'SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM materials WHERE course_id = ?',
        [courseId]
      );
      const sortOrder = Number(maxOrderRow.max_order) + 1;

      await withTransaction(async (conn) => {
        await conn.execute(
          `INSERT INTO materials
           (id, course_id, title, original_name, stored_name, mime_type, size, extracted_text, chunks, injection_flagged, injection_notes, sort_order)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            materialId,
            courseId,
            title,
            originalSafeName,
            storedName,
            validated.mimeType,
            req.file!.size,
            scan.sanitizedText,
            JSON.stringify(chunks),
            scan.flagged,
            scan.flagged ? JSON.stringify(scan.notes) : null,
            sortOrder,
          ]
        );

        for (const chunk of chunks) {
          await conn.execute(
            `INSERT INTO material_chunks (id, material_id, course_id, chunk_index, content, token_estimate)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [chunk.id, materialId, courseId, chunk.chunkIndex, chunk.content, chunk.tokenEstimate]
          );
        }
      });

      await logAudit({
        actorId: req.user!.id,
        action: 'MATERIAL_UPLOAD',
        entityType: 'material',
        entityId: materialId,
        metadata: { courseId, size: req.file.size, injectionFlagged: scan.flagged },
        ipAddress: req.ip,
      });

      res.status(201).json({
        material: {
          id: materialId,
          course_id: courseId,
          title,
          original_name: originalSafeName,
          mime_type: validated.mimeType,
          size: req.file.size,
          chunk_count: chunks.length,
          injection_flagged: scan.flagged,
          injection_notes: scan.notes,
          sort_order: sortOrder,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

// Authorized download route (owner, admin, or enrolled student of published course)
router.get('/materials/:id/download', requireAuth, validate({ params: materialIdParam }), async (req, res, next) => {
  try {
    const [material] = await query<RowDataPacket[]>(
      `SELECT m.*, c.instructor_id, c.status AS course_status
       FROM materials m
       JOIN courses c ON c.id = m.course_id
       WHERE m.id = ? LIMIT 1`,
      [req.params.id]
    );
    if (!material) throw notFound('Material not found');

    const isOwner = req.user!.id === material.instructor_id;
    const isAdmin = req.user!.role === 'ADMIN';
    let allowed = isOwner || isAdmin;

    if (!allowed && material.course_status === 'PUBLISHED') {
      const enr = await query<RowDataPacket[]>(
        'SELECT id FROM enrollments WHERE course_id = ? AND user_id = ? LIMIT 1',
        [material.course_id, req.user!.id]
      );
      allowed = enr.length > 0;
    }

    if (!allowed) throw forbidden('You are not authorized to download this material.');

    const filePath = path.join(path.resolve(env.UPLOAD_DIR), path.basename(material.stored_name));
    res.setHeader('Content-Type', material.mime_type);
    res.setHeader('Content-Disposition', `attachment; filename="${sanitizeFilename(material.original_name)}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');

    try {
      await fs.access(filePath);
      res.sendFile(filePath);
    } catch {
      // Fallback for seeded demo materials that have extracted text without physical file
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${sanitizeFilename(material.title)}.txt"`);
      res.send(material.extracted_text);
    }
  } catch (err) {
    next(err);
  }
});

// Rename material
router.patch('/materials/:id', requireAuth, requireRole('INSTRUCTOR', 'ADMIN'), validate({ params: materialIdParam, body: renameSchema }), async (req, res, next) => {
  try {
    const [material] = await query<RowDataPacket[]>('SELECT course_id FROM materials WHERE id = ? LIMIT 1', [req.params.id]);
    if (!material) throw notFound('Material not found');
    await assertCourseOwnerOrAdmin(material.course_id, req.user!.id, req.user!.role);

    await execute('UPDATE materials SET title = ? WHERE id = ?', [req.body.title, req.params.id]);
    res.json({ ok: true, title: req.body.title });
  } catch (err) {
    next(err);
  }
});

// Reorder materials
router.put('/courses/:courseId/materials/reorder', requireAuth, requireRole('INSTRUCTOR', 'ADMIN'), validate({ params: courseIdParam, body: reorderSchema }), async (req, res, next) => {
  try {
    await assertCourseOwnerOrAdmin(req.params.courseId, req.user!.id, req.user!.role);
    const { orderedIds } = req.body;

    await withTransaction(async (conn) => {
      for (let i = 0; i < orderedIds.length; i++) {
        await conn.execute(
          'UPDATE materials SET sort_order = ? WHERE id = ? AND course_id = ?',
          [i, orderedIds[i], req.params.courseId]
        );
      }
    });

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Delete material
router.delete('/materials/:id', requireAuth, requireRole('INSTRUCTOR', 'ADMIN'), validate({ params: materialIdParam }), async (req, res, next) => {
  try {
    const [material] = await query<RowDataPacket[]>('SELECT course_id, stored_name FROM materials WHERE id = ? LIMIT 1', [req.params.id]);
    if (!material) throw notFound('Material not found');
    await assertCourseOwnerOrAdmin(material.course_id, req.user!.id, req.user!.role);

    await execute('DELETE FROM materials WHERE id = ?', [req.params.id]);
    const filePath = path.join(path.resolve(env.UPLOAD_DIR), path.basename(material.stored_name));
    await fs.unlink(filePath).catch(() => undefined);

    await logAudit({
      actorId: req.user!.id,
      action: 'MATERIAL_DELETE',
      entityType: 'material',
      entityId: req.params.id,
      ipAddress: req.ip,
    });

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Toggle material completion for student
router.post('/materials/:id/complete', requireAuth, validate({ params: materialIdParam }), async (req, res, next) => {
  try {
    const completed = req.body?.completed !== false;
    const [material] = await query<RowDataPacket[]>(
      `SELECT m.id, m.course_id, c.status FROM materials m JOIN courses c ON c.id = m.course_id WHERE m.id = ? LIMIT 1`,
      [req.params.id]
    );
    if (!material) throw notFound('Material not found');

    await execute(
      `INSERT INTO material_progress (id, user_id, material_id, completed, completed_at)
       VALUES (?, ?, ?, ?, IF(? = TRUE, UTC_TIMESTAMP(3), NULL))
       ON DUPLICATE KEY UPDATE completed = VALUES(completed), completed_at = VALUES(completed_at)`,
      [newId(), req.user!.id, req.params.id, completed, completed]
    );

    res.json({ ok: true, completed });
  } catch (err) {
    next(err);
  }
});

export default router;
