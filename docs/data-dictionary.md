# Data Dictionary — Work for Hire

Every table, column, type, constraint, and validation rule below is derived directly from [database/schema.sql](../database/schema.sql) and [src/routes.js](../src/routes.js).

## 1. `users`
Stores all registered accounts (`admin`, `poster`, `worker`).

| Column | SQLite Type | Constraints & Default | Application Validation (`src/routes.js`) | Purpose |
|---|---|---|---|---|
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | — | Unique user identifier |
| `name` | `TEXT` | `NOT NULL`, `CHECK (length(name) BETWEEN 2 AND 60)` | Trimmed, 2–60 chars | User display name |
| `email` | `TEXT` | `NOT NULL`, `UNIQUE` | Trimmed, lowercase, regex email, `<=120` chars | Login identifier & contact email |
| `password_hash` | `TEXT` | `NOT NULL` | Password 8–100 chars, ≥1 letter & ≥1 digit; stored via `scrypt` (`salt:hash`) | Secure credential verification |
| `role` | `TEXT` | `NOT NULL`, `CHECK (role IN ('admin','poster','worker'))` | Self-registration restricted to `'poster'` or `'worker'` | Role-based access control |
| `phone` | `TEXT` | Nullable | Optional; if given, `^[0-9+() -]{5,25}$` | Contact phone shared upon acceptance |
| `created_at` | `TEXT` | `NOT NULL DEFAULT (datetime('now'))` | Set by SQLite | Account creation timestamp (UTC) |

## 2. `categories`
Lookup table for job categories managed by administrators.

| Column | SQLite Type | Constraints & Default | Application Validation (`src/routes.js`) | Purpose |
|---|---|---|---|---|
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | Positive integer | Unique category identifier |
| `name` | `TEXT` | `NOT NULL`, `UNIQUE` | Trimmed, 2–40 chars | Category display name |

## 3. `jobs`
Core domain entity representing one-time odd jobs posted by posters, moderated by admins, and fulfilled by workers.

| Column | SQLite Type | Constraints & Default | Application Validation (`src/routes.js`) | Purpose |
|---|---|---|---|---|
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | Positive integer | Unique job identifier |
| `poster_id` | `INTEGER` | `NOT NULL`, `REFERENCES users(id) ON DELETE CASCADE` | Authenticated `poster` (`c.user.id`) | Owner who posted the job |
| `category_id` | `INTEGER` | `NOT NULL`, `REFERENCES categories(id) ON DELETE RESTRICT` | Must match an existing `categories.id` | Job category |
| `title` | `TEXT` | `NOT NULL`, `CHECK (length(title) BETWEEN 3 AND 100)` | Trimmed, 3–100 chars | Short job headline |
| `description` | `TEXT` | `NOT NULL`, `CHECK (length(description) BETWEEN 10 AND 2000)` | Trimmed, 10–2000 chars | Detailed job instructions |
| `amount` | `INTEGER` | `NOT NULL`, `CHECK (amount BETWEEN 5 AND 5000)` | Whole number `5..5000` (`/^\d{1,4}$/`) | One-time pay in EUR |
| `location` | `TEXT` | `NOT NULL` | Trimmed, 3–120 chars | District or address area |
| `work_date` | `TEXT` | `NOT NULL` | Valid calendar `YYYY-MM-DD`, not in the past | Scheduled job date |
| `work_time` | `TEXT` | `NOT NULL` | `HH:MM` 24-hour format | Scheduled start time |
| `status` | `TEXT` | `NOT NULL DEFAULT 'pending'`, `CHECK (status IN ('pending','approved','rejected','assigned','completed'))` | Controlled by workflow transitions | Lifecycle state |
| `admin_note` | `TEXT` | Nullable | Required (1–200 chars) when rejecting; cleared on approve/edit | Rejection reason from admin |
| `worker_id` | `INTEGER` | Nullable, `REFERENCES users(id) ON DELETE SET NULL` | Set atomically with accepted application | Chosen worker (deliberate denormalization) |
| `created_at` | `TEXT` | `NOT NULL DEFAULT (datetime('now'))` | Set by SQLite | Job submission timestamp (UTC) |

## 4. `job_photos`
Stores metadata for uploaded image attachments linked to a job (stored on disk under `uploads/`).

| Column | SQLite Type | Constraints & Default | Application Validation (`src/routes.js`, `src/lib.js`) | Purpose |
|---|---|---|---|---|
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | Positive integer | Unique photo identifier |
| `job_id` | `INTEGER` | `NOT NULL`, `REFERENCES jobs(id) ON DELETE CASCADE` | Owned by `poster` | Parent job |
| `filename` | `TEXT` | `NOT NULL`, `UNIQUE` | 32-hex-char random name + `.jpg`/`.png`/`.webp`; magic-byte verified; `<=2 MB`; max 3 per job | Safe randomized filename on disk |

## 5. `applications`
Join/workflow entity recording workers opting in to jobs (`M:N` between `jobs` and `users`, constrained to one application per worker per job).

| Column | SQLite Type | Constraints & Default | Application Validation (`src/routes.js`) | Purpose |
|---|---|---|---|---|
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | Positive integer | Unique application identifier |
| `job_id` | `INTEGER` | `NOT NULL`, `REFERENCES jobs(id) ON DELETE CASCADE` | Job must have `status='approved'` | Target job |
| `worker_id` | `INTEGER` | `NOT NULL`, `REFERENCES users(id) ON DELETE CASCADE` | Authenticated `worker` (`c.user.id`) | Applying worker |
| `message` | `TEXT` | Nullable | Optional, trimmed, max 500 chars | Worker's note to poster |
| `status` | `TEXT` | `NOT NULL DEFAULT 'pending'`, `CHECK (status IN ('pending','accepted','declined'))` | Updated atomically on poster acceptance | Application outcome |
| `created_at` | `TEXT` | `NOT NULL DEFAULT (datetime('now'))` | Set by SQLite | Application timestamp (UTC) |
| *Table constraint* | `UNIQUE` | `UNIQUE (job_id, worker_id)` | Duplicate insert caught and rejected | Prevents duplicate opt-ins |

## 6. Seeded Data ([src/db.js](../src/db.js))
When a new database has `0` users, `seed(db)` populates:
- **5 demo users:** 1 `admin` (`admin@workhub.local`), 2 `poster`s (`poster@workhub.local`, `greta@workhub.local`), 2 `worker`s (`worker@workhub.local`, `tomas@workhub.local`).
- **5 categories:** `Moving & hauling`, `Cleaning`, `Assembly`, `Garden & yard`, `Errands & help`.
- **11 demo jobs:** spanning all 5 categories and all 5 statuses (`6 approved`, `2 pending`, `1 assigned`, `1 completed`, `1 rejected`).
- **8 demo applications:** `5 pending`, `2 accepted` (aligned with `jobs.worker_id`), `1 declined`.
- Note: The pre-existing `database/workhub.db` created before T-03 already had `5` users and `5` categories (`0` jobs/applications); clean installs receive all `11` jobs and `8` applications automatically.
