# Site Map & Navigation — Work for Hire

Derived directly from route definitions in [src/routes.js](../src/routes.js), [server.js](../server.js), and `renderPage()` in [src/render.js](../src/render.js).

## 1. Site Map Diagram

```mermaid
flowchart LR
    H["/ (Home)"] --> J["/jobs (Find work & Search)"]
    H --> L["/login (Log in)"]
    H --> R["/register (Register)"]
    J --> JD["/jobs/:id (Job Details)"]
    J --> PV["POST /preferences/view (Grid/List Cookie)"]

    subgraph Authenticated_Poster["Poster Area (role = poster)"]
        JN["/jobs/new (Post a job)"]
        MP["/my (My jobs dashboard)"]
        JE["/jobs/:id/edit (Edit own job)"]
        JDEL["/jobs/:id/delete (Delete own job)"]
        JAC["POST /jobs/:id/accept/:aid"]
        JCO["POST /jobs/:id/complete"]
    end

    subgraph Authenticated_Worker["Worker Area (role = worker)"]
        MW["/my (My applications dashboard)"]
        JAP["POST /jobs/:id/apply"]
        JWD["POST /jobs/:id/withdraw"]
    end

    subgraph Restricted_Admin["Restricted Admin Area (role = admin)"]
        AD["/admin (Approvals queue)"]
        ADEC["POST /admin/jobs/:id/decide"]
        CAT["/admin/categories (Categories CRUD)"]
        CDEL["/admin/categories/:id/delete"]
        REP["/admin/report (Printable report)"]
    end

    L -->|poster| MP
    L -->|worker| MW
    L -->|admin| AD
```

## 2. Complete Route & Access Control Inventory

| Route / Endpoint | Method(s) | Access Area & Guard | Template | Purpose |
|---|---|---|---|---|
| `/` | `GET` | Public (`anyone`) | `pages/home.html` | Landing page, live open-job stats, workflow overview, latest 6 open jobs |
| `/jobs` | `GET` | Public (`anyone`) | `pages/jobs.html` | Multi-criteria job search (keyword, category, pay range, date range), filtered stats, Grid/List toggle |
| `/jobs/:id` | `GET` | Public for `approved`/`assigned`/`completed`; Owner, Admin, or existing Applicant for `pending`/`rejected` | `pages/job.html` | Job details, photos, application opt-in/withdraw, owner applicant management, admin moderation |
| `/login` | `GET`, `POST` | Public (`anyone`, redirects `/` if logged in) | `pages/login.html` | User authentication & session ID regeneration |
| `/register` | `GET`, `POST` | Public (`anyone`, redirects `/` if logged in) | `pages/register.html` | Account creation (`poster` or `worker` only) |
| `/preferences/view` | `POST` | Public (`anyone`, CSRF-protected) | PRG redirect | Sets `view_mode` cookie (`grid` or `list`, 30 days) |
| `/logout` | `POST` | Authenticated (`loggedIn`, CSRF-protected) | PRG redirect `/` | Destroys session and creates fresh guest session |
| `/jobs/new` | `GET` | Poster only (`role('poster')`) | `pages/job-form.html` | Form to create a new job |
| `/jobs` | `POST` | Poster only (`role('poster')`) | `pages/job-form.html` / PRG | Validates & creates job (`pending`) + uploads up to 3 photos |
| `/jobs/:id/edit` | `GET`, `POST` | Poster owner (`role('poster')` + `ownJob`, editable statuses only) | `pages/job-form.html` / PRG | Edits job details/photos, resets job to `pending` while preserving applications |
| `/jobs/:id/photos/:pid/delete` | `POST` | Poster owner (`role('poster')` + `ownJob`) | PRG redirect | Deletes an uploaded photo from DB and `uploads/` |
| `/jobs/:id/delete` | `GET`, `POST` | Poster owner or Admin (`role('poster','admin')`) | `pages/job-delete.html` / PRG | Explicit confirmation page + permanent cascade delete |
| `/jobs/:id/apply` | `POST` | Worker only (`role('worker')`) | PRG redirect | Submits opt-in application on an `approved` job |
| `/jobs/:id/withdraw` | `POST` | Worker only (`role('worker')`) | PRG redirect | Deletes worker's `pending` application |
| `/jobs/:id/accept/:aid` | `POST` | Poster owner (`role('poster')` + `ownJob`) | PRG redirect | Transactionally accepts chosen worker, declines others, sets job `assigned` |
| `/jobs/:id/complete` | `POST` | Poster owner (`role('poster')` + `ownJob`) | PRG redirect | Marks an `assigned` job as `completed` |
| `/my` | `GET` | Poster or Worker (`role('poster','worker')`) | `pages/my-poster.html` or `pages/my-worker.html` | Poster jobs & total spend; Worker applications, earned & upcoming pay |
| `/admin` | `GET` | Admin only (`role('admin')`) | `pages/admin.html` | Queue of `pending` jobs awaiting approval/rejection |
| `/admin/jobs/:id/decide` | `POST` | Admin only (`role('admin')`) | PRG redirect `/admin` | Approves or rejects (with mandatory note) a `pending` job |
| `/admin/categories` | `GET`, `POST` | Admin only (`role('admin')`) | `pages/categories.html` | Lists categories with usage counts; adds new category |
| `/admin/categories/:id/edit` | `POST` | Admin only (`role('admin')`) | `pages/categories.html` / PRG | Renames an existing category (`404` if missing) |
| `/admin/categories/:id/delete` | `GET`, `POST` | Admin only (`role('admin')`) | `pages/category-delete.html` / PRG | Confirmation page + delete (`409` if jobs reference it, `404` if missing) |
| `/admin/report` | `GET` | Admin only (`role('admin')`) | `pages/report.html` | Print-friendly live summary by category, status, and user role |

## 3. Navigation Links by User Role ([src/render.js](../src/render.js#L88-L95))

| User State | Visible Header Navigation Items |
|---|---|
| **Guest** | `Home` (`/`), `Find work` (`/jobs`), `Log in` (`/login`), `Register` (`/register`) |
| **Poster** | `Home` (`/`), `Find work` (`/jobs`), `Post a job` (`/jobs/new`), `My jobs` (`/my`), `Name (poster)`, `Log out` |
| **Worker** | `Home` (`/`), `Find work` (`/jobs`), `My applications` (`/my`), `Name (worker)`, `Log out` |
| **Admin** | `Home` (`/`), `Find work` (`/jobs`), `Approvals` (`/admin`), `Categories` (`/admin/categories`), `Report` (`/admin/report`), `Name (admin)`, `Log out` |

All pages share the header navigation and the footer (`Work for Hire © 2026 | Team: Ahmed Hossen, Emran Hossen | Contact: ahmed.hossen@knf.stud.vu.lt`) via [templates/layout.html](../templates/layout.html).
