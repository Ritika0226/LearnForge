import PDFDocument from 'pdfkit';
import { Response } from 'express';

export interface CertificateData {
  studentName: string;
  courseTitle: string;
  instructorName: string;
  completedDate: string;
  bestScore: number;
  certificateId: string;
}

export function streamCertificatePdf(res: Response, data: CertificateData): void {
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 0 });
  const pageWidth = doc.page.width;
  const pageHeight = doc.page.height;

  const safeFileId = data.certificateId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'cert';
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="certificate-${safeFileId}.pdf"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');

  doc.pipe(res);

  // Soft ivory background
  doc.rect(0, 0, pageWidth, pageHeight).fill('#FEFCF7');

  // Outer indigo border + thin inner border
  doc
    .rect(18, 18, pageWidth - 36, pageHeight - 36)
    .lineWidth(3.5)
    .stroke('#4F46E5');
  doc
    .rect(28, 28, pageWidth - 56, pageHeight - 56)
    .lineWidth(0.75)
    .stroke('#CBD5E1');

  // Brand name
  doc
    .font('Helvetica-Bold')
    .fontSize(19)
    .fillColor('#4F46E5')
    .text('LearnForge', 0, 68, { width: pageWidth, align: 'center' });

  // Subtitle
  doc
    .font('Helvetica')
    .fontSize(10.5)
    .fillColor('#475569')
    .text('CERTIFICATE OF COMPLETION', 0, 108, {
      width: pageWidth,
      align: 'center',
      characterSpacing: 3.5,
    });

  // Intro line
  doc
    .font('Helvetica')
    .fontSize(11.5)
    .fillColor('#64748B')
    .text('This is to certify that', 0, 152, { width: pageWidth, align: 'center' });

  // Student name (auto-scaled slightly for very long names)
  const nameFontSize = data.studentName.length > 28 ? 34 : data.studentName.length > 20 ? 40 : 48;
  doc
    .font('Times-Bold')
    .fontSize(nameFontSize)
    .fillColor('#0F172A')
    .text(data.studentName, 60, 184, { width: pageWidth - 120, align: 'center' });

  // Indigo accent underline beneath student name
  const nameLineWidth = 250;
  const nameLineX = (pageWidth - nameLineWidth) / 2;
  doc
    .moveTo(nameLineX, 246)
    .lineTo(nameLineX + nameLineWidth, 246)
    .lineWidth(1.6)
    .stroke('#4F46E5');

  // Completion text
  doc
    .font('Helvetica')
    .fontSize(11.5)
    .fillColor('#475569')
    .text('has successfully completed all course materials and passed the assessment for', 60, 270, {
      width: pageWidth - 120,
      align: 'center',
    });

  // Course title (deep indigo serif)
  const courseFontSize = data.courseTitle.length > 48 ? 21 : data.courseTitle.length > 34 ? 24 : 28;
  doc
    .font('Times-Bold')
    .fontSize(courseFontSize)
    .fillColor('#3730A3')
    .text(data.courseTitle, 70, 300, { width: pageWidth - 140, align: 'center' });

  // Final quiz score with green percentage
  const scoreValue = Number.isInteger(data.bestScore)
    ? `${data.bestScore}%`
    : `${data.bestScore.toFixed(0)}%`;
  const scorePrefix = 'Final quiz score: ';
  doc.font('Helvetica').fontSize(11.5);
  const prefixWidth = doc.widthOfString(scorePrefix);
  doc.font('Helvetica-Bold').fontSize(11.5);
  const scoreWidth = doc.widthOfString(scoreValue);
  const totalScoreWidth = prefixWidth + scoreWidth;
  const scoreStartX = (pageWidth - totalScoreWidth) / 2;

  doc
    .font('Helvetica')
    .fontSize(11.5)
    .fillColor('#475569')
    .text(scorePrefix, scoreStartX, 344, { lineBreak: false });
  doc
    .font('Helvetica-Bold')
    .fontSize(11.5)
    .fillColor('#059669')
    .text(scoreValue, scoreStartX + prefixWidth, 344, { lineBreak: false });

  // Bottom footer row: Date | Seal Badge | Instructor
  const footerLineY = 484;
  const colWidth = 210;
  const leftX = 94;
  const rightX = pageWidth - 94 - colWidth;

  // Date of completion (left)
  doc
    .font('Helvetica-Bold')
    .fontSize(11.5)
    .fillColor('#0F172A')
    .text(data.completedDate, leftX, footerLineY - 20, { width: colWidth, align: 'center' });
  doc
    .moveTo(leftX, footerLineY)
    .lineTo(leftX + colWidth, footerLineY)
    .lineWidth(0.9)
    .stroke('#475569');
  doc
    .font('Helvetica')
    .fontSize(10)
    .fillColor('#64748B')
    .text('Date of completion', leftX, footerLineY + 8, { width: colWidth, align: 'center' });

  // Course instructor (right)
  doc
    .font('Helvetica-Bold')
    .fontSize(11.5)
    .fillColor('#0F172A')
    .text(data.instructorName, rightX, footerLineY - 20, { width: colWidth, align: 'center' });
  doc
    .moveTo(rightX, footerLineY)
    .lineTo(rightX + colWidth, footerLineY)
    .lineWidth(0.9)
    .stroke('#475569');
  doc
    .font('Helvetica')
    .fontSize(10)
    .fillColor('#64748B')
    .text('Course Instructor', rightX, footerLineY + 8, { width: colWidth, align: 'center' });

  // Center verification circle badge
  const centerX = pageWidth / 2;
  const centerY = 468;
  doc.circle(centerX, centerY, 42).fill('#4F46E5');
  doc.circle(centerX, centerY, 34).lineWidth(1.5).stroke('#C7D2FE');

  // Crisp white checkmark
  doc
    .moveTo(centerX - 13, centerY + 1)
    .lineTo(centerX - 4, centerY + 10)
    .lineTo(centerX + 14, centerY - 10)
    .lineWidth(4.5)
    .lineCap('round')
    .lineJoin('round')
    .stroke('#FFFFFF');

  // Certificate ID
  doc
    .font('Helvetica')
    .fontSize(9.5)
    .fillColor('#64748B')
    .text(`Certificate ID: ${data.certificateId}`, 0, 526, {
      width: pageWidth,
      align: 'center',
    });

  doc.end();
}
