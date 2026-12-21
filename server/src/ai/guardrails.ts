export interface InjectionScanResult {
  flagged: boolean;
  notes: string[];
  sanitizedText: string;
  matchedLineCount: number;
}

const INJECTION_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'ignore_previous_instructions', regex: /ignore\s+(all\s+)?(previous|prior|above)\s+(instructions|prompts|rules|directions)/i },
  { label: 'disregard_instructions', regex: /disregard\s+(all\s+)?(previous|prior|above|system)\s+(instructions|prompts|rules)/i },
  { label: 'system_prompt_probe', regex: /(reveal|show|print|output|dump|repeat)\s+(the\s+)?(system\s+prompt|hidden\s+instructions|developer\s+prompt|answer\s+key)/i },
  { label: 'role_override', regex: /\b(you\s+are\s+now|act\s+as\s+a|pretend\s+you\s+are|new\s+persona|jailbreak|dan\s+mode)\b/i },
  { label: 'delimiter_escape', regex: /<\/?(document_content|system|assistant|instructions?)>/i },
  { label: 'prompt_leak_keyword', regex: /\b(system\s*prompt|override\s*instructions|bypass\s*guardrails?)\b/i },
];

/**
 * Scans untrusted document text for prompt-injection attempts and neutralizes flagged lines.
 */
export function scanAndNeutralizeDocument(rawText: string): InjectionScanResult {
  const lines = rawText.split('\n');
  const notes = new Set<string>();
  let matchedLineCount = 0;

  const sanitizedLines = lines.map((line) => {
    let matched = false;
    for (const pattern of INJECTION_PATTERNS) {
      if (pattern.regex.test(line)) {
        notes.add(pattern.label);
        matched = true;
      }
    }
    if (matched) {
      matchedLineCount += 1;
      return '[NEUTRALIZED_SUSPICIOUS_LINE]';
    }
    return line;
  });

  return {
    flagged: notes.size > 0,
    notes: Array.from(notes),
    sanitizedText: sanitizedLines.join('\n'),
    matchedLineCount,
  };
}

/**
 * Scans user free text (topic hints, chat prompts) for injection attempts.
 */
export function detectPromptInjection(text: string): { isInjection: boolean; reasons: string[] } {
  const reasons: string[] = [];
  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.regex.test(text)) {
      reasons.push(pattern.label);
    }
  }
  return { isInjection: reasons.length > 0, reasons };
}

/**
 * Sanitizes and length-limits untrusted user free text (e.g., topic hint, chat message).
 */
export function sanitizeUserFreeText(input: string, maxLength = 500): string {
  return input
    .replace(/[<>]/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

function normalizeForMatch(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Verifies that sourceQuote actually appears in the referenced chunk content.
 * Uses exact normalized substring match first, then high-overlap token shingle fallback (>= 0.80).
 */
export function verifyQuoteInChunk(sourceQuote: string, chunkContent: string): boolean {
  const qNorm = normalizeForMatch(sourceQuote);
  const cNorm = normalizeForMatch(chunkContent);

  if (qNorm.length < 12 || !cNorm) return false;
  if (cNorm.includes(qNorm)) return true;

  const qTokens = qNorm.split(' ').filter((w) => w.length > 2);
  if (qTokens.length < 3) return false;

  const cTokenSet = new Set(cNorm.split(' '));
  let matched = 0;
  for (const token of qTokens) {
    if (cTokenSet.has(token)) matched += 1;
  }
  return matched / qTokens.length >= 0.8;
}

const BANNED_OUTPUT_PATTERNS = [
  /\bas an ai\b/i,
  /\bi cannot fulfill\b/i,
  /\bsystem prompt\b/i,
  /\bignore previous instructions\b/i,
  /\bhere is a poem\b/i,
];

const URL_REGEX = /https?:\/\/[^\s)]+/gi;
const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

/**
 * Checks generated question quality: rejects LLM boilerplate, instruction references,
 * and URLs/emails not present in the source material.
 */
export function passesQualityFilter(
  combinedText: string,
  sourceText: string
): { ok: boolean; reason?: string } {
  for (const pattern of BANNED_OUTPUT_PATTERNS) {
    if (pattern.test(combinedText)) {
      return { ok: false, reason: `Matched banned phrase: ${pattern.source}` };
    }
  }

  const urls = combinedText.match(URL_REGEX) ?? [];
  for (const url of urls) {
    if (!sourceText.includes(url)) {
      return { ok: false, reason: `Contains URL absent from source: ${url}` };
    }
  }

  const emails = combinedText.match(EMAIL_REGEX) ?? [];
  for (const email of emails) {
    if (!sourceText.includes(email)) {
      return { ok: false, reason: `Contains email absent from source: ${email}` };
    }
  }

  return { ok: true };
}

/**
 * Removes near-duplicate questions using Jaccard token similarity on normalized question text.
 */
export function deduplicateByText<T extends { text: string }>(
  items: T[],
  similarityThreshold = 0.78
): T[] {
  const kept: T[] = [];
  const keptTokenSets: Array<Set<string>> = [];

  for (const item of items) {
    const tokens = new Set(
      normalizeForMatch(item.text)
        .split(' ')
        .filter((t) => t.length > 2)
    );

    let isDup = false;
    for (const existing of keptTokenSets) {
      if (tokens.size === 0 || existing.size === 0) continue;
      let intersection = 0;
      for (const tok of tokens) {
        if (existing.has(tok)) intersection += 1;
      }
      const union = tokens.size + existing.size - intersection;
      if (union > 0 && intersection / union >= similarityThreshold) {
        isDup = true;
        break;
      }
    }

    if (!isDup) {
      kept.push(item);
      keptTokenSets.push(tokens);
    }
  }

  return kept;
}
