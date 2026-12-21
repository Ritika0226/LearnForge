import { pool, execute, closePool } from './pool.js';
import { hashPassword, newId } from '../utils/crypto.js';
import { chunkText } from '../ai/chunker.js';
import { logger } from '../config/logger.js';
import { RowDataPacket } from 'mysql2/promise';

const DEMO_IDS = {
  admin: '00000000-0000-4000-8000-000000000001',
  instructor: '00000000-0000-4000-8000-000000000002',
  studentAlice: '00000000-0000-4000-8000-000000000003',
  studentBob: '00000000-0000-4000-8000-000000000004',
  course1: '10000000-0000-4000-8000-000000000001',
  course2: '10000000-0000-4000-8000-000000000002',
  mat1: '20000000-0000-4000-8000-000000000001',
  mat2: '20000000-0000-4000-8000-000000000002',
  mat3: '20000000-0000-4000-8000-000000000003',
  quiz1: '30000000-0000-4000-8000-000000000001',
  quiz2: '30000000-0000-4000-8000-000000000002',
  quiz3: '30000000-0000-4000-8000-000000000003',
};

const MAT1_TEXT = `Relational Database Design and Normalization.
A relational database organizes data into structured tables consisting of rows and columns. Primary keys uniquely identify each record in a table, while foreign keys establish referential integrity between related tables.
First Normal Form (1NF) requires that all column values be atomic and free of repeating groups. Second Normal Form (2NF) removes partial dependencies on composite primary keys. Third Normal Form (3NF) removes transitive dependencies so non-key attributes depend solely on the primary key.
Transactions follow ACID properties: Atomicity guarantees all-or-nothing execution, Consistency preserves database invariants, Isolation prevents concurrent anomalies, and Durability ensures committed changes persist even after a crash.
Indexing with B-Trees dramatically accelerates range queries and exact lookups, while FULLTEXT indexes optimize natural language text search across large columns.`;

const MAT2_TEXT = `SQL Query Optimization and Concurrency Control.
InnoDB uses row-level locking and Multi-Version Concurrency Control (MVCC) to support high concurrency without blocking readers.
SELECT ... FOR UPDATE acquires an exclusive lock on selected rows inside a transaction to prevent double-submit race conditions and lost updates.
Parameterized queries using placeholders prevent SQL injection attacks by strictly separating executable SQL structure from user-supplied data values.
Window functions in MySQL 8 such as ROW_NUMBER(), RANK(), and PERCENT_RANK() enable advanced analytics like median calculations and relative ranking without collapsing rows into groups.`;

const MAT3_TEXT = `Foundations of Modern Machine Learning.
Supervised learning trains models on labeled input-output pairs for classification and regression tasks. Unsupervised learning discovers hidden patterns such as clusters or low-dimensional embeddings in unlabeled data.
Overfitting occurs when a model memorizes training noise and performs poorly on unseen test data. Regularization techniques like L2 weight decay, dropout, and early stopping help improve generalization.
Evaluation metrics depend on the task: accuracy measures overall correctness, precision measures positive predictive reliability, recall captures sensitivity to true positives, and the F1 score computes their harmonic mean.`;

export async function runSeed() {
  const [existing] = await pool.query<RowDataPacket[]>(
    'SELECT id FROM users WHERE email = ? LIMIT 1',
    ['admin@lms.demo']
  );
  if (existing.length > 0) {
    logger.info('Seed data already present, skipping duplicate seed.');
    return;
  }

  logger.info('Seeding demo users, courses, materials, quizzes, and attempt history...');

  const adminPass = await hashPassword('AdminPass123!');
  const instPass = await hashPassword('Instructor123!');
  const studPass = await hashPassword('Student123!');

  await execute(
    `INSERT INTO users (id, name, email, password_hash, role, is_active) VALUES
     (?, 'Priya Nair', 'admin@lms.demo', ?, 'ADMIN', TRUE),
     (?, 'Prof. Aarav Mehta', 'instructor@lms.demo', ?, 'INSTRUCTOR', TRUE),
     (?, 'Ritika Chaurasiya', 'ritika@lms.demo', ?, 'STUDENT', TRUE),
     (?, 'Rohan Verma', 'rohan@lms.demo', ?, 'STUDENT', TRUE)`,
    [
      DEMO_IDS.admin, adminPass,
      DEMO_IDS.instructor, instPass,
      DEMO_IDS.studentAlice, studPass,
      DEMO_IDS.studentBob, studPass,
    ]
  );

  await execute(
    `INSERT INTO courses (id, title, description, category, level, cover_color, learning_objectives, status, instructor_id) VALUES
     (?, 'Database Engineering & MySQL 8', 'Master relational modeling, normalization, InnoDB transactions, row-level locking, window functions, and secure parameterized queries.', 'Databases', 'INTERMEDIATE', '#2563eb', ?, 'PUBLISHED', ?),
     (?, 'Applied Machine Learning Basics', 'Build intuition for supervised and unsupervised learning, evaluation metrics, bias-variance trade-offs, and overfitting mitigation.', 'AI & Data', 'BEGINNER', '#0d9488', ?, 'PUBLISHED', ?)`,
    [
      DEMO_IDS.course1,
      JSON.stringify([
        'Normalize relational schemas up to 3NF',
        'Apply ACID transactions and InnoDB row-level locks',
        'Write secure parameterized SQL and MySQL 8 window functions',
      ]),
      DEMO_IDS.instructor,
      DEMO_IDS.course2,
      JSON.stringify([
        'Distinguish supervised and unsupervised learning tasks',
        'Diagnose overfitting and apply regularization',
        'Select precision, recall, and F1 metrics appropriately',
      ]),
      DEMO_IDS.instructor,
    ]
  );

  const materialsToInsert = [
    { id: DEMO_IDS.mat1, courseId: DEMO_IDS.course1, title: 'Relational Design & Normalization', file: 'normalization.pdf', text: MAT1_TEXT, order: 0 },
    { id: DEMO_IDS.mat2, courseId: DEMO_IDS.course1, title: 'Query Optimization & Concurrency', file: 'concurrency.pdf', text: MAT2_TEXT, order: 1 },
    { id: DEMO_IDS.mat3, courseId: DEMO_IDS.course2, title: 'ML Foundations & Metrics', file: 'ml-foundations.pdf', text: MAT3_TEXT, order: 0 },
  ];

  for (const m of materialsToInsert) {
    const chunks = chunkText(m.id, m.courseId, m.text);
    await execute(
      `INSERT INTO materials (id, course_id, title, original_name, stored_name, mime_type, size, extracted_text, chunks, injection_flagged, sort_order)
       VALUES (?, ?, ?, ?, ?, 'application/pdf', ?, ?, ?, FALSE, ?)`,
      [m.id, m.courseId, m.title, m.file, `${m.id}.pdf`, m.text.length, m.text, JSON.stringify(chunks), m.order]
    );
    for (const c of chunks) {
      await execute(
        `INSERT INTO material_chunks (id, material_id, course_id, chunk_index, content, token_estimate)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [c.id, m.id, m.courseId, c.chunkIndex, c.content, c.tokenEstimate]
      );
    }
  }

  // Enroll both students in course1, Alice in course2
  await execute(
    `INSERT INTO enrollments (id, user_id, course_id) VALUES (?, ?, ?), (?, ?, ?), (?, ?, ?)`,
    [
      newId(), DEMO_IDS.studentAlice, DEMO_IDS.course1,
      newId(), DEMO_IDS.studentBob, DEMO_IDS.course1,
      newId(), DEMO_IDS.studentAlice, DEMO_IDS.course2,
    ]
  );

  // Material progress
  await execute(
    `INSERT INTO material_progress (id, user_id, material_id, completed, completed_at) VALUES
     (?, ?, ?, TRUE, UTC_TIMESTAMP(3)),
     (?, ?, ?, TRUE, UTC_TIMESTAMP(3)),
     (?, ?, ?, TRUE, UTC_TIMESTAMP(3))`,
    [
      newId(), DEMO_IDS.studentAlice, DEMO_IDS.mat1,
      newId(), DEMO_IDS.studentAlice, DEMO_IDS.mat2,
      newId(), DEMO_IDS.studentBob, DEMO_IDS.mat1,
    ]
  );

  // Quizzes
  await execute(
    `INSERT INTO quizzes (id, course_id, title, instructions, duration_minutes, status, mode, shuffle_questions, shuffle_options, passing_score, max_attempts, show_results) VALUES
     (?, ?, 'Normalization & Transactions Exam', 'Timed exam covering 1NF–3NF, ACID properties, and InnoDB locking.', 20, 'PUBLISHED', 'EXAM', TRUE, TRUE, 60.00, 3, 'IMMEDIATE'),
     (?, ?, 'SQL Concurrency Practice Deck', 'Untimed practice quiz with immediate per-question explanations.', 30, 'PUBLISHED', 'PRACTICE', TRUE, TRUE, 50.00, NULL, 'IMMEDIATE'),
     (?, ?, 'ML Fundamentals Check', 'Assess your understanding of supervised learning, overfitting, and metrics.', 15, 'PUBLISHED', 'EXAM', TRUE, TRUE, 60.00, 3, 'IMMEDIATE')`,
    [DEMO_IDS.quiz1, DEMO_IDS.course1, DEMO_IDS.quiz2, DEMO_IDS.course1, DEMO_IDS.quiz3, DEMO_IDS.course2]
  );

  // Approved Questions for Quiz 1 (Exam)
  const qIds1 = [newId(), newId(), newId(), newId(), newId()];
  const q1Data = [
    {
      id: qIds1[0], type: 'MCQ', text: 'Which normal form specifically eliminates transitive dependencies between non-key attributes?',
      options: ['Third Normal Form (3NF)', 'First Normal Form (1NF)', 'Zero Normal Form', 'Log Normal Form'],
      correct: [0], exp: '3NF removes transitive dependencies so non-key attributes depend solely on the primary key.',
      diff: 'MEDIUM', quote: 'Third Normal Form (3NF) removes transitive dependencies so non-key attributes depend solely on the primary key.',
      chunk: `${DEMO_IDS.mat1.slice(0, 8)}-c0`,
    },
    {
      id: qIds1[1], type: 'TRUE_FALSE', text: 'SELECT ... FOR UPDATE acquires an exclusive row lock inside an InnoDB transaction to prevent race conditions.',
      options: ['True', 'False'],
      correct: [0], exp: 'InnoDB uses SELECT ... FOR UPDATE to lock selected rows until the transaction commits or rolls back.',
      diff: 'EASY', quote: 'SELECT ... FOR UPDATE acquires an exclusive lock on selected rows inside a transaction to prevent double-submit race conditions and lost updates.',
      chunk: `${DEMO_IDS.mat2.slice(0, 8)}-c0`,
    },
    {
      id: qIds1[2], type: 'MULTI_SELECT', text: 'Which two properties are part of the ACID transaction guarantee?',
      options: ['Atomicity', 'Durability', 'Volatility', 'Redundancy'],
      correct: [0, 1], exp: 'ACID stands for Atomicity, Consistency, Isolation, and Durability.',
      diff: 'EASY', quote: 'Transactions follow ACID properties: Atomicity guarantees all-or-nothing execution, Consistency preserves database invariants, Isolation prevents concurrent anomalies, and Durability ensures committed changes persist even after a crash.',
      chunk: `${DEMO_IDS.mat1.slice(0, 8)}-c0`,
    },
    {
      id: qIds1[3], type: 'MCQ', text: 'Why are parameterized queries essential for database security?',
      options: ['They separate SQL structure from user-supplied data', 'They disable foreign key constraints', 'They encrypt backups automatically', 'They compress JSON columns'],
      correct: [0], exp: 'Placeholders prevent SQL injection by separating executable code from data.',
      diff: 'MEDIUM', quote: 'Parameterized queries using placeholders prevent SQL injection attacks by strictly separating executable SQL structure from user-supplied data values.',
      chunk: `${DEMO_IDS.mat2.slice(0, 8)}-c0`,
    },
    {
      id: qIds1[4], type: 'MCQ', text: 'Which MySQL 8 feature computes relative ranking without collapsing rows?',
      options: ['Window functions (e.g., PERCENT_RANK)', 'DROP INDEX', 'TRUNCATE TABLE', 'ALTER USER'],
      correct: [0], exp: 'Window functions calculate rankings and medians across rows while keeping row identity.',
      diff: 'HARD', quote: 'Window functions in MySQL 8 such as ROW_NUMBER(), RANK(), and PERCENT_RANK() enable advanced analytics like median calculations and relative ranking without collapsing rows into groups.',
      chunk: `${DEMO_IDS.mat2.slice(0, 8)}-c0`,
    },
  ];

  for (let i = 0; i < q1Data.length; i++) {
    const q = q1Data[i];
    await execute(
      `INSERT INTO questions (id, quiz_id, course_id, type, text, options, correct_indexes, explanation, difficulty, topic_tag, bloom_level, source_chunk_id, source_quote, status, ai_generated, verifier_verdict, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Databases', 'Understand', ?, ?, 'APPROVED', TRUE, 'PASS: Verified in seed material', ?)`,
      [q.id, DEMO_IDS.quiz1, DEMO_IDS.course1, q.type, q.text, JSON.stringify(q.options), JSON.stringify(q.correct), q.exp, q.diff, q.chunk, q.quote, i]
    );
  }

  // Practice Quiz 2 questions
  await execute(
    `INSERT INTO questions (id, quiz_id, course_id, type, text, options, correct_indexes, explanation, difficulty, topic_tag, bloom_level, status, ai_generated, sort_order) VALUES
     (?, ?, ?, 'MCQ', 'What does MVCC stand for in InnoDB?', ?, ?, 'Multi-Version Concurrency Control lets readers see a consistent snapshot without blocking writers.', 'EASY', 'Concurrency', 'Remember', 'APPROVED', FALSE, 0),
     (?, ?, ?, 'TRUE_FALSE', 'FULLTEXT indexes accelerate natural language search across large text columns.', ?, ?, 'FULLTEXT indexes are built for MATCH ... AGAINST natural language queries.', 'EASY', 'Indexing', 'Understand', 'APPROVED', FALSE, 1)`,
    [
      newId(), DEMO_IDS.quiz2, DEMO_IDS.course1,
      JSON.stringify(['Multi-Version Concurrency Control', 'Multiple View Cache Controller', 'Modular Virtual Column Check', 'Managed Version Commit Chain']),
      JSON.stringify([0]),
      newId(), DEMO_IDS.quiz2, DEMO_IDS.course1,
      JSON.stringify(['True', 'False']),
      JSON.stringify([0]),
    ]
  );

  // Quiz 3 (ML) questions
  await execute(
    `INSERT INTO questions (id, quiz_id, course_id, type, text, options, correct_indexes, explanation, difficulty, topic_tag, bloom_level, status, ai_generated, sort_order) VALUES
     (?, ?, ?, 'MCQ', 'Which phenomenon happens when a model memorizes training noise and generalizes poorly?', ?, ?, 'Overfitting reduces performance on unseen test data.', 'EASY', 'Overfitting', 'Understand', 'APPROVED', FALSE, 0),
     (?, ?, ?, 'MCQ', 'Which metric computes the harmonic mean of precision and recall?', ?, ?, 'F1 score balances precision and recall via the harmonic mean.', 'MEDIUM', 'Metrics', 'Remember', 'APPROVED', FALSE, 1)`,
    [
      newId(), DEMO_IDS.quiz3, DEMO_IDS.course2,
      JSON.stringify(['Overfitting', 'Regularization', 'Normalization', 'Clustering']),
      JSON.stringify([0]),
      newId(), DEMO_IDS.quiz3, DEMO_IDS.course2,
      JSON.stringify(['F1 Score', 'Accuracy', 'Entropy', 'Batch Size']),
      JSON.stringify([0]),
    ]
  );

  // Seed historical completed attempts so analytics & progress charts show real data immediately
  const optOrderStd = qIds1.reduce<Record<string, number[]>>((acc, id, idx) => {
    acc[id] = idx === 1 ? [0, 1] : [0, 1, 2, 3];
    return acc;
  }, {});

  const attemptsSeed = [
    { id: newId(), userId: DEMO_IDS.studentAlice, daysAgo: 5, score: 5, total: 5, pct: 100, passed: true, correctFlags: [true, true, true, true, true], tabs: 0 },
    { id: newId(), userId: DEMO_IDS.studentAlice, daysAgo: 2, score: 4, total: 5, pct: 80, passed: true, correctFlags: [true, true, true, true, false], tabs: 1 },
    { id: newId(), userId: DEMO_IDS.studentBob, daysAgo: 3, score: 3, total: 5, pct: 60, passed: true, correctFlags: [true, true, false, true, false], tabs: 2 },
    { id: newId(), userId: DEMO_IDS.studentBob, daysAgo: 1, score: 2, total: 5, pct: 40, passed: false, correctFlags: [false, true, false, true, false], tabs: 3 },
  ];

  for (const a of attemptsSeed) {
    await execute(
      `INSERT INTO attempts (id, user_id, quiz_id, started_at, expires_at, submitted_at, score, total, percentage, passed, status, seed, question_order, option_orders, tab_switch_count)
       VALUES (?, ?, ?, DATE_SUB(UTC_TIMESTAMP(3), INTERVAL ? DAY), DATE_SUB(UTC_TIMESTAMP(3), INTERVAL ? DAY), DATE_SUB(UTC_TIMESTAMP(3), INTERVAL ? DAY), ?, ?, ?, ?, 'SUBMITTED', 12345, ?, ?, ?)`,
      [
        a.id, a.userId, DEMO_IDS.quiz1,
        a.daysAgo, a.daysAgo, a.daysAgo,
        a.score, a.total, a.pct, a.passed,
        JSON.stringify(qIds1),
        JSON.stringify(optOrderStd),
        a.tabs,
      ]
    );
    for (let i = 0; i < qIds1.length; i++) {
      const ok = a.correctFlags[i];
      await execute(
        `INSERT INTO answers (id, attempt_id, question_id, selected_indexes, flagged, is_correct, points_awarded)
         VALUES (?, ?, ?, ?, FALSE, ?, ?)`,
        [newId(), a.id, qIds1[i], JSON.stringify(ok ? (i === 2 ? [0, 1] : [0]) : [1]), ok, ok ? 1 : 0]
      );
    }
  }

  // Approved flashcards
  await execute(
    `INSERT INTO flashcards (id, course_id, material_id, front, back, source_chunk_id, status, ai_generated) VALUES
     (?, ?, ?, 'What does 3NF eliminate?', 'Transitive dependencies so non-key attributes depend solely on the primary key.', ?, 'APPROVED', TRUE),
     (?, ?, ?, 'What are the four ACID properties?', 'Atomicity, Consistency, Isolation, and Durability.', ?, 'APPROVED', TRUE),
     (?, ?, ?, 'How does SELECT ... FOR UPDATE prevent race conditions?', 'It acquires an exclusive row lock inside an InnoDB transaction until commit/rollback.', ?, 'APPROVED', TRUE)`,
    [
      newId(), DEMO_IDS.course1, DEMO_IDS.mat1, `${DEMO_IDS.mat1.slice(0, 8)}-c0`,
      newId(), DEMO_IDS.course1, DEMO_IDS.mat1, `${DEMO_IDS.mat1.slice(0, 8)}-c0`,
      newId(), DEMO_IDS.course1, DEMO_IDS.mat2, `${DEMO_IDS.mat2.slice(0, 8)}-c0`,
    ]
  );

  // Announcement
  await execute(
    `INSERT INTO announcements (id, course_id, author_id, title, body) VALUES
     (?, ?, ?, 'Welcome to Database Engineering & MySQL 8!', 'Please review both uploaded PDF guides before taking the Normalization & Transactions Exam. Use the AI Study Assistant if you have questions grounded in the course materials.')`,
    [newId(), DEMO_IDS.course1, DEMO_IDS.instructor]
  );

  // Audit log entry
  await execute(
    `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id, metadata)
     VALUES (?, ?, 'SEED_INITIALIZED', 'system', 'seed-v1', ?)`,
    [newId(), DEMO_IDS.admin, JSON.stringify({ courses: 2, users: 4 })]
  );

  logger.info('Seed completed successfully.');
}

import { fileURLToPath } from 'node:url';
import path from 'node:path';

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  runSeed()
    .then(async () => {
      await closePool();
      process.exit(0);
    })
    .catch(async (err) => {
      logger.error({ err }, 'Seed failed');
      await closePool();
      process.exit(1);
    });
}
