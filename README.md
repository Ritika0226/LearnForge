# LearnForge

LearnForge is a full-stack Learning Management System (LMS) and assessment platform built with React, TypeScript, Express, and MySQL 8.0. Instructors upload PDF or DOCX study materials, generate draft quiz questions through a guardrailed AI pipeline (Groq API or a deterministic local mock provider), review and approve those questions with source quotes shown alongside each item, and publish timed or practice quizzes for students.

- **Demo Video:** TODO — upload to GitHub Releases, YouTube (unlisted), or Google Drive and paste the link here (the original local CapCut export `1221 (1)(1).mp4` is **108.33 MB**, which exceeds GitHub's 100 MB per-file push limit, so it is not committed directly to the repository).
- **Screenshots:** TODO
- **License:** TODO

---

## Demo Video

> **Local file:** `1221 (1)(1).mp4` (108.33 MB — too large to push directly to GitHub without Git LFS or compression).
>
> To embed or link it in GitHub:
> 1. **Recommended:** Upload it to **YouTube (Unlisted)**, **Google Drive**, or a **GitHub Release** asset and replace this note with the link.
> 2. **Or compress under 25–50 MB** (e.g., 720p H.264) and place it at `docs/demo/learnforge-demo.mp4`, then link it as `[Watch the demo video](docs/demo/learnforge-demo.mp4)`.

---

## 1. Project Overview and Features

### Instructor Features

- **Course management:** Create, edit, delete, and publish/unpublish courses. Publishing is blocked on the server if a course has zero uploaded materials.
- **Material uploads:** Upload `.pdf` or `.docx` files (up to `MAX_UPLOAD_SIZE_MB`, default 10 MB). Files are checked by extension, MIME type, and magic bytes (`%PDF` for PDF, `PK\x03\x04` for DOCX). Legacy `.doc` files are rejected with a message asking the user to convert to `.docx` or `.pdf`.
- **Material management:** Download uploaded files, rename materials, reorder materials (API endpoint), and delete materials.
- **Prompt-injection scan:** Extracted document text is scanned line by line before chunking. Lines matching configured override patterns are replaced with `[NEUTRALIZED_SUSPICIOUS_LINE]`, and the material is flagged in the database and UI.
- **AI quiz question generation:** Generate 5–20 draft questions per run from selected course materials, choosing difficulty (`EASY`, `MEDIUM`, `HARD`, `MIXED`), question types (`MCQ`, `TRUE_FALSE`, `MULTI_SELECT`), and an optional topic hint. All generated questions are stored with status `PENDING`.
- **Review and manual editing:** View each question's verified source quote, edit text/options/correct answers/explanation inline, approve or reject individually or in bulk (inside a transaction), regenerate a single question from its source chunk, delete questions, or add manual `MCQ`, `TRUE_FALSE`, and `MULTI_SELECT` questions.
- **Publishing gate and quiz settings:** Quizzes cannot be published with zero `APPROVED` questions. Instructors can configure duration (1–360 minutes), mode (`EXAM` or `PRACTICE`), passing score, max attempts, question shuffling, option shuffling, and duplicate existing quizzes.
- **Analytics and roster:** View course overview stats (total attempts, average score, median score and relative rank via MySQL 8 window functions, pass rate, completion rate), score distribution bar chart, daily attempts/average score line chart, and most-missed questions. View enrolled students and export the roster as CSV.
- **Announcements, flashcards, and AI course assistant:** Post and delete course announcements. Create manual flashcards or generate `PENDING` AI flashcards for approval. Generate grounded draft course descriptions, learning objectives, and study notes.

### Student Features

- **Catalog and enrollment:** Browse published courses with search, category, and level filters, and enroll or unenroll.
- **Course materials and progress:** Download/view materials through an authorized API route (`GET /api/materials/:id/download`), mark materials complete/incomplete, and track completion percentage.
- **Timed and practice quizzes:**
  - `EXAM` mode uses a server-stored UTC expiry time (`expires_at`), a client countdown synced to server time, autosave on selection, question navigator (answered/flagged/current), confirmation before submit, auto-submit on expiry, and tab-switch/blur event logging (non-punitive counter).
  - `PRACTICE` mode is untimed (server sets a 360-minute window and skips `max_attempts`) and returns immediate correctness feedback and explanations after each selection.
- **Results, history, mistakes, and bookmarks:** View attempt history with summary stats (total attempts, passed count, best score, average score), review detailed results when permitted by `show_results`, revisit missed questions (`/student/mistakes`), and bookmark questions from the results page (`/student/bookmarks`).
- **Study tools:** Ask course-scoped questions in the grounded AI Study Chat (using MySQL `FULLTEXT` retrieval with chunk citations and refusal rules), clear own chat history, and study approved flashcards with `KNOWN` / `NEEDS_REVIEW` status tracking.
- **Completion certificates:** Download a landscape A4 PDF certificate (`pdfkit`) after completing all course materials and passing at least one quiz in the course. Certificates display the logged-in student's name, course title, instructor name, best passing score, formatted date, and a derived ID (`LF-<year>-<8-char-hash>`).

### Admin Features

- **User management:** Search users by name or email, change roles (`ADMIN`, `INSTRUCTOR`, `STUDENT`), and activate/deactivate accounts (admins cannot deactivate their own account).
- **Course oversight:** View all courses (draft and published) with instructor name, enrollment count, and material count.
- **Audit log viewer:** Inspect the latest 200 entries from `audit_logs`.

- **Exam-paper landing page:** Features a geometric LearnForge mark, pure CSS 3D floating books, an interactive proof-linked quote demo, a 6-card Features section, and a 4-step How it works sheet with light/dark mode support.
- **Course cover banners:** Instructor dashboard and student catalog cards render local topic-matched photography from `client/public/images/courses/` (`security`, `database`, `ai`, `os`, `code`, `general`) with floating status badges.
- **Collapsible navigation:** All authenticated portals (Instructor, Student, Admin) use a compact top bar with a triple-line hamburger button that opens a slide-out sidebar drawer.
- **Simple auth screens:** Centered single-card Sign In / Create Account pages with role toggle cards (`Student` / `Instructor`) and quick demo-account fill buttons.

### Additional Backend Routes Without Dedicated Frontend Pages

- `POST /api/auth/forgot-password` and `POST /api/auth/reset-password` exist in the API (in non-production, reset tokens are logged via Pino instead of emailing).
- `GET /api/courses/:courseId/question-bank` exists for instructors/admins.
- `PUT /api/courses/:courseId/materials/reorder` exists for instructors/admins.

---

## 2. Tech Stack and Architecture

### Tech Stack

| Layer | Technologies (from `package.json`) |
| :--- | :--- |
| Frontend | React 18, TypeScript 5.7, Vite 6, Tailwind CSS 3, React Router 7, TanStack Query 5, Recharts 2, Lucide React |
| Backend | Node.js (>= 20), Express 4, TypeScript 5.7 (`tsx` for dev, `tsc` for build), Zod 3, Pino 9 / `pino-http`, Multer 1.4 |
| Database | MySQL 8.0 (`mysql2` 3.12, InnoDB, `utf8mb4`, UTC `DATETIME(3)`, `FULLTEXT` indexes, window functions) |
| Auth and HTTP middleware | `bcryptjs`, `jsonwebtoken` (`httpOnly`, `SameSite=Lax` cookie), `cookie-parser`, `helmet`, `cors`, `express-rate-limit` |
| AI and documents | Groq Chat Completions API (via native `fetch`), deterministic `MockAIProvider`, `pdf-parse`, `mammoth`, `pdfkit` |
| Testing | Vitest 2, React Testing Library 16, `jsdom` |

Note: `server/package.json` still lists `@google/genai` as a dependency, and `client/package.json` lists `react-hook-form` and `@hookform/resolvers`, though the active AI provider uses Groq via `fetch` and `MOCK_AI`.

### Architecture Diagram

```mermaid
flowchart LR
  subgraph Client["Frontend (client/) - React 18 + Vite"]
    UI["Landing, Auth, Instructor, Student and Admin Pages"]
    API_CLIENT["apiRequest() fetch wrapper (credentials: include)"]
  end

  subgraph Server["Backend (server/) - Express + TypeScript"]
    MW["Helmet CSP, CORS, Origin Check, Rate Limiter, JWT Cookie Auth"]
    ROUTES["REST Routes (/api/*)"]
    AI_PIPE["AI Pipeline and Guardrails"]
  end

  subgraph Storage["Data and External Services"]
    DB[("MySQL 8.0 (InnoDB, UTC, FULLTEXT)")]
    FS["Local Disk (UPLOAD_DIR, UUID filenames)"]
    GROQ["Groq API (openai-compatible JSON mode) or MOCK_AI"]
  end

  UI --> API_CLIENT
  API_CLIENT -->|"HTTP JSON / FormData"| MW
  MW --> ROUTES
  ROUTES -->|"Parameterized SQL"| DB
  ROUTES -->|"Authorized stream (nosniff)"| FS
  ROUTES --> AI_PIPE
  AI_PIPE --> GROQ
```

### Folder Structure

```text
LMS_System/
├── package.json                  # npm workspaces root (server + client)
├── .env.example                  # Environment variable template (no real secrets)
├── docs/
│   ├── ARCHITECTURE.md           # Design decisions and trade-offs
│   └── GUARDRAILS.md             # AI pipeline and guardrail notes
├── server/
│   ├── package.json
│   └── src/
│       ├── app.ts                # Express app, middleware, route mounting
│       ├── server.ts             # Server bootstrap
│       ├── config/
│       │   ├── env.ts            # Zod-validated environment loader
│       │   └── logger.ts         # Pino logger with field redaction
│       ├── db/
│       │   ├── pool.ts           # MySQL2 pool (UTC +00:00), transaction helper
│       │   ├── migrate.ts        # Plain SQL migration runner
│       │   ├── seed.ts           # Demo accounts, course, material, quiz, history
│       │   └── migrations/
│       │       └── 001_initial_schema.sql
│       ├── ai/
│       │   ├── provider.ts       # AIProvider interface and Zod output schemas
│       │   ├── groq.ts           # GroqAIProvider (fetch + budget trim + 429 retry)
│       │   ├── mock.ts           # Deterministic MockAIProvider
│       │   ├── chunker.ts        # Text normalization and overlapping chunker
│       │   ├── guardrails.ts     # Injection scan, quote check, quality & dedupe
│       │   ├── prompts.ts        # System and user prompt builders
│       │   └── pipeline.ts       # End-to-end question generation pipeline
│       ├── middleware/
│       │   ├── auth.ts           # JWT cookie auth (requireAuth / optionalAuth)
│       │   ├── roles.ts          # Role-based access check
│       │   ├── validate.ts       # Zod request validation (body/params/query)
│       │   ├── originCheck.ts    # Origin/Referer check on mutating requests
│       │   ├── rateLimit.ts      # In-memory rate limiters
│       │   └── error.ts          # Not-found and error handlers
│       ├── routes/               # auth, courses, materials, quizzes, questions,
│       │                         # attempts, analytics, chat, flashcards,
│       │                         # announcements, admin
│       ├── utils/                # crypto, prng, scoring, fileValidation, audit,
│       │                         # csv, certificate, errors
│       └── __tests__/
│           ├── fileValidation.test.ts
│           ├── guardrails.test.ts
│           └── scoring.test.ts
└── client/
    ├── package.json
    ├── index.html                # Title, SVG favicon, Google Font (Caveat)
    ├── public/images/courses/    # Local topic-matched cover photos (6 JPGs)
    └── src/
        ├── App.tsx               # Route tree and providers
        ├── index.css             # Tailwind layers and 3D book keyframes
        ├── lib/api.ts            # Fetch wrapper and JSON array helper
        ├── hooks/                # useAuth, useTheme, useToast
        ├── layouts/              # PortalLayout (collapsible drawer sidebar)
        ├── routes/               # ProtectedRoute
        ├── components/           # LearnForgeLogo, FloatingBooks3D,
        │                         # CourseCoverBanner, UI primitives
        │   └── UI.test.tsx
        └── pages/                # LandingPage, AuthPages, InstructorDashboard,
                                  # InstructorCoursePage, QuizEditorPage,
                                  # StudentCatalogPage, StudentCoursePage,
                                  # QuizAttemptPage, QuizResultsPage,
                                  # StudentProgressPage, AdminPage
```

---

## 3. Setup and Installation

### Prerequisites

- **Node.js 20 or newer** (`"engines": { "node": ">=20.0.0" }` in root `package.json`)
- **MySQL 8.0** running locally (schema uses `CHECK` constraints, `FULLTEXT` indexes, stored generated columns, and window functions)

### Step 1: Create the Databases

Connect to MySQL as an admin user and create the main and test databases (and an app user if you do not use an existing one):

```sql
CREATE DATABASE IF NOT EXISTS lms_platform CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS lms_platform_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'lms_app'@'localhost' IDENTIFIED BY 'YOUR_STRONG_PASSWORD';
GRANT ALL PRIVILEGES ON lms_platform.* TO 'lms_app'@'localhost';
GRANT ALL PRIVILEGES ON lms_platform_test.* TO 'lms_app'@'localhost';
FLUSH PRIVILEGES;
```

### Step 2: Configure Environment Variables

Copy `.env.example` to `.env` in the repository root and update `DB_USER`, `DB_PASSWORD`, and `JWT_SECRET`. Keep `MOCK_AI=true` to run without a Groq API key, or set `MOCK_AI=false` and provide `GROQ_API_KEY`.

```bash
cp .env.example .env
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

### Step 3: Install, Migrate, Seed, and Run

```bash
npm install
npm run db:migrate
npm run seed
npm run dev
```

- Frontend: `http://localhost:5173`
- API health check: `http://localhost:4000/api/health`

### Step 4: Verify (Typecheck, Tests, Build)

```bash
npm run typecheck
npm test
npm run build
```

Individual workspace test commands:

- `npm run test:server` — runs 3 test files (17 tests): `scoring.test.ts`, `fileValidation.test.ts`, `guardrails.test.ts`.
- `npm run test:client` — runs 1 test file (2 tests): `UI.test.tsx`.

### Demo Accounts (created by `npm run seed`)

| Role | Name | Email | Password |
| :--- | :--- | :--- | :--- |
| Admin | Priya Nair | `admin@lms.demo` | `AdminPass123!` |
| Instructor | Prof. Aarav Mehta | `instructor@lms.demo` | `Instructor123!` |
| Student | Ritika Chaurasiya | `ritika@lms.demo` | `Student123!` |
| Student | Rohan Verma | `rohan@lms.demo` | `Student123!` |

---

## 4. Environment Variables

Variables are loaded from `server/.env` first (if present) and then root `.env`, and validated at startup with Zod in `server/src/config/env.ts`. Do not commit real `.env` values.

| Name | Purpose | Required / Optional | Placeholder Example |
| :--- | :--- | :--- | :--- |
| `NODE_ENV` | Runtime mode (`development`, `production`, `test`). Controls test DB selection, secure cookie flag, and logging level. | Optional (default `development`) | `development` |
| `PORT` | Port the Express server listens on. | Optional (default `4000`) | `4000` |
| `CLIENT_ORIGIN` | Comma-separated allowed frontend origin(s) for CORS, CSP `connect-src`, and `originCheck`. | Optional (default `http://localhost:5173`) | `http://localhost:5173` |
| `DB_HOST` | MySQL host. | Optional (default `127.0.0.1`) | `127.0.0.1` |
| `DB_PORT` | MySQL port. | Optional (default `3306`) | `3306` |
| `DB_USER` | MySQL username. | Optional in code (default `root`); set in practice | `lms_app` |
| `DB_PASSWORD` | MySQL password. | Optional in code (default empty); required for password-protected MySQL | `change_me_strong_password` |
| `DB_NAME` | Main MySQL database name. | Optional (default `lms_platform`) | `lms_platform` |
| `TEST_DB_NAME` | Database name used when `NODE_ENV=test`. | Optional (default `lms_platform_test`) | `lms_platform_test` |
| `JWT_SECRET` | Secret key used to sign/verify JWT auth cookies (minimum 16 chars). | Required in production (has dev-only fallback in code) | `replace_with_a_64_char_random_hex_secret` |
| `JWT_EXPIRES_IN` | JWT expiration duration string. | Optional (default `7d`) | `7d` |
| `BCRYPT_ROUNDS` | bcrypt hashing cost factor (4–15). | Optional (default `12`) | `12` |
| `MOCK_AI` | Set to `true` or `1` to use the deterministic `MockAIProvider` instead of calling Groq. | Optional (defaults to `false` if unset; `.env.example` sets `true`) | `true` |
| `GROQ_API_KEY` | Server-side Groq API key (never sent to the browser). | Required when `MOCK_AI=false` | `gsk_your_groq_api_key_here` |
| `GROQ_MODEL` | Groq model identifier used for chat completions. | Optional (default `openai/gpt-oss-120b`) | `openai/gpt-oss-120b` |
| `AI_VERIFIER_ENABLED` | Enables the secondary AI verifier pass on generated questions (`false` or `0` disables it). | Optional (default `true`) | `true` |
| `UPLOAD_DIR` | Local directory outside static routes where uploaded files are stored. | Optional (default `./storage/uploads`) | `./storage/uploads` |
| `MAX_UPLOAD_SIZE_MB` | Maximum allowed upload file size in MB (1–25). | Optional (default `10`) | `10` |
| `VITE_API_URL` | Frontend API base URL (the only variable exposed to browser builds via Vite). | Optional (client falls back to `/api`) | `http://localhost:4000/api` |

---

## 5. AI Integration and Guardrails

### Provider Selection

All AI workflows go through the `AIProvider` interface (`server/src/ai/provider.ts`):

- **`GroqAIProvider` (`server/src/ai/groq.ts`):** Calls `https://api.groq.com/openai/v1/chat/completions` using native `fetch` with `response_format: { type: 'json_object' }` and `temperature: 0.2`. To stay within smaller free-tier token-per-minute limits, it trims chunk context by character budget (`11000` chars for quiz generation, `7000–7500` chars for chat/flashcards/assistant) and retries once on HTTP `429` using the `retry-after` header (capped at 6 seconds).
- **`MockAIProvider` (`server/src/ai/mock.ts`):** Deterministic local implementation used when `MOCK_AI=true`. It constructs grounded questions, flashcards, chat replies, and drafts directly from input chunks so the same validation and quote-verification pipeline runs in tests and offline demos.

### Quiz Generation Pipeline Flow

```mermaid
flowchart TD
  A["PDF or DOCX upload"] --> B["Validate extension, MIME type, and magic bytes"]
  B --> C["Extract text (pdf-parse or mammoth) and normalize whitespace"]
  C --> D["Injection pre-scan (flag material + neutralize matching lines)"]
  D --> E["Split into overlapping chunks (~3400 chars, 400-char overlap)"]
  E --> F["Call AIProvider inside <document_content> delimiters (up to 3 attempts)"]
  F --> G["Zod schema validation (types, unique options, index bounds)"]
  G --> H["Source-quote verification against referenced chunk"]
  H --> I["Quality filter (banned phrases, URLs/emails absent from source)"]
  I --> J["Near-duplicate removal (Jaccard token similarity >= 0.78)"]
  J --> K{"AI_VERIFIER_ENABLED?"}
  K -->|Yes| L["Secondary verifier call (answerability & unique answer)"]
  K -->|No| M["Mark verifier_verdict as SKIPPED"]
  L --> N["Store accepted questions as PENDING"]
  M --> N
  N --> O["Instructor reviews, edits, and approves before publishing"]
```

### Guardrail Details and What Each Guardrail Cannot Catch

| Guardrail | What it does | What it cannot catch |
| :--- | :--- | :--- |
| **Document isolation** (`prompts.ts`) | Wraps chunk text in `<document_content>` tags and instructs the model to treat it as untrusted data. | LLMs are probabilistic; sophisticated or indirect phrasing may still influence tone, focus, or outputs despite delimiter instructions. |
| **Prompt-injection pre-scanner** (`guardrails.ts`) | Matches lines against 6 regex categories (`ignore_previous_instructions`, `disregard_instructions`, `system_prompt_probe`, `role_override`, `delimiter_escape`, `prompt_leak_keyword`), flags the material (`injection_flagged = TRUE`), and replaces matched lines with `[NEUTRALIZED_SUSPICIOUS_LINE]`. Also runs on student chat messages. | Paraphrased, encoded (e.g., Base64/homoglyphs), non-English, or multi-line split injection attempts that do not match the 6 regexes. Also, `topicHint` in `POST /api/quizzes/:id/generate` is sanitized by stripping `<`/`>` and control characters, not blocked by `detectPromptInjection`. |
| **Chunking** (`chunker.ts`) | Normalizes whitespace and splits text into overlapping ~3400-char (~850 token) chunks with 400-char overlap, preferring paragraph/sentence breaks. | Meaning split awkwardly across chunk boundaries when no break exists in the second half; concepts that require synthesizing more than the 6 fetched chunks (`LIMIT 6` in `quizzes.ts`). |
| **Zod schema validation** (`provider.ts`, `pipeline.ts`) | Enforces exact JSON shape, question type rules (`MCQ`: 4 options / 1 correct, `TRUE_FALSE`: 2 options / 1 correct, `MULTI_SELECT`: 4 options / 2–3 correct), unique options, and in-bounds indexes. Retries up to 3 total attempts (2 retries) on invalid JSON or schema errors. | Structurally valid JSON that is factually wrong, ambiguous, poorly worded, or has a plausible-sounding wrong answer marked as correct. |
| **Source-quote verification** (`guardrails.ts`) | Checks that `sourceQuote` (at least 12 normalized chars) appears in the referenced `sourceChunkId` via exact normalized substring match, or token overlap >= 80% for words longer than 2 characters. | A question that quotes a real sentence accurately while misinterpreting it, negating its meaning, or assigning the wrong `correctIndexes`. Token overlap >= 80% can also pass slightly altered quotes. |
| **Quality filter** (`guardrails.ts`) | Rejects outputs containing a small list of banned phrases (`as an ai`, `i cannot fulfill`, `system prompt`, `ignore previous instructions`, `here is a poem`) and URLs/emails not present in the source text. | Subtle bias, awkward phrasing, wrong distractors, or misleading statements that do not contain those exact phrases, URLs, or emails. |
| **Near-duplicate removal** (`guardrails.ts`) | Drops items whose normalized question text has Jaccard token similarity >= 0.78 with an earlier kept question. | Semantically identical questions phrased with different vocabulary or synonyms. |
| **Optional verifier pass** (`pipeline.ts`, `groq.ts`) | Asks the AI model to check answerability from `sourceQuote` and uniqueness of the correct answer. Drops items explicitly marked `pass: false`. | When the verifier call itself throws an error, the pipeline logs a warning and **fails open** (`VERIFIER_UNAVAILABLE`), keeping quote-verified questions. It also uses the same model family as generation, so it can share blind spots. |
| **Human-in-the-loop approval** (`quizzes.ts`, `flashcards.ts`) | Saves all AI-generated questions and flashcards as `PENDING`. Blocks quiz publishing until at least 1 question is `APPROVED`. | Does not prevent an instructor from clicking "Approve all pending" without carefully reading each question. |
| **Grounded study chat** (`chat.ts`) | Uses parameterized MySQL `FULLTEXT` search to retrieve up to 5 chunks (falls back to first 5 chunks if `FULLTEXT` returns no hits) and instructs the model to answer only from those chunks or refuse with `"I can't find this in the course materials."`. | Keyword-based `FULLTEXT` can miss relevant passages that use synonyms. In live Groq mode, the model could still paraphrase loosely or fail to refuse borderline off-topic questions. |

Output rendering note: React renders all AI text as standard JSX text rather than `dangerouslySetInnerHTML`. API keys and sensitive headers are redacted from Pino logs in `server/src/config/logger.ts`.

---

## 6. Important Design and Technical Decisions

| Decision | Why | Trade-off |
| :--- | :--- | :--- |
| **Separate React SPA + Express API** | Clean separation between UI and server logic, strict CORS with `httpOnly` `SameSite=Lax` JWT cookies, and independent build/deploy targets. | Requires managing CORS, `CLIENT_ORIGIN`, cookie settings, and `originCheck` middleware. |
| **MySQL 8.0 with plain SQL migrations (`mysql2/promise`)** | Full control over DDL, foreign keys, `CHECK` constraints, `FULLTEXT` indexes, and window functions (`ROW_NUMBER()`, `PERCENT_RANK()`), with parameterized `?` queries. | More manual SQL to maintain compared to an ORM, and schema changes require writing new migration files. |
| **Single active attempt via stored generated column** | MySQL lacks partial unique indexes. `attempts` uses `active_flag TINYINT AS (IF(status = 'IN_PROGRESS', 1, NULL)) STORED` with `UNIQUE (user_id, quiz_id, active_flag)`. Because `NULL` values do not collide in MySQL unique indexes, students can have many finished attempts but at most one `IN_PROGRESS` attempt per quiz. | Database-specific syntax tied to MySQL 8.0. |
| **Server-authoritative UTC clock and lazy expiry** | Every pooled connection runs `SET time_zone = '+00:00'`. Deadlines are stored as `expires_at` in MySQL UTC time and checked with a 5-second grace window. Unsubmitted expired attempts are scored lazily on the next read, autosave, start, or submit call. | No background cron job is needed, but an expired attempt's DB status stays `IN_PROGRESS` until an endpoint touches it. |
| **Seeded per-attempt shuffling (`Mulberry32`)** | Each attempt stores an integer seed plus `question_order` and `option_orders` JSON so reloads keep the exact same order, and display indexes are mapped back to original canonical indexes during grading. | Slightly more state stored per attempt and mapping logic on every grade/result read. |
| **Row-locked submission transaction (`SELECT ... FOR UPDATE`)** | Prevents race conditions if a student double-clicks submit or the timer auto-submits concurrently. Re-submitting an already `SUBMITTED` or `EXPIRED` attempt returns the stored result idempotently. | Short-lived InnoDB row lock during grading. |
| **Local disk storage with UUID filenames** | Keeps uploaded documents outside static directories, prevents path-traversal collisions via `path.basename` + UUID naming, and enforces authorization checks on `GET /api/materials/:id/download`. | Files are tied to a single server filesystem (not suited for multi-instance horizontal scaling without object storage). |
| **In-memory rate limiting** | Simple setup with zero external infrastructure (`express-rate-limit` for general, auth, AI, and chat routes). | Counters reset on server restart and are not shared across multiple server processes. |
| **Deterministic `MOCK_AI` provider behind `AIProvider`** | Allows repeatable automated tests and local demos without consuming API quota or requiring a Groq key. | Mock questions are template-based and do not reflect the fluency of a real LLM. |
| **Legacy `.doc` files rejected** | Binary `.doc` parsing is more complex and error-prone than XML-based `.docx` (`mammoth`) and `.pdf` (`pdf-parse`). | Instructors with older `.doc` files must convert them before uploading. |

---

## 7. Known Limitations and Future Improvements

### Known Limitations

- **No OCR for scanned PDFs:** Documents with fewer than 20 characters of extracted text are rejected.
- **Legacy `.doc` rejected:** Only `.pdf` and `.docx` files pass validation.
- **Single-instance storage and rate limiting:** Uploaded files live in local `UPLOAD_DIR`, and rate limits live in server memory.
- **Keyword-based retrieval only:** Grounded chat uses MySQL `FULLTEXT` search rather than vector embeddings; if `FULLTEXT` returns zero rows, it falls back to the first 5 chunks of the course.
- **Limited test coverage:** Automated tests cover unit logic for scoring/PRNG, file validation, guardrails/mock pipeline, and 2 shared UI components. There are no end-to-end (browser) tests or live MySQL integration tests in the repository.
- **Missing UI for some backend endpoints:** Password reset (`forgot-password`/`reset-password` logs tokens in dev only), course question bank, and material reordering have API routes without dedicated UI screens.
- **Flashcard status/delete ownership check:** `PATCH /api/flashcards/:id/status` and `DELETE /api/flashcards/:id` check role (`INSTRUCTOR` or `ADMIN`) but do not verify course ownership on the server.
- **Answer autosave membership check:** `PUT /api/attempts/:id/answer` verifies attempt ownership and deadline, but does not verify that `questionId` is in `attempt.question_order`.
- **Quiz `topicHint` injection scan:** `POST /api/quizzes/:id/generate` strips angle brackets and control chars from `topicHint`, but does not run `detectPromptInjection`.
- **Stale unused dependencies:** `server/package.json` still includes `@google/genai` (unused after switching to Groq via `fetch`).

### Future Improvements

- Add object storage (e.g., S3-compatible) and malware scanning for uploaded study materials.
- Replace or augment MySQL `FULLTEXT` retrieval with vector embeddings for semantic search.
- Add OCR support for scanned/image-only PDFs.
- Move rate limiting to Redis for multi-instance deployments.
- Add end-to-end tests (e.g., Playwright) and MySQL integration tests covering auth, uploads, timed attempts, and concurrent submits.
- Add course-ownership checks on flashcard update/delete endpoints, verify `questionId` belongs to `attempt.question_order` on autosave, and run `detectPromptInjection` on `topicHint`.
- Build UI screens for password reset (with real email delivery), the course question bank, and drag-and-drop material reordering.
- Remove the unused `@google/genai` dependency from `server/package.json`.
- Add live demo deployment, screenshots, and a license file (`TODO`).
#   L e a r n F o r g e  
 