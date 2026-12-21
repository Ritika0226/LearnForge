import { describe, it, expect } from 'vitest';
import { scoreQuestion } from '../utils/scoring.js';
import { mapShuffledToOriginal, shuffledIndexes } from '../utils/prng.js';

describe('Assessment scoring engine', () => {
  it('scores MCQ correctly', () => {
    expect(scoreQuestion('MCQ', [2], [2])).toEqual({ isCorrect: true, pointsAwarded: 1 });
    expect(scoreQuestion('MCQ', [2], [0])).toEqual({ isCorrect: false, pointsAwarded: 0 });
    expect(scoreQuestion('MCQ', [2], [])).toEqual({ isCorrect: false, pointsAwarded: 0 });
  });

  it('scores TRUE_FALSE correctly', () => {
    expect(scoreQuestion('TRUE_FALSE', [0], [0])).toEqual({ isCorrect: true, pointsAwarded: 1 });
    expect(scoreQuestion('TRUE_FALSE', [0], [1])).toEqual({ isCorrect: false, pointsAwarded: 0 });
  });

  it('scores MULTI_SELECT all-or-nothing by default', () => {
    expect(scoreQuestion('MULTI_SELECT', [0, 2], [2, 0])).toEqual({ isCorrect: true, pointsAwarded: 1 });
    expect(scoreQuestion('MULTI_SELECT', [0, 2], [0])).toEqual({ isCorrect: false, pointsAwarded: 0 });
    expect(scoreQuestion('MULTI_SELECT', [0, 2], [0, 1, 2])).toEqual({ isCorrect: false, pointsAwarded: 0 });
  });

  it('supports optional partial credit for MULTI_SELECT', () => {
    expect(scoreQuestion('MULTI_SELECT', [0, 2], [0], true)).toEqual({ isCorrect: false, pointsAwarded: 0.5 });
    expect(scoreQuestion('MULTI_SELECT', [0, 2], [0, 1], true)).toEqual({ isCorrect: false, pointsAwarded: 0 });
    expect(scoreQuestion('MULTI_SELECT', [0, 2], [1, 3], true)).toEqual({ isCorrect: false, pointsAwarded: 0 });
  });
});

describe('Seeded shuffle & index mapping', () => {
  it('produces deterministic shuffle for same seed', () => {
    const a = shuffledIndexes(6, 42);
    const b = shuffledIndexes(6, 42);
    expect(a).toEqual(b);
    expect([...a].sort()).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('maps shuffled display selections back to original canonical indices', () => {
    // display[0]=orig[2], display[1]=orig[0], display[2]=orig[3], display[3]=orig[1]
    const optionOrder = [2, 0, 3, 1];
    expect(mapShuffledToOriginal([0, 2], optionOrder)).toEqual([2, 3]);
    expect(mapShuffledToOriginal([1], optionOrder)).toEqual([0]);
  });
});
