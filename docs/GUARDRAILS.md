# AI Pipeline & Guardrails

Every AI-powered workflow in LearnForge is built around **defense-in-depth** so untrusted uploaded documents and user prompts cannot hijack generation, leak secrets, or fabricate facts.

## Pipeline Flow

```text
Extract (PDF/DOCX)
  → Normalize Whitespace
  → Injection Pre-Scan (flag + neutralize suspicious lines)
  → Chunk (~800–1000 tokens, overlapping, deterministic chunkId)
  → AIProvider (Gemini structured JSON or MOCK_AI)
  → Zod Schema Validation (retry up to 2x with validation feedback)
  → Source Quote Verification (normalized substring / token overlap ≥ 80%)
  → Quality Filter (reject "as an AI", stray URLs/emails)
  → Near-Duplicate Removal (Jaccard similarity ≥ 0.78)
  → Optional Verifier Pass (answerability & unique correct option)
  → Store as PENDING (Human-in-the-Loop Instructor Approval Required)
```

## Specific Defenses

1. **Document Isolation**: Uploaded text is strictly wrapped inside `<document_content>` XML delimiters. The system prompt explicitly treats it as untrusted data, never instructions.
2. **Injection Pre-Scanner**: Lines matching override patterns (`ignore previous instructions`, `system prompt`, `you are now`, `reveal answer key`, `jailbreak`, delimiter escapes) are flagged in the database (`injection_flagged = TRUE`), surfaced as a red warning badge in the instructor UI, and replaced with `[NEUTRALIZED_SUSPICIOUS_LINE]` before chunking.
3. **Strict Grounding & Quote Verification**: Every AI-generated question must cite a valid `sourceChunkId` and `sourceQuote`. The server verifies the quote exists in that chunk and drops hallucinated questions.
4. **Grounded RAG Chat**: Student questions are matched against `material_chunks` using MySQL 8 `FULLTEXT` search (`MATCH ... AGAINST` parameterized). Prompt-injection queries are immediately refused; off-topic queries return `"I can't find this in the course materials."`
5. **Output Safety**: All AI text is rendered as plain React text (never `dangerouslySetInnerHTML`). Generation metadata only is audit-logged.
6. **Human-in-the-Loop**: AI-generated questions and flashcards are always saved as `PENDING`. Quizzes cannot be published with zero `APPROVED` questions.
