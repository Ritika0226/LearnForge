export interface TextChunk {
  id: string;
  materialId: string;
  courseId: string;
  chunkIndex: number;
  content: string;
  tokenEstimate: number;
}

export function normalizeText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Splits normalized text into overlapping chunks targeting ~800-1000 tokens (~3200-4000 chars).
 */
export function chunkText(
  materialId: string,
  courseId: string,
  rawText: string,
  targetChars = 3400,
  overlapChars = 400
): TextChunk[] {
  const cleaned = normalizeText(rawText);
  if (!cleaned) return [];

  const chunks: TextChunk[] = [];
  let start = 0;
  let index = 0;

  while (start < cleaned.length) {
    let end = Math.min(start + targetChars, cleaned.length);

    // Prefer splitting cleanly on a paragraph or sentence boundary
    if (end < cleaned.length) {
      const paragraphBreak = cleaned.lastIndexOf('\n\n', end);
      const sentenceBreak = cleaned.lastIndexOf('. ', end);
      if (paragraphBreak > start + targetChars * 0.5) {
        end = paragraphBreak + 2;
      } else if (sentenceBreak > start + targetChars * 0.5) {
        end = sentenceBreak + 2;
      }
    }

    const content = cleaned.slice(start, end).trim();
    if (content.length > 0) {
      chunks.push({
        id: `${materialId}-c${index}`,
        materialId,
        courseId,
        chunkIndex: index,
        content,
        tokenEstimate: Math.ceil(content.length / 4),
      });
      index += 1;
    }

    if (end >= cleaned.length) break;
    start = Math.max(start + 1, end - overlapChars);
  }

  return chunks;
}
