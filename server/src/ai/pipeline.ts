import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { AIProvider, GeneratedQuestion, generatedQuizResponseSchema } from './provider.js';
import { GroqAIProvider } from './groq.js';
import { MockAIProvider } from './mock.js';
import { TextChunk } from './chunker.js';
import { deduplicateByText, passesQualityFilter, verifyQuoteInChunk } from './guardrails.js';

export function getAIProvider(): AIProvider {
  if (env.MOCK_AI) {
    return new MockAIProvider();
  }
  return new GroqAIProvider(env.GROQ_API_KEY);
}

export interface PipelineResult {
  provider: string;
  accepted: Array<GeneratedQuestion & { verifierVerdict: string | null }>;
  droppedCount: number;
  dropReasons: string[];
  attemptsUsed: number;
}

/**
 * Full AI Quiz Generation Pipeline with Guardrails:
 * 1. Generate structured JSON (up to 3 tries on Zod validation failure)
 * 2. Verify every sourceQuote exists inside its referenced chunk
 * 3. Quality filter (banned phrases, stray URLs/emails)
 * 4. Near-duplicate removal
 * 5. Optional verifier call checking answerability & uniqueness
 */
export async function runQuestionGenerationPipeline(params: {
  provider?: AIProvider;
  chunks: TextChunk[];
  numQuestions: number;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD' | 'MIXED';
  types: Array<'MCQ' | 'TRUE_FALSE' | 'MULTI_SELECT'>;
  topicHint?: string;
  verifierEnabled?: boolean;
}): Promise<PipelineResult> {
  const provider = params.provider ?? getAIProvider();
  const chunkMap = new Map(params.chunks.map((c) => [c.id, c]));
  const combinedSource = params.chunks.map((c) => c.content).join('\n');
  const dropReasons: string[] = [];

  let validatedQuestions: GeneratedQuestion[] = [];
  let attemptsUsed = 0;
  let lastError = '';

  for (let attempt = 1; attempt <= 3; attempt++) {
    attemptsUsed = attempt;
    let raw: unknown;
    try {
      raw = await provider.generateQuestionsRaw({
        chunks: params.chunks,
        numQuestions: params.numQuestions,
        difficulty: params.difficulty,
        types: params.types,
        topicHint: params.topicHint,
        validationFeedback: lastError || undefined,
      });
    } catch (err) {
      if (err instanceof SyntaxError) {
        lastError = `Invalid JSON returned by AI model: ${err.message}`;
        logger.warn({ attempt, error: lastError }, 'AI output was not valid JSON, retrying');
        continue;
      }
      throw err;
    }

    const parsed = generatedQuizResponseSchema.safeParse(raw);
    if (parsed.success) {
      validatedQuestions = parsed.data.questions;
      break;
    }

    lastError = parsed.error.errors.map((e) => `${e.path.join('.')}: ${e.message}`).join('; ');
    logger.warn({ attempt, error: lastError }, 'AI output failed Zod validation, retrying');
  }

  if (validatedQuestions.length === 0) {
    return {
      provider: provider.name,
      accepted: [],
      droppedCount: 0,
      dropReasons: [`Validation failed after ${attemptsUsed} attempts: ${lastError}`],
      attemptsUsed,
    };
  }

  // Quote verification & quality filter
  const verified: GeneratedQuestion[] = [];
  let droppedCount = 0;

  for (const q of validatedQuestions) {
    const chunk = chunkMap.get(q.sourceChunkId);
    if (!chunk) {
      droppedCount += 1;
      dropReasons.push(`Missing source chunk ${q.sourceChunkId}`);
      continue;
    }

    if (!verifyQuoteInChunk(q.sourceQuote, chunk.content)) {
      droppedCount += 1;
      dropReasons.push(`Quote verification failed for chunk ${q.sourceChunkId}`);
      continue;
    }

    const quality = passesQualityFilter(
      `${q.text} ${q.options.join(' ')} ${q.explanation}`,
      combinedSource
    );
    if (!quality.ok) {
      droppedCount += 1;
      dropReasons.push(quality.reason ?? 'Failed quality filter');
      continue;
    }

    verified.push(q);
  }

  // Deduplicate near-identical questions
  const deduped = deduplicateByText(verified);
  droppedCount += verified.length - deduped.length;

  // Optional verifier pass
  const useVerifier = params.verifierEnabled ?? env.AI_VERIFIER_ENABLED;
  let accepted: Array<GeneratedQuestion & { verifierVerdict: string | null }> = [];

  if (useVerifier && deduped.length > 0) {
    try {
      const verdicts = await provider.verifyQuestions({ questions: deduped });
      const verdictMap = new Map(verdicts.map((v) => [v.index, v]));
      deduped.forEach((q, idx) => {
        const v = verdictMap.get(idx);
        if (v && !v.pass) {
          droppedCount += 1;
          dropReasons.push(`Verifier rejected: ${v.reason}`);
          return;
        }
        accepted.push({
          ...q,
          verifierVerdict: v ? `PASS: ${v.reason}` : 'SKIPPED',
        });
      });
    } catch (err) {
      logger.warn({ err }, 'Verifier pass failed, proceeding with quote-verified questions');
      accepted = deduped.map((q) => ({ ...q, verifierVerdict: 'VERIFIER_UNAVAILABLE' }));
    }
  } else {
    accepted = deduped.map((q) => ({ ...q, verifierVerdict: 'SKIPPED' }));
  }

  logger.info(
    {
      provider: provider.name,
      requested: params.numQuestions,
      accepted: accepted.length,
      dropped: droppedCount,
      attemptsUsed,
    },
    'AI question generation pipeline completed'
  );

  return {
    provider: provider.name,
    accepted,
    droppedCount,
    dropReasons,
    attemptsUsed,
  };
}
