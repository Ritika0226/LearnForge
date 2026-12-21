export type QuestionType = 'MCQ' | 'TRUE_FALSE' | 'MULTI_SELECT';

export interface ScoreQuestionResult {
  isCorrect: boolean;
  pointsAwarded: number;
}

/**
 * Pure server-side question scoring function.
 * Expects both selectedOriginalIndexes and correctIndexes to be canonical (unshuffled) option indexes.
 */
export function scoreQuestion(
  type: QuestionType,
  correctIndexes: number[],
  selectedOriginalIndexes: number[],
  partialCredit = false
): ScoreQuestionResult {
  const correctSet = new Set(correctIndexes);
  const selectedSet = new Set(selectedOriginalIndexes);

  if (selectedSet.size === 0) {
    return { isCorrect: false, pointsAwarded: 0 };
  }

  if (type === 'MCQ' || type === 'TRUE_FALSE') {
    const isCorrect =
      selectedSet.size === 1 && correctSet.size === 1 && selectedSet.has(correctIndexes[0]);
    return { isCorrect, pointsAwarded: isCorrect ? 1 : 0 };
  }

  // MULTI_SELECT
  let correctSelected = 0;
  let wrongSelected = 0;

  for (const idx of selectedSet) {
    if (correctSet.has(idx)) correctSelected += 1;
    else wrongSelected += 1;
  }

  const exactMatch = correctSelected === correctSet.size && wrongSelected === 0;
  if (exactMatch) {
    return { isCorrect: true, pointsAwarded: 1 };
  }

  if (partialCredit && correctSet.size > 0) {
    const raw = (correctSelected - wrongSelected) / correctSet.size;
    const clamped = Math.max(0, Math.min(1, Number(raw.toFixed(2))));
    return { isCorrect: false, pointsAwarded: clamped };
  }

  return { isCorrect: false, pointsAwarded: 0 };
}
