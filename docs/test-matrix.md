# Work for Hire — Test Matrix (PW2 2026)

## 1. Automated Test Execution Instructions

### Prerequisites
- **Node.js `22.13` or newer** (verified on `v26.14.0`). No `npm install` or external packages required.

### Run Syntax Checks
```powershell
node --check server.js
node --check src/db.js
node --check src/lib.js
node --check src/render.js
node --check src/routes.js
node --check public/js/app.js
node --check tests/smoke.js
```

### Run Automated Suite (`tests/smoke.js`)
```powershell
npm test
# or:
node --no-warnings tests/smoke.js
```

### Test Isolation Notes
- `tests/smoke.js` creates an isolated temporary SQLite database in `os.tmpdir()` (`process.env.DB_FILE`) and an isolated temporary upload directory (`process.env.UPLOADS_DIR`), leaving `database/workhub.db` and `uploads/` untouched.
- After completing all assertions, the test runner closes keep-alive connections (`server.closeAllConnections()`), closes the server and SQLite database connection, and deletes all temporary test files.
- **Latest automated run result:** `105 passed, 0 failed` (exit code `0`).

---

## 2. Automated Test Matrix (Executed)

| Test ID | Feature/Module | Test Scenario | Test Type | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| AT-01 | Authentication | Register new worker account with valid data | Automated (Positive) | `303` redirect to `/login`; user can log in | `303` redirect; login succeeds | Pass |
| AT-02 | Authentication | Register with duplicate email (`poster@workhub.local`) | Automated (Negative) | `422` validation error without creating duplicate | `422` returned | Pass |
| AT-03 | Authentication | Register with weak password, `role=admin`, bad email, or bad phone | Automated (Negative) | `422` field-level validation errors; `admin` role rejected | `422` with expected field messages | Pass |
| AT-04 | Authentication | Log in with valid poster, worker, and admin credentials | Automated (Positive) | `303` redirect to role landing page; session authenticated | `303` redirect for all 3 roles | Pass |
| AT-05 | Authentication | Log in with wrong password or unknown email | Automated (Negative) | `401` with generic error message (no account enumeration) | `401` returned | Pass |
| AT-06 | Authentication | Log out via `POST /logout` and request protected `/my` | Automated (Positive) | `303` redirect to `/`; subsequent `/my` redirects `303` to `/login` | `303` redirect on logout and `/my` | Pass |
| AT-07 | Authentication | Anonymous access to `/admin`, `/my`, `/jobs/new`, `POST /jobs` | Automated (Negative) | `303` redirect to `/login` | `303` redirect on all protected URLs | Pass |
| AT-08 | Sessions | Session ID regeneration on login; forged `sid` cookie check | Automated (Security) | `sid` changes after `POST /login`; forged `sid` treated as guest (`303` on `/my`) | New `sid` issued; forged `sid` redirected | Pass |
| AT-09 | Authorization (RBAC) | Admin access to `/admin`, `/admin/categories`, `/admin/report` | Automated (Positive) | `200 OK` on all admin pages | `200 OK` returned | Pass |
| AT-10 | Authorization (RBAC) | Poster/worker blocked from `/admin`, `/admin/categories`, `/admin/report`, `/admin/jobs/:id/decide` | Automated (Negative) | `403 Forbidden` | `403` returned | Pass |
| AT-11 | Authorization (RBAC) | Worker blocked from `GET /jobs/new` and `POST /jobs`; poster blocked from `POST /jobs/:id/apply` | Automated (Negative) | `403 Forbidden` | `403` returned | Pass |
| AT-12 | Ownership | Poster accesses own `/my` and `/jobs/:id/edit` (`200`); other poster blocked from edit/accept/complete/delete | Automated (Security) | Owner gets `200`; non-owner poster gets `403` | Owner `200`; non-owner `403` | Pass |
| AT-13 | Job Management | Create valid job with image upload | Automated (Positive) | `303` PRG redirect to `/jobs/:id`; job starts `pending` and hidden from public (`404` anon) | `303` redirect; `404` before approval | Pass |
| AT-14 | Job Management | Reject negative pay, short title, invalid date (`2099-02-30`), overlong title/description | Automated (Negative) | `422` with field-level errors | `422` with field errors | Pass |
| AT-15 | Job Management | Edit approved job preserving applications; block editing `assigned` job | Automated (Positive/Negative) | Edited job returns to `pending`, applications preserved; `GET /jobs/9/edit` redirects `303` | Preserved apps; `303` error on assigned job | Pass |
| AT-16 | Job Management | Delete job with explicit `GET` confirmation page and `POST` delete | Automated (Positive) | Confirmation page shows `Yes, delete`; `POST` deletes job (`404` afterwards) | Confirmation rendered; `404` after delete | Pass |
| AT-17 | Job Management | Access nonexistent job ID on detail, edit, delete, withdraw, complete | Automated (Negative) | `404 Not Found` | `404` returned across all endpoints | Pass |
| AT-18 | Job Moderation | Admin approve, reject with reason, and reject without reason | Automated (Positive/Negative) | Empty rejection reason refused; valid approve makes job public; valid reject saves `admin_note` | Refused empty note; approve/reject work | Pass |
| AT-19 | Search & Filters | Filter `/jobs` by keyword, category, `min`, `max`, `from`, `to`, and combined criteria | Automated (Positive) | Matching jobs returned across `jobs JOIN categories` | Exact matches returned; non-matches excluded | Pass |
| AT-20 | Search & Filters | Search with no matching results (`?q=NoSuchMatchXYZ&min=999`) | Automated (Edge Case) | `0 jobs found`, combined/average `€0`, empty-state message | `0 jobs found` and `€0` rendered | Pass |
| AT-21 | Applications | Worker opt-in, duplicate apply handling, withdraw pending application | Automated (Positive/Negative) | First apply `303`; duplicate blocked; pending withdraw deletes row & restores opt-in | Opt-in, duplicate block, and withdraw pass | Pass |
| AT-22 | Applications | Withdraw without application or on `accepted` application | Automated (Negative) | Redirects with error flash; `accepted` application not deleted | Error flash shown; accepted row kept | Pass |
| AT-23 | Applications | Multi-applicant accept/decline, contact reveal, second accept blocked, complete assigned job | Automated (Positive/Negative) | Chosen worker `accepted` (contact shown), rival `declined`, second accept refused, complete succeeds | All state transitions & privacy rules pass | Pass |
| AT-24 | Applications | Complete non-assigned job (`approved`) | Automated (Negative) | Redirects `303` with error `'Only an assigned job'`; status unchanged | Error flash shown; status unchanged | Pass |
| AT-25 | Applicant Privacy | Existing applicant access when edited (`pending`) or `rejected` vs non-applicant | Automated (Security) | Applicant gets `200` without private `admin_note`; non-applicants get `404`; `404` after withdraw | Privacy & access boundaries enforced | Pass |
| AT-26 | Categories | Create, prefill rename input (`value="{{name}}"`), rename, delete unused, duplicate/short name rejection | Automated (Positive/Negative) | `303` on add/rename/delete; `422` on duplicate or `<2` chars; `value` prefilled | All CRUD & validation assertions pass | Pass |
| AT-27 | Categories | Delete category in use (`ON DELETE RESTRICT`) and edit/delete nonexistent ID (`99999`) | Automated (Negative) | `409` on in-use category; `404` on nonexistent category ID | `409` and `404` returned | Pass |
| AT-28 | File Uploads | Valid PNG, JPG, WEBP uploads; delete individual photo; path traversal blocked | Automated (Positive/Security) | Magic-byte checked files saved with random hex names; photo deleted; `/uploads/../server.js` blocked | Valid images saved/deleted; traversal blocked | Pass |
| AT-29 | File Uploads | Fake image content (`<?php`), `>2 MB` single file, `>3` photos, unauthorized worker upload, `>7 MB` payload | Automated (Security/Negative) | `422` for fake/`>2 MB`/`>3` photos; `403` for unauthorized upload (0 files written); `413` for `>7 MB` | `422`, `403`, and `413` returned cleanly | Pass |
| AT-30 | Security | SQL injection payloads in login email and `/jobs` search params (`q`, `cat`) | Automated (Security) | `401` on login; `200` with `0` jobs on search; no SQL error or bypass | Safely parameterized; no bypass | Pass |
| AT-31 | Security | XSS escaping in job title (`<b>piano</b>`) and application message (`<script>alert(1)</script>`) | Automated (Security) | HTML entities escaped (`&lt;...&gt;`); raw tags absent | Escaped safely in rendered HTML | Pass |
| AT-32 | Security | Missing or invalid `_csrf` token on `POST` requests | Automated (Security) | `403 Forbidden` | `403` returned | Pass |
| AT-33 | Security | Security headers & CSP on HTML and `/css/styles.css` | Automated (Security) | `nosniff`, `DENY`, `same-origin`, `default-src 'self'` present | All headers verified | Pass |
| AT-34 | Reports & Calcs | Dashboard stats, worker earned/upcoming (`€125`, `€45`, `€62`), poster spend (`€45`), empty DB `0` agg | Automated (Positive/Edge) | Accurate SQL `COUNT`/`SUM`/`AVG` and zeroed empty-table aggregates | All calculated values match | Pass |
| AT-35 | Reports & Calcs | Print-friendly `/admin/report` (`data-print`) and `@media print` CSS | Automated (Positive) | `200 OK` with `data-print` button and print CSS rules | Verified in response & CSS | Pass |
| AT-36 | Preferences | `view_mode` cookie default (`grid`), switch to `list`/`grid`, `30d` `Max-Age=2592000`, `Path=/`, `SameSite=Lax`, conditional `Secure`, `422` invalid, `403` missing CSRF, open-redirect block | Automated (Positive/Negative) | Persists across reload; rejects invalid/missing CSRF; blocks `//evil.com`; sets `Secure` on HTTPS | All 9 preference assertions pass | Pass |
| AT-37 | Database Seed | Clean-install demo seed (`11` jobs, `8` apps across 5 categories & 5 statuses) & idempotency (`seed()` x3) | Automated (Positive) | Exact row counts preserved without duplicates; valid `worker_id` & `admin_note` links | Exact counts (`5/5/11/8`) verified | Pass |
| AT-38 | Layout & Footer | Shared `<footer class="site-footer">` on public and authenticated pages (`Work for Hire`, `Ahmed Hossen`, `Emran Hossen`, `mailto:`, `2026`) | Automated (Positive) | Footer present on `/`, `/jobs`, `/login`, `/register`, `/my`, `/admin`, `/admin/report` | Present on all tested pages | Pass |

---

## 3. Manual, Browser, Accessibility & Validation Matrix (Pending)

> The checks below have **not** been executed in a live browser or external validator yet and remain `Not Tested` until manually performed.

| Test ID | Feature/Module | Test Scenario | Test Type | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| MT-01 | Cross-Browser | Complete main workflow (post, approve, search, apply, accept, complete, report) in Browser 1 (e.g., Chrome — record exact version) | Manual (Browser) | Zero console errors, zero failed network requests, all flows succeed | Pending manual execution | Not Tested |
| MT-02 | Cross-Browser | Complete main workflow and preference toggle in Browser 2 (e.g., Firefox or Edge — record exact version) | Manual (Browser) | Consistent rendering, working Grid/List cookie, zero console errors | Pending manual execution | Not Tested |
| MT-03 | Responsive Design | Inspect `/`, `/jobs`, `/jobs/:id`, `/jobs/new`, `/my`, `/admin`, `/admin/categories`, `/admin/report` at `375px` (mobile), `768px` (tablet), and `1280px` (desktop) | Manual (Responsive) | No horizontal page scroll, `.form-row` stacks on mobile, `.table-wrap` scrolls cleanly, footer wraps cleanly | Pending manual execution | Not Tested |
| MT-04 | Accessibility | Keyboard-only navigation (`Tab`, `Shift+Tab`, `Enter`, `Space`) + skip link + visible focus ring + 200% browser zoom | Manual (Accessibility) | All workflows operable by keyboard; focus never obscured; no overlapping text at 200% zoom | Pending manual execution | Not Tested |
| MT-05 | Accessibility | Contrast & screen-reader label/alt-text check (Lighthouse / axe / WAVE) | Manual (Accessibility) | Every input labeled, error messages announced, informative images have `alt`, sufficient contrast | Pending manual execution | Not Tested |
| MT-06 | Standards Validation | Validate representative HTML pages (`/`, `/jobs`, `/jobs/:id`, `/jobs/new`, `/register`, `/admin/report`) with W3C Nu Html Checker | Manual (Validator) | Zero HTML errors; document any intentional notes | Pending manual execution | Not Tested |
| MT-07 | Standards Validation | Validate `public/css/styles.css` with W3C CSS Validator | Manual (Validator) | Zero CSS errors | Pending manual execution | Not Tested |
| MT-08 | Print Output | Print preview on `/admin/report` (`Print or save as PDF`) | Manual (Print) | Header/nav/print button hidden; tables & footer legible on white background | Pending manual execution | Not Tested |
| MT-09 | Clean Install | Extract final ZIP to a fresh folder, follow `README.md`, start server, confirm seeded demo data & complete main workflow | Manual (Deployment) | Application starts cleanly and main workflow succeeds from scratch | Pending manual execution | Not Tested |
