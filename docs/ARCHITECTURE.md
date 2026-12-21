# Architecture Decisions & Trade-Offs

## Key Decisions

1. **Separate React SPA + Express API**: Clean separation of concerns, strict CORS + `httpOnly` `SameSite=Lax` JWT cookie authentication, and independent scaling/deployment.
2. **MySQL 8.0 + Plain SQL Migrations (`mysql2/promise`)**: Full transparency over DDL, foreign keys, `CHECK` constraints (MySQL 8.0.16+), `FULLTEXT` indexes, and window functions (`ROW_NUMBER()`, `PERCENT_RANK()`). Every query uses `?` placeholders.
3. **Single Active Attempt Constraint via Generated Column**: Because MySQL lacks partial indexes, `attempts` defines:
   ```sql
   active_flag TINYINT AS (IF(status = 'IN_PROGRESS', 1, NULL)) STORED,
   UNIQUE KEY uq_attempts_active (user_id, quiz_id, active_flag)
   ```
   Multiple `NULL`s are permitted, so finished attempts never collide while concurrent `IN_PROGRESS` attempts are blocked at the database layer.
4. **Server-Authoritative Assessment Engine**:
   - Single UTC clock source (`SET time_zone = '+00:00'` on every pooled connection).
   - Seeded per-attempt PRNG (`Mulberry32`) for deterministic shuffling stored in JSON.
   - `POST /api/attempts/:id/submit` uses `SELECT ... FOR UPDATE` inside a transaction to prevent double-submit races and ensure idempotency.
   - Lazy expiry scores saved answers on next read if `expires_at + 5s grace` has elapsed.
5. **Private File Storage**: Uploads are stored in `./storage/uploads` with UUID filenames outside any static directory and streamed only through an authorized route with `X-Content-Type-Options: nosniff`.
