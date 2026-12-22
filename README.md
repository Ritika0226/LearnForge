# LearnForge – AI-Powered Learning Management & Assessment Platform

<p align="center">
  <strong>AI-Powered Learning • Verified Questions • Smarter Assessments</strong>
</p>

<p align="center">
  A full-stack Learning Management System that combines AI-assisted question generation, source-grounded assessments, interactive learning, and performance analytics.
</p>

---

## Overview

LearnForge is a full-stack Learning Management System (LMS) and assessment platform built using **React, TypeScript, Express.js, and MySQL 8.0**.

It enables instructors to create and manage courses, upload educational materials, generate AI-powered assessment questions, review questions against their original source content, and publish timed or practice-based quizzes.

Students can discover courses, enroll, access study materials, attempt assessments, track learning progress, and use AI-powered study assistance.

The platform integrates AI-assisted learning, document processing, source-grounded question generation, automated assessment workflows, student analytics, and role-based access control into one application.

## Demo & Project Links

- **Demo Video:** [Watch LearnForge Demo](https://github.com/user-attachments/assets/87030eb6-9395-43db-b56a-aad74f69191f)

## Application Screenshots

### 1. Landing Page & Authentication

<img width="1877" alt="LearnForge Landing Page" src="https://github.com/user-attachments/assets/b4a18d85-549e-4a3a-9acc-65e4908bb0c1" />

### 2. Instructor & Course Management

<img width="1900" alt="Instructor Dashboard" src="https://github.com/user-attachments/assets/977ee10a-1fa6-404e-94d2-82eb670e3c60" />

<img width="1881" alt="Course Management" src="https://github.com/user-attachments/assets/37b055c6-b744-48b7-b04e-5384321ee30d" />

### 3. AI Question Generation & Review

<img width="1885" alt="AI Question Generation" src="https://github.com/user-attachments/assets/b1677596-4661-4cfb-b3e9-193fb3464fd5" />

<img width="1890" alt="Question Review" src="https://github.com/user-attachments/assets/80fa9915-7e90-4ac0-9ee2-8704be43df6a" />

### 4. Student Learning Experience

<img width="1896" alt="Student Dashboard" src="https://github.com/user-attachments/assets/00f4ebf8-07f1-4381-af36-c536f59eb8cd" />

<img width="1905" alt="Student Assessment" src="https://github.com/user-attachments/assets/42360b9c-3d88-4434-bd00-01b611b1528b" />

---

## Key Features

### Instructor Dashboard

- **Course Management:** Create, edit, delete, and publish or unpublish courses.
- **Study Material Upload:** Upload PDF and DOCX files with file-type, MIME-type, and magic-byte validation.
- **Document Management:** Download, rename, reorder, and delete uploaded materials.
- **AI Quiz Generation:** Generate 5–20 draft questions using uploaded educational materials.
- **Configurable Generation:** Select difficulty, question type, and optional topic hints.
- **Source-Verified Questions:** Display original document quotes alongside generated questions.
- **Question Review:** Edit, approve, reject, regenerate, or delete individual questions.
- **Bulk Approval:** Approve or reject multiple questions using database transactions.
- **Manual Question Creation:** Create MCQ, True/False, and Multi-Select questions.
- **Quiz Publishing:** Configure exam duration, passing score, attempts, and question/option shuffling.
- **Course Analytics:** Monitor average scores, median scores, pass rates, completion rates, and student rankings.
- **Performance Charts:** Visualize score distributions, daily attempts, and frequently missed questions.
- **Student Roster:** View enrolled students and export enrollment data as CSV.
- **Announcements:** Publish course-related announcements.
- **AI Flashcards:** Generate draft flashcards and approve them before publishing.
- **AI Course Assistant:** Generate course descriptions, learning objectives, and study notes.

### Student Dashboard

- **Course Discovery:** Browse published courses with search, category, and difficulty filters.
- **Course Enrollment:** Enroll in or unenroll from available courses.
- **Study Materials:** Access and download authorized course documents.
- **Learning Progress:** Mark materials complete and track completion percentage.
- **Timed Examinations:** Attempt server-controlled exams with countdown timers and automatic submission.
- **Practice Quizzes:** Practice without attempt restrictions and receive immediate feedback.
- **Question Navigation:** Track answered, flagged, and current questions.
- **Automatic Answer Saving:** Save selected answers during active examinations.
- **Results & History:** View previous attempts, scores, and performance summaries.
- **Mistake Review:** Revisit incorrectly answered questions.
- **Bookmarks:** Save important questions for future revision.
- **AI Study Chat:** Ask course-related questions using uploaded study materials.
- **Flashcard Learning:** Study approved flashcards and track learning status.
- **Completion Certificates:** Download A4 landscape PDF certificates after meeting course completion requirements.

### Admin Dashboard

- **User Management:** Search users and manage their accounts.
- **Role Management:** Assign ADMIN, INSTRUCTOR, and STUDENT roles.
- **Account Control:** Activate or deactivate user accounts.
- **Course Oversight:** Monitor courses, instructors, materials, and enrollments.
- **Audit Logs:** Review recorded system activities.

---

## AI Integration & RAG-Based Learning

LearnForge integrates AI into its assessment generation and student learning workflows.

The platform uses a combination of document chunking, keyword-based retrieval, AI generation, source verification, and quality-control mechanisms.

### AI Providers

| Provider | Purpose |
|---|---|
| GroqAIProvider | Generates questions and learning content through Groq Chat Completions API. |
| MockAIProvider | Provides deterministic AI responses for local testing and demonstrations. |

Both providers implement a common `AIProvider` interface, allowing the application to switch AI providers without changing the overall generation pipeline.

### AI Question Generation Workflow

```mermaid
flowchart TD
    A["Upload PDF / DOCX"] --> B["File Validation"]
    B --> C["Extract Document Text"]
    C --> D["Prompt Injection Scan"]
    D --> E["Text Chunking"]
    E --> F["AI Question Generation"]
    F --> G["Zod Schema Validation"]
    G --> H["Source Quote Verification"]
    H --> I["Quality Filtering"]
    I --> J["Duplicate Detection"]
    J --> K["AI Verification"]
    K --> L["Save as Pending"]
    L --> M["Instructor Review"]
    M --> N["Approve Questions"]
    N --> O["Publish Quiz"]
```

### RAG-Based AI Study Chat

LearnForge implements lightweight, keyword-based Retrieval-Augmented Generation for its AI Study Chat.

**How it works:**

1. **Document Chunking:** Uploaded PDF and DOCX content is divided into overlapping text chunks.
2. **Database Indexing:** Chunks are stored in MySQL's `material_chunks` table with a FULLTEXT index.
3. **Keyword Retrieval:** Student queries are matched against document content using MySQL `MATCH(content) AGAINST (? IN NATURAL LANGUAGE MODE)`.
4. **Context Retrieval:** The top five relevant chunks are retrieved. If no match is found, the system uses a fallback selection of course chunks.
5. **Context-Augmented Generation:** Retrieved passages are passed to the Groq LLM or Mock AI provider inside document-content delimiters.
6. **Source Referencing:** The model is instructed to return supporting chunk IDs with its response.
7. **Context-Aware Responses:** Questions not supported by the available course material receive an appropriate fallback response.

### Implemented AI Guardrails

| Guardrail | Purpose |
|---|---|
| Document Isolation | Treats uploaded document content as untrusted input. |
| Prompt Injection Detection | Detects suspicious instruction patterns in extracted text. |
| Input Neutralization | Replaces detected suspicious lines with neutralized placeholders. |
| Chunk-Based Processing | Splits documents into manageable overlapping chunks. |
| Zod Validation | Validates generated questions, options, and answer indexes. |
| Source Quote Verification | Checks generated source quotes against document chunks. |
| Quality Filtering | Rejects invalid or inappropriate generated outputs. |
| Duplicate Detection | Removes near-duplicate questions using Jaccard similarity. |
| AI Verification | Performs additional answerability and uniqueness checks. |
| Human Approval | Keeps generated questions pending until instructor approval. |

**Important:** AI-generated questions are not automatically published. Instructors must review and approve them before they become available in assessments. Retrieval and verification reduce unsupported outputs but do not guarantee complete factual accuracy.

---

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React 18, TypeScript 5.7, Vite 6 |
| Styling | Tailwind CSS 3 |
| Routing | React Router 7 |
| Data Management | TanStack Query 5 |
| Charts | Recharts 2 |
| Backend | Node.js, Express.js 4, TypeScript |
| Database | MySQL 8.0 |
| Database Driver | mysql2 |
| Authentication | JWT, bcryptjs, HTTP-only Cookies |
| Validation | Zod |
| AI Integration | Groq API, MockAIProvider |
| Document Processing | pdf-parse, mammoth |
| PDF Generation | PDFKit |
| Logging | Pino, pino-http |
| Security | Helmet, CORS, express-rate-limit |
| Testing | Vitest, React Testing Library, jsdom |
| Icons | Lucide React |

---

## System Architecture

LearnForge follows a client-server architecture with separate React frontend and Express backend applications.

```mermaid
flowchart LR
    subgraph Frontend["Frontend - React + TypeScript"]
        A["Landing Page"]
        B["Authentication"]
        C["Instructor Portal"]
        D["Student Portal"]
        E["Admin Portal"]
    end

    subgraph Backend["Backend - Express + TypeScript"]
        F["Authentication Middleware"]
        G["REST API Routes"]
        H["AI Generation Pipeline"]
        I["Validation & Security"]
    end

    subgraph Services["Storage & External Services"]
        J[("MySQL 8.0")]
        K["Local File Storage"]
        L["Groq API / Mock AI"]
    end

    A --> F
    B --> F
    C --> G
    D --> G
    E --> G

    F --> I
    I --> G
    G --> J
    G --> K
    G --> H
    H --> L
```

### Architecture Highlights

- Separate frontend and backend applications.
- RESTful API communication.
- JWT-based authentication using HTTP-only cookies.
- Role-based access control.
- Parameterized SQL queries.
- Server-side validation and centralized error handling.
- Document storage outside publicly accessible static directories.
- AI processing through a provider abstraction.
- Database transactions for sensitive operations.

---

## Project Structure

```text
LMS_System/
│
├── package.json
├── .env.example
│
├── docs/
│   ├── ARCHITECTURE.md
│   └── GUARDRAILS.md
│
├── server/
│   ├── package.json
│   └── src/
│       ├── app.ts
│       ├── server.ts
│       │
│       ├── config/
│       │   ├── env.ts
│       │   └── logger.ts
│       │
│       ├── db/
│       │   ├── pool.ts
│       │   ├── migrate.ts
│       │   ├── seed.ts
│       │   └── migrations/
│       │       └── 001_initial_schema.sql
│       │
│       ├── ai/
│       │   ├── provider.ts
│       │   ├── groq.ts
│       │   ├── mock.ts
│       │   ├── chunker.ts
│       │   ├── guardrails.ts
│       │   ├── prompts.ts
│       │   └── pipeline.ts
│       │
│       ├── middleware/
│       │   ├── auth.ts
│       │   ├── roles.ts
│       │   ├── validate.ts
│       │   ├── originCheck.ts
│       │   ├── rateLimit.ts
│       │   └── error.ts
│       │
│       ├── routes/
│       ├── utils/
│       └── __tests__/
│
└── client/
    ├── package.json
    ├── index.html
    │
    ├── public/
    │   └── images/
    │       └── courses/
    │
    └── src/
        ├── App.tsx
        ├── index.css
        ├── lib/
        ├── hooks/
        ├── layouts/
        ├── routes/
        ├── components/
        └── pages/
```

---

## Installation & Setup

### Prerequisites

- Node.js 20 or newer
- npm
- MySQL 8.0
- Git
- Groq API key (optional when using MockAIProvider)

### 1. Clone the Repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
cd LMS_System
```

### 2. Create MySQL Databases

Execute the following SQL commands in MySQL Workbench or your MySQL terminal:

```sql
CREATE DATABASE IF NOT EXISTS lms_platform
CHARACTER SET utf8mb4
COLLATE utf8mb4_unicode_ci;

CREATE DATABASE IF NOT EXISTS lms_platform_test
CHARACTER SET utf8mb4
COLLATE utf8mb4_unicode_ci;

CREATE USER IF NOT EXISTS 'lms_app'@'localhost'
IDENTIFIED BY 'YOUR_STRONG_PASSWORD';

GRANT ALL PRIVILEGES ON lms_platform.*
TO 'lms_app'@'localhost';

GRANT ALL PRIVILEGES ON lms_platform_test.*
TO 'lms_app'@'localhost';

FLUSH PRIVILEGES;
```

### 3. Configure Environment Variables

Create your `.env` file in the repository root.

**Windows PowerShell:**

```powershell
Copy-Item .env.example .env
```

**Linux / macOS:**

```bash
cp .env.example .env
```

Update the database credentials and JWT secret.

For local development, `MOCK_AI=true` allows the application to run without a Groq API key.

### 4. Install Dependencies

```bash
npm install
```

### 5. Run Database Migrations

```bash
npm run db:migrate
```

### 6. Seed Demo Data

```bash
npm run seed
```

### 7. Start the Application

```bash
npm run dev
```

The application will be available at:

| Service | URL |
|---|---|
| Frontend | http://localhost:5173 |
| Backend API | http://localhost:4000 |
| API Health Check | http://localhost:4000/api/health |

### 8. Verify the Project

```bash
npm run typecheck
npm test
npm run build
```

---

## Environment Variables

Configure the following variables in your `.env` file.

| Variable | Description | Default |
|---|---|---|
| NODE_ENV | Application environment | development |
| PORT | Backend server port | 4000 |
| CLIENT_ORIGIN | Allowed frontend origin | http://localhost:5173 |
| DB_HOST | MySQL hostname | 127.0.0.1 |
| DB_PORT | MySQL port | 3306 |
| DB_USER | Database username | root |
| DB_PASSWORD | Database password | Empty |
| DB_NAME | Main database name | lms_platform |
| TEST_DB_NAME | Test database name | lms_platform_test |
| JWT_SECRET | JWT signing secret | Development fallback |
| JWT_EXPIRES_IN | JWT expiration | 7d |
| BCRYPT_ROUNDS | Password hashing cost | 12 |
| MOCK_AI | Enable local mock AI | true in example |
| GROQ_API_KEY | Groq API key | Optional with Mock AI |
| GROQ_MODEL | Groq model identifier | openai/gpt-oss-120b |
| AI_VERIFIER_ENABLED | Enable secondary verification | true |
| UPLOAD_DIR | Uploaded document storage path | ./storage/uploads |
| MAX_UPLOAD_SIZE_MB | Maximum upload size | 10 |
| VITE_API_URL | Frontend API base URL | /api |

**Security:** Never commit actual database passwords, JWT secrets, or API keys to GitHub.

---

## Demo Accounts

The following accounts are created by running `npm run seed`.

| Role | Name | Email | Password |
|---|---|---|---|
| Admin | Priya Nair | admin@lms.demo | AdminPass123! |
| Instructor | Prof. Aarav Mehta | instructor@lms.demo | Instructor123! |
| Student | Ritika Chaurasiya | ritika@lms.demo | Student123! |
| Student | Rohan Verma | rohan@lms.demo | Student123! |

> These credentials are intended only for local seeded development environments. Do not reuse them in publicly accessible production deployments.

---

## Important Technical Decisions

| Technical Decision | Reason |
|---|---|
| React SPA + Express API | Separates frontend presentation from backend business logic. |
| MySQL 8.0 | Supports transactions, FULLTEXT search, window functions, and relational constraints. |
| Plain SQL Migrations | Provides direct control over database schema and queries. |
| HTTP-only JWT Cookies | Helps protect authentication tokens from direct JavaScript access. |
| Zod Validation | Ensures requests and AI-generated outputs follow expected schemas. |
| AI Provider Abstraction | Supports switching between Groq and mock providers. |
| Chunk-Based AI Processing | Keeps document context manageable during generation. |
| Human-in-the-Loop Review | Ensures instructors approve AI-generated educational content. |
| Server-Side Exam Timing | Prevents the client clock from being authoritative for exam deadlines. |
| Seeded Question Shuffling | Maintains consistent question ordering during an individual attempt. |
| Database Transactions | Protects sensitive operations such as question approval and exam submission. |
| UUID File Naming | Reduces filename collisions and helps prevent path traversal. |

---

## Testing

LearnForge uses Vitest and React Testing Library.

### Backend Tests

The backend test suite covers:

- Question scoring and PRNG logic.
- File validation.
- AI guardrails and mock pipeline behavior.

### Frontend Tests

The frontend test suite covers shared UI components.

Run the test suites separately:

```bash
npm run test:server
npm run test:client
```

### Documented Test Coverage

| Test Suite | Test Files | Tests |
|---|---:|---:|
| Backend | 3 | 17 |
| Frontend | 1 | 2 |
| **Total** | **4** | **19** |

---

## Security Features

- JWT authentication with HTTP-only cookies.
- Password hashing using bcryptjs.
- Role-based authorization.
- Request validation using Zod.
- CORS configuration and origin checks.
- Security headers through Helmet.
- Rate limiting on authentication, AI, chat, and general API routes.
- File extension, MIME-type, and magic-byte validation.
- Authorized document download endpoints.
- Parameterized SQL queries.
- Prompt-injection detection and neutralization.
- Sensitive data redaction in application logs.
- Server-side examination expiry validation.

---

## Known Limitations

- Scanned PDFs are not supported because OCR is not implemented.
- Legacy `.doc` files must be converted to `.docx` or `.pdf`.
- Uploaded documents currently use local disk storage rather than cloud object storage.
- AI Study Chat uses MySQL FULLTEXT retrieval instead of vector embeddings.
- Rate limiting is stored in application memory.
- Automated testing does not yet include complete browser-based end-to-end tests or live MySQL integration tests.
- Some backend endpoints do not yet have dedicated frontend screens.
- Certain flashcard ownership and quiz answer-membership checks require additional server-side validation.

## Future Improvements

- Integrate cloud object storage such as Amazon S3.
- Add malware scanning for uploaded documents.
- Implement OCR for scanned PDFs.
- Introduce vector embeddings for semantic retrieval.
- Move rate limiting to Redis.
- Add Playwright end-to-end testing.
- Add MySQL integration tests.
- Strengthen flashcard ownership and answer-membership validation.
- Add complete password reset and email delivery workflows.
- Build a question bank management interface.
- Add drag-and-drop material reordering.
- Deploy a publicly accessible live demo.

---

## User Experience & Interface

LearnForge focuses on providing a clean, interactive, and accessible learning experience.

- Geometric LearnForge branding.
- CSS-based 3D floating books on the landing page.
- Interactive source-linked quote demonstration.
- Dedicated instructor, student, and admin portals.
- Light and dark theme support.
- Responsive navigation with collapsible sidebar drawers.
- Course-specific photographic cover banners.
- Simple authentication screens with role selection.
- Quick demo-account autofill buttons.

---

## Project Highlights

What makes LearnForge different from a traditional LMS?

1. **Source-Grounded AI Assessments:** Generated questions include supporting source quotes from uploaded learning materials.
2. **AI Guardrails:** Prompt-injection scanning, schema validation, source verification, quality checks, and duplicate detection help improve generated content.
3. **Human-in-the-Loop Workflow:** Instructors review and approve AI-generated questions before publishing.
4. **Smart Examination System:** Server-authoritative timing, automatic answer saving, automatic submission, and question navigation.
5. **Personalized Learning:** Students can revisit mistakes, bookmark questions, use flashcards, and interact with course-grounded AI chat.
6. **Performance Analytics:** Instructors can evaluate learning outcomes through course-level statistics and visual reports.

---

<p align="center">
  <strong>LearnForge</strong>
  <br />
  Learn Smarter. Practice Better. Grow Further.
</p>
