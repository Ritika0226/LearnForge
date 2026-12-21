import { describe, it, expect } from 'vitest';
import { validateUploadedFile } from '../utils/fileValidation.js';

describe('Upload file validation (extension, MIME, magic bytes)', () => {
  it('accepts valid PDF with %PDF header', () => {
    const buf = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);
    const res = validateUploadedFile('lecture.pdf', 'application/pdf', buf);
    expect(res.ext).toBe('.pdf');
  });

  it('accepts valid DOCX with ZIP PK header', () => {
    const buf = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]);
    const res = validateUploadedFile(
      'notes.docx',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      buf
    );
    expect(res.ext).toBe('.docx');
  });

  it('rejects legacy .doc files with a clear message', () => {
    const buf = Buffer.from([0xd0, 0xcf, 0x11, 0xe0]);
    expect(() => validateUploadedFile('old.doc', 'application/msword', buf)).toThrow(/Legacy \.doc/);
  });

  it('rejects spoofed PDF with wrong magic bytes', () => {
    const buf = Buffer.from('NOT_A_PDF_FILE');
    expect(() => validateUploadedFile('fake.pdf', 'application/pdf', buf)).toThrow(/header/);
  });
});
