-- AI-Powered LMS & Assessment Platform — MySQL 8.0 Schema
-- Charset: utf8mb4 / InnoDB / All DATETIME(3) stored in UTC

SET NAMES utf8mb4;
SET time_zone = '+00:00';

CREATE TABLE IF NOT EXISTS users (
  id CHAR(36) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(255) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('ADMIN', 'INSTRUCTOR', 'STUDENT') NOT NULL DEFAULT 'STUDENT',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  failed_logins INT NOT NULL DEFAULT 0,
  locked_until DATETIME(3) NULL,
  reset_token_hash VARCHAR(255) NULL,
  reset_token_expires_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
  UNIQUE KEY uq_users_email (email),
  INDEX idx_users_role (role),
  INDEX idx_users_active (is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS courses (
  id CHAR(36) PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  description TEXT NOT NULL,
  category VARCHAR(80) NOT NULL,
  level ENUM('BEGINNER', 'INTERMEDIATE', 'ADVANCED') NOT NULL DEFAULT 'BEGINNER',
  cover_color VARCHAR(20) NOT NULL DEFAULT '#2563eb',
  learning_objectives JSON NULL,
  status ENUM('DRAFT', 'PUBLISHED') NOT NULL DEFAULT 'DRAFT',
  instructor_id CHAR(36) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
  updated_at DATETIME(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3)) ON UPDATE CURRENT_TIMESTAMP(3),
  INDEX idx_courses_instructor (instructor_id),
  INDEX idx_courses_status (status),
  INDEX idx_courses_category (category),
  INDEX idx_courses_level (level),
  CONSTRAINT fk_courses_instructor FOREIGN KEY (instructor_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS materials (
  id CHAR(36) PRIMARY KEY,
  course_id CHAR(36) NOT NULL,
  title VARCHAR(200) NOT NULL,
  original_name VARCHAR(255) NOT NULL,
  stored_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(120) NOT NULL,
  size INT NOT NULL,
  extracted_text LONGTEXT NOT NULL,
  chunks JSON NOT NULL,
  study_notes TEXT NULL,
  injection_flagged BOOLEAN NOT NULL DEFAULT FALSE,
  injection_notes JSON NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
  INDEX idx_materials_course (course_id),
  INDEX idx_materials_sort (course_id, sort_order),
  FULLTEXT KEY ft_materials_text (extracted_text),
  CONSTRAINT chk_materials_size CHECK (size >= 0),
  CONSTRAINT fk_materials_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS material_chunks (
  id VARCHAR(80) PRIMARY KEY,
  material_id CHAR(36) NOT NULL,
  course_id CHAR(36) NOT NULL,
  chunk_index INT NOT NULL,
  content TEXT NOT NULL,
  token_estimate INT NOT NULL DEFAULT 0,
  INDEX idx_chunks_material (material_id),
  INDEX idx_chunks_course (course_id),
  FULLTEXT KEY ft_chunks_content (content),
  CONSTRAINT fk_chunks_material FOREIGN KEY (material_id) REFERENCES materials(id) ON DELETE CASCADE,
  CONSTRAINT fk_chunks_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS material_progress (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  material_id CHAR(36) NOT NULL,
  completed BOOLEAN NOT NULL DEFAULT TRUE,
  completed_at DATETIME(3) NULL,
  UNIQUE KEY uq_material_progress (user_id, material_id),
  INDEX idx_mp_user (user_id),
  INDEX idx_mp_material (material_id),
  CONSTRAINT fk_mp_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_mp_material FOREIGN KEY (material_id) REFERENCES materials(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS quizzes (
  id CHAR(36) PRIMARY KEY,
  course_id CHAR(36) NOT NULL,
  title VARCHAR(200) NOT NULL,
  instructions TEXT NULL,
  duration_minutes INT NOT NULL DEFAULT 20,
  status ENUM('DRAFT', 'PUBLISHED') NOT NULL DEFAULT 'DRAFT',
  mode ENUM('EXAM', 'PRACTICE') NOT NULL DEFAULT 'EXAM',
  num_questions_to_serve INT NULL,
  shuffle_questions BOOLEAN NOT NULL DEFAULT TRUE,
  shuffle_options BOOLEAN NOT NULL DEFAULT TRUE,
  passing_score DECIMAL(5,2) NOT NULL DEFAULT 60.00,
  max_attempts INT NULL,
  partial_credit BOOLEAN NOT NULL DEFAULT FALSE,
  opens_at DATETIME(3) NULL,
  closes_at DATETIME(3) NULL,
  show_results ENUM('IMMEDIATE', 'AFTER_CLOSE', 'NEVER') NOT NULL DEFAULT 'IMMEDIATE',
  created_at DATETIME(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
  updated_at DATETIME(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3)) ON UPDATE CURRENT_TIMESTAMP(3),
  INDEX idx_quizzes_course (course_id),
  INDEX idx_quizzes_status (status),
  CONSTRAINT chk_quizzes_duration CHECK (duration_minutes >= 1 AND duration_minutes <= 360),
  CONSTRAINT chk_quizzes_passing CHECK (passing_score >= 0 AND passing_score <= 100),
  CONSTRAINT chk_quizzes_max_attempts CHECK (max_attempts IS NULL OR max_attempts >= 1),
  CONSTRAINT fk_quizzes_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS questions (
  id CHAR(36) PRIMARY KEY,
  quiz_id CHAR(36) NULL,
  course_id CHAR(36) NOT NULL,
  type ENUM('MCQ', 'TRUE_FALSE', 'MULTI_SELECT') NOT NULL,
  text TEXT NOT NULL,
  options JSON NOT NULL,
  correct_indexes JSON NOT NULL,
  explanation TEXT NOT NULL,
  difficulty ENUM('EASY', 'MEDIUM', 'HARD') NOT NULL DEFAULT 'MEDIUM',
  topic_tag VARCHAR(100) NULL,
  bloom_level VARCHAR(50) NULL,
  source_chunk_id VARCHAR(80) NULL,
  source_quote TEXT NULL,
  status ENUM('PENDING', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
  ai_generated BOOLEAN NOT NULL DEFAULT FALSE,
  verifier_verdict VARCHAR(500) NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
  INDEX idx_questions_quiz (quiz_id),
  INDEX idx_questions_course (course_id),
  INDEX idx_questions_status (status),
  INDEX idx_questions_quiz_status (quiz_id, status),
  CONSTRAINT fk_questions_quiz FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE,
  CONSTRAINT fk_questions_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS enrollments (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  course_id CHAR(36) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
  UNIQUE KEY uq_enrollments_user_course (user_id, course_id),
  INDEX idx_enrollments_user (user_id),
  INDEX idx_enrollments_course (course_id),
  CONSTRAINT fk_enrollments_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_enrollments_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS attempts (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  quiz_id CHAR(36) NOT NULL,
  started_at DATETIME(3) NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  submitted_at DATETIME(3) NULL,
  score DECIMAL(8,2) NULL,
  total DECIMAL(8,2) NULL,
  percentage DECIMAL(5,2) NULL,
  passed BOOLEAN NULL,
  status ENUM('IN_PROGRESS', 'SUBMITTED', 'EXPIRED') NOT NULL DEFAULT 'IN_PROGRESS',
  active_flag TINYINT AS (IF(status = 'IN_PROGRESS', 1, NULL)) STORED,
  seed INT NOT NULL,
  question_order JSON NOT NULL,
  option_orders JSON NOT NULL,
  tab_switch_count INT NOT NULL DEFAULT 0,
  UNIQUE KEY uq_attempts_active (user_id, quiz_id, active_flag),
  INDEX idx_attempts_user (user_id),
  INDEX idx_attempts_quiz (quiz_id),
  INDEX idx_attempts_status (status),
  INDEX idx_attempts_user_quiz (user_id, quiz_id),
  CONSTRAINT chk_attempts_tab CHECK (tab_switch_count >= 0),
  CONSTRAINT fk_attempts_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_attempts_quiz FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS answers (
  id CHAR(36) PRIMARY KEY,
  attempt_id CHAR(36) NOT NULL,
  question_id CHAR(36) NOT NULL,
  selected_indexes JSON NOT NULL,
  flagged BOOLEAN NOT NULL DEFAULT FALSE,
  is_correct BOOLEAN NULL,
  points_awarded DECIMAL(5,2) NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3)) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_answers_attempt_question (attempt_id, question_id),
  INDEX idx_answers_attempt (attempt_id),
  INDEX idx_answers_question (question_id),
  CONSTRAINT fk_answers_attempt FOREIGN KEY (attempt_id) REFERENCES attempts(id) ON DELETE CASCADE,
  CONSTRAINT fk_answers_question FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS attempt_events (
  id CHAR(36) PRIMARY KEY,
  attempt_id CHAR(36) NOT NULL,
  event_type VARCHAR(50) NOT NULL,
  metadata JSON NULL,
  created_at DATETIME(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
  INDEX idx_attempt_events_attempt (attempt_id),
  CONSTRAINT fk_attempt_events_attempt FOREIGN KEY (attempt_id) REFERENCES attempts(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bookmarks (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  question_id CHAR(36) NOT NULL,
  note VARCHAR(500) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
  UNIQUE KEY uq_bookmarks_user_question (user_id, question_id),
  INDEX idx_bookmarks_user (user_id),
  INDEX idx_bookmarks_question (question_id),
  CONSTRAINT fk_bookmarks_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_bookmarks_question FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS flashcards (
  id CHAR(36) PRIMARY KEY,
  course_id CHAR(36) NOT NULL,
  material_id CHAR(36) NULL,
  front TEXT NOT NULL,
  back TEXT NOT NULL,
  source_chunk_id VARCHAR(80) NULL,
  status ENUM('PENDING', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
  ai_generated BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
  INDEX idx_flashcards_course (course_id),
  INDEX idx_flashcards_status (status),
  CONSTRAINT fk_flashcards_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
  CONSTRAINT fk_flashcards_material FOREIGN KEY (material_id) REFERENCES materials(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS flashcard_progress (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  flashcard_id CHAR(36) NOT NULL,
  status ENUM('NEW', 'KNOWN', 'NEEDS_REVIEW') NOT NULL DEFAULT 'NEW',
  updated_at DATETIME(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3)) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_flashcard_progress (user_id, flashcard_id),
  INDEX idx_fp_user (user_id),
  INDEX idx_fp_flashcard (flashcard_id),
  CONSTRAINT fk_fp_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_fp_flashcard FOREIGN KEY (flashcard_id) REFERENCES flashcards(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS announcements (
  id CHAR(36) PRIMARY KEY,
  course_id CHAR(36) NOT NULL,
  author_id CHAR(36) NOT NULL,
  title VARCHAR(200) NOT NULL,
  body TEXT NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
  INDEX idx_announcements_course (course_id),
  INDEX idx_announcements_author (author_id),
  CONSTRAINT fk_announcements_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
  CONSTRAINT fk_announcements_author FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS chat_messages (
  id CHAR(36) PRIMARY KEY,
  course_id CHAR(36) NOT NULL,
  user_id CHAR(36) NOT NULL,
  role ENUM('USER', 'ASSISTANT') NOT NULL,
  content TEXT NOT NULL,
  citations JSON NULL,
  refused BOOLEAN NOT NULL DEFAULT FALSE,
  created_at DATETIME(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
  INDEX idx_chat_course_user (course_id, user_id),
  INDEX idx_chat_created (created_at),
  CONSTRAINT fk_chat_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
  CONSTRAINT fk_chat_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_logs (
  id CHAR(36) PRIMARY KEY,
  actor_id CHAR(36) NULL,
  action VARCHAR(100) NOT NULL,
  entity_type VARCHAR(80) NOT NULL,
  entity_id VARCHAR(80) NULL,
  metadata JSON NULL,
  ip_address VARCHAR(64) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
  INDEX idx_audit_actor (actor_id),
  INDEX idx_audit_action (action),
  INDEX idx_audit_created (created_at),
  CONSTRAINT fk_audit_actor FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
