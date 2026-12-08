# Database Design Rationale — Work for Hire

## 1. Relational Model & Normalization
The database uses SQLite via Node.js's built-in `node:sqlite` (`DatabaseSync`) with foreign key enforcement enabled on every connection (`PRAGMA foreign_keys = ON` in [src/db.js](../src/db.js)).

The schema in [database/schema.sql](../database/schema.sql) separates domain concepts into five tables:
1. `users` — account identity, credentials, role, and contact phone.
2. `categories` — controlled vocabulary of job types (avoids free-text category duplication on `jobs`).
3. `jobs` — primary domain entity referencing `users` (`poster_id`, `worker_id`) and `categories` (`category_id`).
4. `job_photos` — child attachment table (`0..3` photos per job, enforced in `checkPhotos`) instead of fixed `photo1`/`photo2`/`photo3` columns.
5. `applications` — associative entity resolving the many-to-many opt-in relationship between `jobs` and `users` (`worker`), storing per-application `message`, `status`, and `created_at`.

All non-key attributes in `users`, `categories`, `job_photos`, and `applications` depend solely on their primary key (3NF), with one deliberate, controlled denormalization in `jobs.worker_id`.

## 2. Constraints & Data Integrity
- **Domain & Range Constraints (`CHECK`):**
  - `users.role IN ('admin','poster','worker')`
  - `jobs.status IN ('pending','approved','rejected','assigned','completed')`
  - `applications.status IN ('pending','accepted','declined')`
  - Length bounds on `users.name` (`2..60`), `jobs.title` (`3..100`), `jobs.description` (`10..2000`), and pay range `jobs.amount` (`5..5000`).
- **Uniqueness (`UNIQUE`):**
  - `users.email` prevents duplicate accounts.
  - `categories.name` prevents duplicate category names.
  - `job_photos.filename` guarantees unique stored asset references.
  - `UNIQUE (job_id, worker_id)` on `applications` enforces at the database layer that a worker cannot opt in to the same job twice.
- **Indexes:**
  - `idx_jobs_status` supports frequent `WHERE status = 'approved'` (home/search) and `WHERE status = 'pending'` (admin approvals) queries.
  - `idx_apps_worker` supports worker dashboard queries (`WHERE worker_id = ?`).

## 3. Referential Actions (`ON DELETE`)

| Foreign Key | Action | Rationale |
|---|---|---|
| `jobs.poster_id → users.id` | `ON DELETE CASCADE` | A job cannot exist without an owning poster; deleting a poster removes their jobs (which in turn cascades to photos and applications). |
| `jobs.category_id → categories.id` | `ON DELETE RESTRICT` | Prevents an administrator from deleting a category that is still referenced by existing jobs (`POST /admin/categories/:id/delete` catches the constraint error and returns HTTP `409`). |
| `jobs.worker_id → users.id` | `ON DELETE SET NULL` | Preserves the job record for the poster/reporting even if a worker account is later removed. |
| `job_photos.job_id → jobs.id` | `ON DELETE CASCADE` | Deleting a job automatically deletes its `job_photos` rows (application code also removes corresponding files from `uploads/`). |
| `applications.job_id → jobs.id` | `ON DELETE CASCADE` | Prevents orphaned applications if a job is deleted. |
| `applications.worker_id → users.id` | `ON DELETE CASCADE` | Prevents orphaned applications if a worker account is deleted. |

## 4. Deliberate Denormalization: `jobs.worker_id`
- **What is denormalized:** The `jobs` table includes a nullable `worker_id` foreign key pointing to `users(id)`, even though the assigned worker can also be derived by querying `applications WHERE job_id = jobs.id AND status = 'accepted'`.
- **Why it is used:**
  1. **Direct earnings & upcoming-work aggregations:** `GET /my` for workers computes earned and upcoming pay with simple single-table `SUM(amount)` queries (`SELECT COALESCE(SUM(amount),0) AS t FROM jobs WHERE worker_id=? AND status=?` in [src/routes.js](../src/routes.js#L259-L265)), avoiding extra joins across `applications`.
  2. **Clearer job ownership/assignment state:** The job row directly records which worker holds the job when `status` is `'assigned'` or `'completed'`.
- **How consistency is maintained:**
  - `jobs.worker_id` is `NULL` when created (`pending`, `approved`, `rejected`).
  - When a poster accepts a worker (`POST /jobs/:id/accept/:aid` in [src/routes.js](../src/routes.js#L237-L248)), a `BEGIN` / `COMMIT` SQLite transaction atomically updates all `applications` for that `job_id` (`'accepted'` for the chosen applicant, `'declined'` for others) **and** sets `jobs.status = 'assigned', jobs.worker_id = ?` in the same transaction (with `ROLLBACK` on failure).
  - Editing a job (`POST /jobs/:id/edit`) is blocked once `status` is `'assigned'` or `'completed'`, so `worker_id` cannot become out of sync with `applications`.

## 5. Known Schema Considerations
- `categories.name` uses SQLite's default binary collation, so uniqueness is case-sensitive unless normalized at the application/collation layer.
- Deleting a `completed` job cascades and removes its `applications` rows and earnings totals (protected by explicit `GET /jobs/:id/delete` confirmation and `POST`-only deletion).
