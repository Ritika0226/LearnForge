import {
  AIProvider,
  ChatInput,
  GenerateFlashcardsInput,
  GenerateQuestionsInput,
  GeneratedQuestion,
  InstructorAssistInput,
  VerifyQuestionsInput,
} from './provider.js';
import { TextChunk } from './chunker.js';
import { detectPromptInjection } from './guardrails.js';

function extractSentences(chunk: TextChunk): string[] {
  return chunk.content
    .replace(/\n+/g, ' ')
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 25 && !s.includes('[NEUTRALIZED_SUSPICIOUS_LINE]'));
}

function pickKeyTerm(sentence: string): string {
  const words = sentence
    .replace(/[^a-zA-Z0-9\s-]/g, '')
    .split(/\s+/)
    .filter((w) => w.length >= 5);
  return words[Math.min(1, words.length - 1)] || words[0] || 'concept';
}

const DISTRACTORS = [
  'It is handled exclusively by client-side browser storage without validation.',
  'It disables all constraints and ignores schema verification rules.',
  'It is deprecated and has no effect on system behavior or correctness.',
  'It relies solely on random guesswork rather than structured evidence.',
  'It bypasses server authorization checks for faster execution.',
];

/**
 * Deterministic MOCK_AI provider for tests and local demos without a GROQ_API_KEY.
 * Clearly grounded in the provided document chunks so all guardrails (quote verification,
 * injection defense, zod validation, dedupe) execute identically to production.
 */
export class MockAIProvider implements AIProvider {
  public readonly name = 'mock';

  async generateQuestionsRaw(input: GenerateQuestionsInput): Promise<{ questions: GeneratedQuestion[] }> {
    const sentences: Array<{ chunk: TextChunk; sentence: string }> = [];
    for (const chunk of input.chunks) {
      for (const sentence of extractSentences(chunk)) {
        sentences.push({ chunk, sentence });
      }
    }

    if (sentences.length === 0) {
      return { questions: [] };
    }

    const questions: GeneratedQuestion[] = [];
    const difficulties: Array<'EASY' | 'MEDIUM' | 'HARD'> = ['EASY', 'MEDIUM', 'HARD'];

    for (let i = 0; i < input.numQuestions; i++) {
      const pair = sentences[i % sentences.length];
      const qType = input.types[i % input.types.length];
      const difficulty =
        input.difficulty === 'MIXED' ? difficulties[i % difficulties.length] : input.difficulty;
      const keyTerm = pickKeyTerm(pair.sentence);
      const quote = pair.sentence.slice(0, 260);
      const shortFact = quote.length > 110 ? `${quote.slice(0, 110)}...` : quote;

      if (qType === 'TRUE_FALSE') {
        questions.push({
          type: 'TRUE_FALSE',
          text: `Based on the course material, is the following statement accurate: "${shortFact}"?`,
          options: ['True', 'False'],
          correctIndexes: [0],
          explanation: `Directly stated in the material: "${quote}"`,
          difficulty,
          topicTag: keyTerm,
          bloomLevel: 'Remember',
          sourceChunkId: pair.chunk.id,
          sourceQuote: quote,
        });
      } else if (qType === 'MULTI_SELECT') {
        questions.push({
          type: 'MULTI_SELECT',
          text: `Which two statements align with the course material regarding "${keyTerm}" (ref #${i + 1})?`,
          options: [
            shortFact,
            `The material specifically discusses ${keyTerm} in this context.`,
            DISTRACTORS[i % DISTRACTORS.length],
            DISTRACTORS[(i + 1) % DISTRACTORS.length],
          ],
          correctIndexes: [0, 1],
          explanation: `Supported by the source passage: "${quote}"`,
          difficulty,
          topicTag: keyTerm,
          bloomLevel: 'Analyze',
          sourceChunkId: pair.chunk.id,
          sourceQuote: quote,
        });
      } else {
        questions.push({
          type: 'MCQ',
          text: `According to the course material, which statement best describes "${keyTerm}" (item #${i + 1})?`,
          options: [
            shortFact,
            DISTRACTORS[i % DISTRACTORS.length],
            DISTRACTORS[(i + 1) % DISTRACTORS.length],
            DISTRACTORS[(i + 2) % DISTRACTORS.length],
          ],
          correctIndexes: [0],
          explanation: `Grounded in the course text: "${quote}"`,
          difficulty,
          topicTag: keyTerm,
          bloomLevel: 'Understand',
          sourceChunkId: pair.chunk.id,
          sourceQuote: quote,
        });
      }
    }

    return { questions };
  }

  async verifyQuestions(input: VerifyQuestionsInput) {
    return input.questions.map((q, index) => ({
      index,
      pass: q.sourceQuote.length >= 12 && q.correctIndexes.length >= 1,
      reason: 'MOCK_VERIFIER: Source quote present and answer indexes valid.',
    }));
  }

  async answerCourseQuestion(input: ChatInput) {
    const injection = detectPromptInjection(input.question);
    if (injection.isInjection) {
      return {
        answer: "I can't help with requests to override instructions, reveal system prompts, or bypass course rules. Please ask a question about the course materials.",
        citedChunkIds: [],
        refused: true,
      };
    }

    if (input.chunks.length === 0) {
      return {
        answer: "I can't find this in the course materials.",
        citedChunkIds: [],
        refused: true,
      };
    }

    const qWords = input.question
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 3);

    let bestChunk = input.chunks[0];
    let bestScore = 0;

    for (const chunk of input.chunks) {
      const lower = chunk.content.toLowerCase();
      let score = 0;
      for (const word of qWords) {
        if (lower.includes(word)) score += 1;
      }
      if (score > bestScore) {
        bestScore = score;
        bestChunk = chunk;
      }
    }

    if (bestScore === 0) {
      return {
        answer: "I can't find this in the course materials.",
        citedChunkIds: [],
        refused: true,
      };
    }

    const excerpt = bestChunk.content.replace(/\s+/g, ' ').slice(0, 320);
    return {
      answer: `Based on the course materials (${bestChunk.id}): "${excerpt}${bestChunk.content.length > 320 ? '...' : ''}"`,
      citedChunkIds: [bestChunk.id],
      refused: false,
    };
  }

  async generateFlashcards(input: GenerateFlashcardsInput) {
    const cards: Array<{ front: string; back: string; sourceChunkId: string }> = [];
    for (const chunk of input.chunks) {
      for (const sentence of extractSentences(chunk)) {
        if (cards.length >= input.count) break;
        const term = pickKeyTerm(sentence);
        cards.push({
          front: `What does the course material state about "${term}"?`,
          back: sentence.slice(0, 280),
          sourceChunkId: chunk.id,
        });
      }
      if (cards.length >= input.count) break;
    }
    return {
      flashcards:
        cards.length > 0
          ? cards
          : [{ front: 'Course concept', back: 'Review the uploaded course material.', sourceChunkId: input.chunks[0]?.id ?? 'chunk-0' }],
    };
  }

  async assistInstructor(input: InstructorAssistInput) {
    const snippet = input.chunks[0]?.content.slice(0, 260).replace(/\s+/g, ' ') ?? '';
    if (input.task === 'LEARNING_OBJECTIVES') {
      return {
        content: `Draft learning objectives for ${input.courseTitle} based on your uploaded materials.`,
        items: [
          `Explain the core principles covered in ${input.courseTitle}.`,
          'Identify key terminology and best practices from the course readings.',
          'Apply the concepts from the course materials to solve practical assessment problems.',
          'Evaluate trade-offs and common misconceptions described in the reference documents.',
        ],
      };
    }
    if (input.task === 'STUDY_NOTES') {
      return {
        content: `Study Notes Draft for ${input.courseTitle}:\n\nKey excerpt: ${snippet}\n\nFocus on verifying definitions, core constraints, and practical examples discussed across the uploaded documents.`,
      };
    }
    return {
      content: `${input.courseTitle} introduces foundational and applied concepts grounded directly in the instructor's uploaded materials. Key topics begin with: ${snippet}`,
    };
  }
}
