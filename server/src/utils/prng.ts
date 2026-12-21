/**
 * Deterministic seeded PRNG (Mulberry32) for reproducible per-attempt question/option shuffling.
 */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomSeed(): number {
  return Math.floor(Math.random() * 2147483647) + 1;
}

/**
 * Returns a shuffled array of indexes [0, 1, ..., length - 1].
 */
export function shuffledIndexes(length: number, seed: number): number[] {
  const arr = Array.from({ length }, (_, i) => i);
  const rng = createSeededRng(seed);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Maps selected indices in shuffled presentation order back to canonical original indices.
 * optionOrder[displayIdx] = originalIdx
 */
export function mapShuffledToOriginal(selectedDisplayIndexes: number[], optionOrder: number[]): number[] {
  const mapped = selectedDisplayIndexes
    .filter((idx) => Number.isInteger(idx) && idx >= 0 && idx < optionOrder.length)
    .map((idx) => optionOrder[idx]);
  return Array.from(new Set(mapped)).sort((a, b) => a - b);
}

/**
 * Maps original indices to shuffled presentation indices.
 */
export function mapOriginalToShuffled(originalIndexes: number[], optionOrder: number[]): number[] {
  const origSet = new Set(originalIndexes);
  const result: number[] = [];
  for (let i = 0; i < optionOrder.length; i++) {
    if (origSet.has(optionOrder[i])) result.push(i);
  }
  return result;
}
