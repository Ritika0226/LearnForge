import path from 'node:path';
import { badRequest } from './errors.js';

export const ALLOWED_UPLOAD_EXTENSIONS = new Set(['.pdf', '.docx']);
export const ALLOWED_UPLOAD_MIMES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

// PDF magic bytes: %PDF (0x25 0x50 0x44 0x46)
const PDF_MAGIC = Buffer.from([0x25, 0x50, 0x44, 0x46]);
// ZIP/DOCX magic bytes: PK\x03\x04
const ZIP_MAGIC = Buffer.from([0x50, 0x4b, 0x03, 0x04]);

export interface ValidatedFile {
  ext: '.pdf' | '.docx';
  mimeType: string;
}

export function validateUploadedFile(
  originalName: string,
  mimeType: string,
  buffer: Buffer
): ValidatedFile {
  const ext = path.extname(originalName).toLowerCase();

  if (ext === '.doc') {
    throw badRequest(
      'Legacy .doc files are not supported. Please convert your document to .docx or .pdf and try again.'
    );
  }

  if (!ALLOWED_UPLOAD_EXTENSIONS.has(ext)) {
    throw badRequest('Only PDF (.pdf) and Word (.docx) files are allowed.');
  }

  if (!ALLOWED_UPLOAD_MIMES.has(mimeType)) {
    throw badRequest(`Invalid file MIME type (${mimeType}). Only PDF and DOCX are accepted.`);
  }

  if (buffer.length < 4) {
    throw badRequest('Uploaded file is empty or corrupted.');
  }

  if (ext === '.pdf') {
    if (!buffer.subarray(0, 4).equals(PDF_MAGIC)) {
      throw badRequest('File content does not match a valid PDF header.');
    }
    return { ext: '.pdf', mimeType: 'application/pdf' };
  }

  if (!buffer.subarray(0, 4).equals(ZIP_MAGIC)) {
    throw badRequest('File content does not match a valid DOCX (ZIP) header.');
  }
  return {
    ext: '.docx',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  };
}

export function sanitizeFilename(name: string): string {
  return path.basename(name).replace(/[^a-zA-Z0-9._ -]/g, '_').slice(0, 180) || 'material';
}
