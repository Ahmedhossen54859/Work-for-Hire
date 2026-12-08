# Entity Relationship Diagram — Work for Hire

This ERD reflects the exact implemented SQLite schema in [database/schema.sql](../database/schema.sql) (`PRAGMA foreign_keys = ON` in [src/db.js](../src/db.js)).

```mermaid
erDiagram
    users {
        INTEGER id PK "AUTOINCREMENT"
        TEXT name "NOT NULL, CHECK length 2..60"
        TEXT email UK "NOT NULL, UNIQUE"
        TEXT password_hash "NOT NULL (scrypt salt:hash)"
        TEXT role "NOT NULL, CHECK admin|poster|worker"
        TEXT phone "NULL allowed"
        TEXT created_at "NOT NULL DEFAULT datetime('now')"
    }

    categories {
        INTEGER id PK "AUTOINCREMENT"
        TEXT name UK "NOT NULL, UNIQUE"
    }

    jobs {
        INTEGER id PK "AUTOINCREMENT"
        INTEGER poster_id FK "NOT NULL -> users(id) ON DELETE CASCADE"
        INTEGER category_id FK "NOT NULL -> categories(id) ON DELETE RESTRICT"
        TEXT title "NOT NULL, CHECK length 3..100"
        TEXT description "NOT NULL, CHECK length 10..2000"
        INTEGER amount "NOT NULL, CHECK 5..5000"
        TEXT location "NOT NULL"
        TEXT work_date "NOT NULL (YYYY-MM-DD)"
        TEXT work_time "NOT NULL (HH:MM)"
        TEXT status "NOT NULL DEFAULT 'pending', CHECK pending|approved|rejected|assigned|completed"
        TEXT admin_note "NULL allowed"
        INTEGER worker_id FK "NULL -> users(id) ON DELETE SET NULL"
        TEXT created_at "NOT NULL DEFAULT datetime('now')"
    }

    job_photos {
        INTEGER id PK "AUTOINCREMENT"
        INTEGER job_id FK "NOT NULL -> jobs(id) ON DELETE CASCADE"
        TEXT filename UK "NOT NULL, UNIQUE"
    }

    applications {
        INTEGER id PK "AUTOINCREMENT"
        INTEGER job_id FK "NOT NULL -> jobs(id) ON DELETE CASCADE"
        INTEGER worker_id FK "NOT NULL -> users(id) ON DELETE CASCADE"
        TEXT message "NULL allowed"
        TEXT status "NOT NULL DEFAULT 'pending', CHECK pending|accepted|declined"
        TEXT created_at "NOT NULL DEFAULT datetime('now')"
    }

    users ||--o{ jobs : "posts (poster_id)"
    users |o--o{ jobs : "assigned_to (worker_id, nullable)"
    categories ||--o{ jobs : "categorizes (category_id)"
    jobs ||--o{ job_photos : "has (job_id)"
    jobs ||--o{ applications : "receives (job_id)"
    users ||--o{ applications : "submits (worker_id)"
```

## Relationships & Cardinalities Summary

| Relationship | Cardinality | Foreign Key | Referential Action |
|---|---|---|---|
| `users` → `jobs` (as poster) | One-to-Many (`1 : 0..N`) | `jobs.poster_id → users.id` | `ON DELETE CASCADE` |
| `users` → `jobs` (as assigned worker) | Zero-or-One-to-Many (`0..1 : 0..N`) | `jobs.worker_id → users.id` | `ON DELETE SET NULL` |
| `categories` → `jobs` | One-to-Many (`1 : 0..N`) | `jobs.category_id → categories.id` | `ON DELETE RESTRICT` |
| `jobs` → `job_photos` | One-to-Many (`1 : 0..N`, app max 3) | `job_photos.job_id → jobs.id` | `ON DELETE CASCADE` |
| `jobs` → `applications` | One-to-Many (`1 : 0..N`) | `applications.job_id → jobs.id` | `ON DELETE CASCADE` |
| `users` → `applications` (as worker) | One-to-Many (`1 : 0..N`) | `applications.worker_id → users.id` | `ON DELETE CASCADE` |

## Indexes
- `idx_jobs_status` on `jobs(status)` — speeds up public listing/search (`status='approved'`) and admin moderation (`status='pending'`).
- `idx_apps_worker` on `applications(worker_id)` — speeds up worker dashboard queries (`GET /my`).
