import { z } from 'zod';
import { TextChunk } from './chunker.js';

export const generatedQuestionSchema = z
  .object({
    type: z.enum(['MCQ', 'TRUE_FALSE', 'MULTI_SELECT']),
    text: z.string().min(10).max(500),
    options: z.array(z.string().min(1).max(240)).min(2).max(4),
    correctIndexes: z.array(z.number().int().min(0).max(3)).min(1).max(3),
    explanation: z.string().min(8).max(600),
    difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']),
    topicTag: z.string().min(1).max(80).default('General'),
    bloomLevel: z
      .enum(['Remember', 'Understand', 'Apply', 'Analyze', 'Evaluate', 'Create'])
      .default('Understand'),
    sourceChunkId: z.string().min(1).max(80),
    sourceQuote: z.string().min(12).max(600),
  })
  .superRefine((q, ctx) => {
    const normalizedOptions = q.options.map((o) => o.trim().toLowerCase());
    const uniqueOptions = new Set(normalizedOptions);
    if (uniqueOptions.size !== q.options.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Options must be unique.',
        path: ['options'],
      });
    }

    const uniqueCorrect = new Set(q.correctIndexes);
    if (uniqueCorrect.size !== q.correctIndexes.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'correctIndexes must not contain duplicates.',
        path: ['correctIndexes'],
      });
    }

    for (const idx of q.correctIndexes) {
      if (idx >= q.options.length) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `correctIndex ${idx} out of bounds for ${q.options.length} options.`,
          path: ['correctIndexes'],
        });
      }
    }

    if (q.type === 'MCQ') {
      if (q.options.length !== 4) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'MCQ must have exactly 4 options.' });
      }
      if (q.correctIndexes.length !== 1) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'MCQ must have exactly 1 correct index.' });
      }
    } else if (q.type === 'TRUE_FALSE') {
      if (q.options.length !== 2) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'TRUE_FALSE must have exactly 2 options.' });
      }
      if (q.correctIndexes.length !== 1) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'TRUE_FALSE must have exactly 1 correct index.' });
      }
    } else if (q.type === 'MULTI_SELECT') {
      if (q.options.length !== 4) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'MULTI_SELECT must have exactly 4 options.' });
      }
      if (q.correctIndexes.length < 2) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'MULTI_SELECT must have at least 2 correct indexes.' });
      }
    }
  });

export const generatedQuizResponseSchema = z.object({
  questions: z.array(generatedQuestionSchema).min(1).max(25),
});

export type GeneratedQuestion = z.infer<typeof generatedQuestionSchema>;

export const verificationResultSchema = z.object({
  verdicts: z.array(
    z.object({
      index: z.number().int().min(0),
      pass: z.boolean(),
      reason: z.string().max(300),
    })
  ),
});

export const generatedFlashcardSchema = z.object({
  flashcards: z
    .array(
      z.object({
        front: z.string().min(5).max(300),
        back: z.string().min(5).max(600),
        sourceChunkId: z.string().min(1).max(80),
      })
    )
    .min(1)
    .max(20),
});

export const chatResponseSchema = z.object({
  answer: z.string().min(1).max(2000),
  citedChunkIds: z.array(z.string()).max(10),
  refused: z.boolean().default(false),
});

export const instructorAssistantSchema = z.object({
  content: z.string().min(10).max(3000),
  items: z.array(z.string().min(3).max(400)).max(12).optional(),
});

export interface GenerateQuestionsInput {
  chunks: TextChunk[];
  numQuestions: number;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD' | 'MIXED';
  types: Array<'MCQ' | 'TRUE_FALSE' | 'MULTI_SELECT'>;
  topicHint?: string;
  validationFeedback?: string;
}

export interface VerifyQuestionsInput {
  questions: GeneratedQuestion[];
}

export interface ChatInput {
  question: string;
  chunks: TextChunk[];
}

export interface GenerateFlashcardsInput {
  chunks: TextChunk[];
  count: number;
}

export interface InstructorAssistInput {
  task: 'COURSE_DESCRIPTION' | 'LEARNING_OBJECTIVES' | 'STUDY_NOTES';
  courseTitle: string;
  chunks: TextChunk[];
}

export interface AIProvider {
  readonly name: string;
  generateQuestionsRaw(input: GenerateQuestionsInput): Promise<unknown>;
  verifyQuestions(input: VerifyQuestionsInput): Promise<Array<{ index: number; pass: boolean; reason: string }>>;
  answerCourseQuestion(input: ChatInput): Promise<z.infer<typeof chatResponseSchema>>;
  generateFlashcards(input: GenerateFlashcardsInput): Promise<z.infer<typeof generatedFlashcardSchema>>;
  assistInstructor(input: InstructorAssistInput): Promise<z.infer<typeof instructorAssistantSchema>>;
}
