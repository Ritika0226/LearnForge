import {
  AIProvider,
  ChatInput,
  GenerateFlashcardsInput,
  GenerateQuestionsInput,
  InstructorAssistInput,
  VerifyQuestionsInput,
  chatResponseSchema,
  generatedFlashcardSchema,
  instructorAssistantSchema,
  verificationResultSchema,
} from './provider.js';
import {
  buildChatUserPrompt,
  buildQuizUserPrompt,
  CHAT_SYSTEM_PROMPT,
  QUIZ_SYSTEM_PROMPT,
  VERIFIER_SYSTEM_PROMPT,
} from './prompts.js';
import { env } from '../config/env.js';
import { serviceUnavailable } from '../utils/errors.js';

function parseJsonLoose(text: string): unknown {
  const trimmed = text.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const jsonStr = fenceMatch ? fenceMatch[1].trim() : trimmed;
  return JSON.parse(jsonStr);
}

/**
 * Keeps total prompt context safely under Groq free-tier token-per-minute limits (8k TPM).
 */
function trimChunksForBudget(chunks: GenerateQuestionsInput['chunks'], maxChars: number) {
  const selected: typeof chunks = [];
  let used = 0;
  for (const chunk of chunks) {
    if (used >= maxChars) break;
    const remaining = maxChars - used;
    if (chunk.content.length <= remaining) {
      selected.push(chunk);
      used += chunk.content.length;
    } else if (remaining > 200) {
      selected.push({ ...chunk, content: chunk.content.slice(0, remaining) });
      used += remaining;
    }
  }
  return selected.length > 0 ? selected : chunks.slice(0, 1);
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class GroqAIProvider implements AIProvider {
  public readonly name = 'groq';
  private readonly apiKey: string;
  private readonly endpoint = 'https://api.groq.com/openai/v1/chat/completions';

  constructor(apiKey: string) {
    if (!apiKey) {
      throw serviceUnavailable(
        'GROQ_API_KEY is not configured on the server. Set GROQ_API_KEY in .env or enable MOCK_AI=true for local demo/tests.'
      );
    }
    this.apiKey = apiKey;
  }

  private async callJson(systemInstruction: string, userPrompt: string, maxTokens = 2048): Promise<unknown> {
    let res: Response | null = null;

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        res = await fetch(this.endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.apiKey}`,
          },
          body: JSON.stringify({
            model: env.GROQ_MODEL,
            temperature: 0.2,
            max_tokens: maxTokens,
            response_format: { type: 'json_object' },
            messages: [
              { role: 'system', content: systemInstruction },
              { role: 'user', content: userPrompt },
            ],
          }),
        });
      } catch {
        throw serviceUnavailable(
          'Could not reach Groq API. Check your internet connection or set MOCK_AI=true for local testing.'
        );
      }

      if (res.status === 429 && attempt === 0) {
        const retryAfterSec = Number(res.headers.get('retry-after') ?? '3');
        const waitMs = Math.min(Math.max(retryAfterSec, 1), 6) * 1000;
        await sleep(waitMs);
        continue;
      }
      break;
    }

    if (!res || !res.ok) {
      const status = res?.status ?? 500;
      let apiMsg = '';
      try {
        const errBody = (await res?.json()) as { error?: { message?: string } } | undefined;
        apiMsg = errBody?.error?.message ?? '';
      } catch {
        apiMsg = '';
      }

      if (status === 429) {
        throw serviceUnavailable(
          `Groq API rate limit reached (free tier is 8,000 tokens/min). Wait a few seconds and try again, or set MOCK_AI=true.${apiMsg ? ` (${apiMsg.slice(0, 140)})` : ''}`
        );
      }
      if (status === 404) {
        throw serviceUnavailable(
          `Groq model "${env.GROQ_MODEL}" is unavailable. Update GROQ_MODEL in .env (e.g. openai/gpt-oss-120b or openai/gpt-oss-20b) or set MOCK_AI=true.`
        );
      }
      if (status === 401 || status === 403) {
        throw serviceUnavailable(
          'Groq API key was rejected. Verify GROQ_API_KEY in .env or set MOCK_AI=true.'
        );
      }
      throw serviceUnavailable('AI generation service (Groq) failed. Please try again or check server logs.');
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string | null } }>;
    };
    const text = data?.choices?.[0]?.message?.content ?? '';
    return parseJsonLoose(text);
  }

  async generateQuestionsRaw(input: GenerateQuestionsInput): Promise<unknown> {
    const trimmedChunks = trimChunksForBudget(input.chunks, 11000);
    return this.callJson(QUIZ_SYSTEM_PROMPT, buildQuizUserPrompt({ ...input, chunks: trimmedChunks }), 2500);
  }

  async verifyQuestions(input: VerifyQuestionsInput) {
    const payload = input.questions.map((q, index) => ({
      index,
      type: q.type,
      text: q.text,
      options: q.options,
      correctIndexes: q.correctIndexes,
      sourceQuote: q.sourceQuote,
    }));
    const raw = await this.callJson(
      VERIFIER_SYSTEM_PROMPT,
      `Verify these questions JSON:\n${JSON.stringify(payload)}\nReturn {"verdicts":[{"index":0,"pass":true,"reason":"..."}]}`,
      1200
    );
    const parsed = verificationResultSchema.parse(raw);
    return parsed.verdicts;
  }

  async answerCourseQuestion(input: ChatInput) {
    const trimmedChunks = trimChunksForBudget(input.chunks, 7000);
    const raw = await this.callJson(
      CHAT_SYSTEM_PROMPT,
      `${buildChatUserPrompt(input.question, trimmedChunks)}\nReturn JSON: {"answer":"...","citedChunkIds":["..."],"refused":false}`,
      900
    );
    return chatResponseSchema.parse(raw);
  }

  async generateFlashcards(input: GenerateFlashcardsInput) {
    const trimmedChunks = trimChunksForBudget(input.chunks, 7500);
    const serialized = trimmedChunks
      .map((c) => `<chunk id="${c.id}">\n${c.content}\n</chunk>`)
      .join('\n\n');
    const raw = await this.callJson(
      QUIZ_SYSTEM_PROMPT,
      `Create ${input.count} study flashcards grounded ONLY in the content below.\nReturn JSON: {"flashcards":[{"front":"...","back":"...","sourceChunkId":"..."}]}\n<document_content>\n${serialized}\n</document_content>`,
      1400
    );
    return generatedFlashcardSchema.parse(raw);
  }

  async assistInstructor(input: InstructorAssistInput) {
    const trimmedChunks = trimChunksForBudget(input.chunks, 7000);
    const serialized = trimmedChunks
      .map((c) => `<chunk id="${c.id}">\n${c.content}\n</chunk>`)
      .join('\n\n');
    const prompt =
      input.task === 'COURSE_DESCRIPTION'
        ? `Draft a concise, professional course description for "${input.courseTitle}" grounded only in the materials.`
        : input.task === 'LEARNING_OBJECTIVES'
          ? `Draft 4-6 measurable learning objectives for "${input.courseTitle}" grounded only in the materials. Put them in "items".`
          : `Draft concise study notes summarizing key concepts for "${input.courseTitle}" grounded only in the materials.`;
    const raw = await this.callJson(
      QUIZ_SYSTEM_PROMPT,
      `${prompt}\nReturn JSON: {"content":"...","items":["..."]}\n<document_content>\n${serialized}\n</document_content>`,
      1200
    );
    return instructorAssistantSchema.parse(raw);
  }
}
