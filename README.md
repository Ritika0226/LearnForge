# LearnForge – AI-Powered Learning Management & Assessment Platform

LearnForge is a full-stack Learning Management System (LMS) and assessment platform built using **React, TypeScript, Express.js, and MySQL 8.0**.
It enables instructors to upload PDF and DOCX study materials, generate AI-powered quiz questions, review and approve questions with verified source references, and publish timed or practice assessments for students.
The platform combines **AI-assisted learning, source-grounded question generation, secure document handling, automated assessments, student analytics, and role-based access control** in one integrated application.

<p align="center">
  <strong>AI-Powered Learning • Verified Questions • Smarter Assessments</strong>
</p>

---

## Demo & Project Links
- **Demo Video:** https://github.com/user-attachments/assets/87030eb6-9395-43db-b56a-aad74f69191f
- **Screenshots:**
<img width="1877" height="850" alt="Screenshot 2026-12-21 231831" src="https://github.com/user-attachments/assets/b4a18d85-549e-4a3a-9acc-65e4908bb0c1" />
<img width="1900" height="822" alt="Screenshot 2026-12-21 235954" src="https://github.com/user-attachments/assets/977ee10a-1fa6-404e-94d2-82eb670e3c60" />


<img width="1881" height="772" alt="Screenshot 2026-12-22 000055" src="https://github.com/user-attachments/assets/37b055c6-b744-48b7-b04e-5384321ee30d" />

<img width="1885" height="765" alt="Screenshot 2026-12-22 000653" src="https://github.com/user-attachments/assets/b1677596-4661-4cfb-b3e9-193fb3464fd5" />
<img width="1890" height="848" alt="Screenshot 2026-12-22 000738" src="https://github.com/user-attachments/assets/80fa9915-7e90-4ac0-9ee2-8704be43df6a" />
<img width="1896" height="757" alt="Screenshot 2026-12-22 000029" src="https://github.com/user-attachments/assets/00f4ebf8-07f1-4381-af36-c536f59eb8cd" />
<img width="1905" height="616" alt="Screenshot 2026-12-22 000721" src="https://github.com/user-attachments/assets/42360b9c-3d88-4434-bd00-01b611b1528b" />



---

## 1. Key Features

### Instructor Dashboard

- **Course Management:** Create, edit, delete, and publish/unpublish courses.
- **Study Material Upload:** Upload PDF and DOCX files with file-type, MIME-type, and magic-byte validation.
- **Document Management:** Download, rename, reorder, and delete uploaded materials.
- **AI Quiz Generation:** Generate 5–20 draft questions from uploaded course materials.
- **Configurable Generation:** Select difficulty levels, question types, and optional topic hints.
- **Source-Verified Questions:** Display original source quotes alongside generated questions.
- **Question Review:** Edit, approve, reject, regenerate, or delete individual questions.
- **Bulk Approval:** Approve or reject multiple questions using database transactions.
- **Manual Questions:** Create MCQ, True/False, and Multi-Select questions.
- **Quiz Publishing:** Configure exam duration, passing score, attempts, question shuffling, and option shuffling.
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
- **Automatic Answer Saving:** Save selected answers during an active examination.
- **Results & History:** View previous attempts, scores, and performance summaries.
- **Mistake Review:** Revisit incorrectly answered questions.
- **Bookmarks:** Save important questions for future revision.
- **AI Study Chat:** Ask questions using course-specific study materials.
- **Flashcard Learning:** Study approved flashcards and track known or needs-review status.
- **Completion Certificates:** Download A4 landscape PDF certificates after meeting course completion requirements.

### Admin Dashboard

- **User Management:** Search users and manage their accounts.
- **Role Management:** Assign ADMIN, INSTRUCTOR, and STUDENT roles.
- **Account Control:** Activate or deactivate user accounts.
- **Course Oversight:** Monitor all courses, instructors, materials, and enrollments.
- **Audit Logs:** Review the latest 200 recorded system activities.

---

## 2. AI Integration & Intelligent Guardrails

LearnForge uses an AI pipeline designed to generate questions grounded in uploaded educational materials rather than relying on unrestricted model responses.

### AI Providers

| Provider | Description |
|---|---|
| GroqAIProvider | Generates questions and learning content using the Groq Chat Completions API. |
| MockAIProvider | Provides deterministic local AI responses for testing and offline demonstrations. |

The AI provider is implemented through a common `AIProvider` interface, allowing different providers to use the same validation and processing pipeline.

### AI Quiz Generation Workflow

```mermaid
flowchart TD
    A["Upload PDF / DOCX"] --> B["Validate File"]
    B --> C["Extract Document Text"]
    C --> D["Prompt Injection Scan"]
    D --> E["Split Text into Chunks"]
    E --> F["AI Question Generation"]
    F --> G["Zod Schema Validation"]
    G --> H["Source Quote Verification"]
    H --> I["Quality Filtering"]
    I --> J["Duplicate Detection"]
    J --> K["AI Verification"]
    K --> L["Save as PENDING"]
    L --> M["Instructor Review"]
    M --> N["Approve Questions"]
    N --> O["Publish Quiz"]
```

### Implemented AI Guardrails

| Guardrail | Purpose |
|---|---|
| Document Isolation | Treats uploaded document content as untrusted input. |
| Prompt Injection Detection | Detects suspicious instruction patterns in extracted document text. |
| Input Neutralization | Replaces detected suspicious lines with neutralized placeholders. |
| Chunk-Based Processing | Splits documents into overlapping chunks for contextual processing. |
| Zod Validation | Validates generated question structures, options, and answer indexes. |
| Source Quote Verification | Checks generated source quotes against their referenced document chunks. |
| Quality Filtering | Rejects certain invalid or inappropriate generated outputs. |
| Duplicate Detection | Removes near-duplicate questions using Jaccard similarity. |
| AI Verification | Performs an additional answerability and uniqueness check. |
| Human Approval | Keeps generated questions pending until an instructor reviews them. |

**Important:** AI-generated questions are never automatically published. Instructor approval is required before they can be included in a published quiz.

---

## 3. Technology Stack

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

## 4. System Architecture

LearnForge follows a client-server architecture with a separate React frontend and Express backend.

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

## 5. Project Structure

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

## 6. Installation & Setup

### Prerequisites

Install the following before running the project:

- Node.js 20 or newer
- npm
- MySQL 8.0
- Git
- Groq API key (optional when using MockAIProvider)

### Step 1: Clone the Repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
cd LMS_System
```

### Step 2: Create MySQL Databases

Open MySQL Workbench or your MySQL terminal and execute:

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

### Step 3: Configure Environment Variables

Create a `.env` file in the repository root by copying the example:

**Windows PowerShell:**

```powershell
Copy-Item .env.example .env
```

**Linux / macOS:**

```bash
cp .env.example .env
```

Update the database credentials and JWT secret.

For local development, `MOCK_AI=true` allows you to run the platform without a Groq API key.

### Step 4: Install Dependencies

```bash
npm install
```

### Step 5: Run Database Migrations

```bash
npm run db:migrate
```

### Step 6: Seed Demo Data

```bash
npm run seed
```

### Step 7: Start the Application

```bash
npm run dev
```

The application will be available at:

| Service | URL |
|---|---|
| Frontend | http://localhost:5173 |
| Backend API | http://localhost:4000 |
| API Health Check | http://localhost:4000/api/health |

### Step 8: Verify the Project

Run the following commands:

```bash
npm run typecheck
npm test
npm run build
```

---

## 7. Environment Variables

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
| GROQ_API_KEY | Groq API key | Not required with Mock AI |
| GROQ_MODEL | Groq model identifier | openai/gpt-oss-120b |
| AI_VERIFIER_ENABLED | Enable secondary verification | true |
| UPLOAD_DIR | Uploaded document storage path | ./storage/uploads |
| MAX_UPLOAD_SIZE_MB | Maximum upload size | 10 |
| VITE_API_URL | Frontend API base URL | /api |

**Security:** Never commit real database passwords, JWT secrets, or API keys to GitHub.

---

## 8. Demo Accounts

The following accounts are created by running `npm run seed`.

| Role | Name | Email | Password |
|---|---|---|---|
| Admin | Priya Nair | admin@lms.demo | AdminPass123! |
| Instructor | Prof. Aarav Mehta | instructor@lms.demo | Instructor123! |
| Student | Ritika Chaurasiya | ritika@lms.demo | Student123! |
| Student | Rohan Verma | rohan@lms.demo | Student123! |

> These are local demo credentials for seeded development environments. Do not reuse them in a publicly accessible production deployment.

---

## 9. Important Technical Decisions

| Technical Decision | Reason |
|---|---|
| React SPA + Express API | Separates frontend presentation from backend business logic. |
| MySQL 8.0 | Supports transactions, FULLTEXT search, window functions, and relational constraints. |
| Plain SQL Migrations | Provides direct control over database schema and queries. |
| HTTP-only JWT Cookies | Helps protect authentication tokens from direct JavaScript access. |
| Zod Validation | Ensures incoming requests and AI-generated outputs follow expected schemas. |
| AI Provider Abstraction | Makes it possible to switch between Groq and mock providers. |
| Chunk-Based AI Processing | Keeps document context manageable during generation. |
| Human-in-the-Loop Review | Ensures instructors approve generated educational content. |
| Server-Side Exam Timing | Prevents the client clock from being the authority for exam deadlines. |
| Seeded Question Shuffling | Maintains consistent question order during an individual attempt. |
| Database Transactions | Protects sensitive operations such as question approval and exam submission. |
| UUID File Naming | Reduces filename collisions and helps prevent path traversal. |

---

## 10. Testing

LearnForge uses Vitest and React Testing Library.

### Backend Tests

The server test suite covers:

- Question scoring and PRNG logic.
- File validation.
- AI guardrails and mock pipeline behavior.

### Frontend Tests

The client test suite covers shared UI components.

Run the test suites separately:

```bash
npm run test:server
npm run test:client
```

Current documented test coverage:

| Test Suite | Test Files | Tests |
|---|---:|---:|
| Backend | 3 | 17 |
| Frontend | 1 | 2 |
| **Total** | **4** | **19** |

---

## 11. Security Features

- JWT authentication with HTTP-only cookies.
- Password hashing using bcryptjs.
- Role-based authorization.
- Request validation using Zod.
- CORS configuration and origin checks.
- Security headers through Helmet.
- Rate limiting on authentication, AI, chat, and general API routes.
- File extension, MIME type, and magic-byte validation.
- Authorized document download endpoints.
- Parameterized SQL queries.
- Prompt-injection detection and neutralization.
- Sensitive data redaction in application logs.
- Server-side examination expiry validation.

---

## 12. Known Limitations

The current implementation has the following limitations:

- Scanned PDFs are not supported because OCR is not implemented.
- Legacy `.doc` files must be converted to `.docx` or `.pdf`.
- Uploaded documents use local disk storage rather than cloud object storage.
- AI Study Chat uses MySQL FULLTEXT retrieval instead of vector embeddings.
- Rate limiting is stored in application memory.
- Automated testing does not yet include full end-to-end browser tests or live MySQL integration tests.
- Some backend endpoints do not yet have dedicated frontend screens.
- Certain flashcard ownership and quiz answer-membership checks require additional server-side validation.

### Future Improvements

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
- Add a publicly accessible live demo.

---

## 13. User Experience & Interface

LearnForge also focuses on a clean and interactive learning experience.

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

## 14. Project Highlights

What makes LearnForge different from a basic LMS?

1. **Source-Grounded AI Assessments:** Generated questions include verified source quotes from uploaded learning materials.
2. **AI Guardrails:** The generation pipeline includes prompt-injection scanning, schema validation, source verification, quality checks, and duplicate detection.
3. **Human Approval Workflow:** Instructors remain responsible for reviewing AI-generated educational content.
4. **Smart Examination System:** Server-authoritative timing, autosaving, automatic submission, and question navigation.
5. **Personalized Learning:** Students can revisit mistakes, bookmark questions, use flashcards, and interact with course-grounded AI chat.
6. **Performance Analytics:** Instructors can evaluate learning outcomes using course-level statistics and visual reports.

---


---

<p align="center">
  <strong>LearnForge</strong><br/>
  Learn Smarter. Practice Better. Grow Further.
</p>
