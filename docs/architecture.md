# Application Architecture — Work for Hire

## 1. Technology Stack
- **Runtime:** Node.js (`>=22.13`, verified on `v26.14.0`) with **zero external npm dependencies** ([package.json](../package.json)).
- **Built-in Modules Used:** `node:http`, `node:fs`, `node:path`, `node:crypto`, `node:sqlite` (`DatabaseSync`).
- **Frontend:** Server-rendered HTML5 templates (`templates/`) + single external CSS stylesheet ([public/css/styles.css](../public/css/styles.css)) + minimal progressive-enhancement JS ([public/js/app.js](../public/js/app.js) for print trigger only).

## 2. Layered Structure

| Layer | Files | Responsibilities |
|---|---|---|
| **HTTP Entry & Security Boundary** | [server.js](../server.js) | Static asset allowlist (`/css/styles.css`, `/js/app.js`, `/uploads/<32hex>.(jpg|png|webp)`), cookie parsing (`sid`, `view_mode`), session loading/creation, global `POST` CSRF verification, route dispatch, security headers/CSP, generic `404`/`413`/`500` handling, graceful DB close on `close`. |
| **Security & Request Parsing** | [src/lib.js](../src/lib.js) | `scrypt` password hashing & `timingSafeEqual` verification, in-memory `sessions` store (2 h idle expiry), cookie parsing, body reader (`7 MB` limit + clean `413` drain up to `4x` cap), `multipart/form-data` parser, magic-byte image inspection (`jpg`, `png`, `webp`). |
| **Routing, Validation & Data Access** | [src/routes.js](../src/routes.js) | Route table (`R`), RBAC & ownership guards (`anyone`, `loggedIn`, `role`, `ownJob`), server-side field/upload validation (`validateJob`, `checkPhotos`, `catName`), parameterized SQL queries, transaction management (`BEGIN`/`COMMIT`), `303` Post/Redirect/Get responses. |
| **Presentation / Template Engine** | [src/render.js](../src/render.js), [templates/](../templates/layout.html), [public/](../public/css/styles.css) | Custom template parser (`{{escaped}}`, `{{{raw}}}`, `#if`, `#each`, `{{> partial}}`), automatic HTML escaping via `esc()`, dynamic role-aware navigation & flash banner injection in `renderPage()`. |
| **Database & Seed** | [src/db.js](../src/db.js), [database/schema.sql](../database/schema.sql) | Opens SQLite (`database/workhub.db` or `DB_FILE` env), enables `PRAGMA foreign_keys = ON`, applies DDL schema, runs idempotent `seed()` on empty `users` table. |

## 3. Component & Request Flow

```mermaid
flowchart TD
    B[Browser / HTTP Client] -->|GET or POST| S[server.js HTTP Server]
    S -->|Whitelisted static path| ST[public/ or uploads/ File Read]
    S -->|Dynamic route| C[Load Session sid & view_mode Cookie]
    C -->|POST request| P[lib.js parseRequest + 7MB Body Limit]
    P -->|CSRF mismatch| E403[403 Request Rejected]
    P -->|CSRF valid| G[routes.js Route Match & Role/Ownership Guard]
    C -->|GET request| G
    G -->|Unauthorized / Forbidden| AUTH[303 /login or 403 Page]
    G -->|Authorized| V[Server Validation & Parameterized SQLite Queries]
    V -->|Validation error| R422[422 Re-render Form with Escaped Input & Errors]
    V -->|GET or 404/409/422| R[render.js + layout.html + pages/*.html]
    V -->|State-changing POST success| PRG[303 Redirect + Session Flash / Cookie]
    R --> B
    PRG --> B
    S -->|Unhandled error / >7MB| ERR[Console Log err.message + Generic 413/500 HTML]
```

## 4. Security Controls Mapping

| Control | Implementation Location | Behavior |
|---|---|---|
| **Password Hashing** | [src/lib.js](../src/lib.js#L6-L15) | 16-byte random salt + `crypto.scryptSync(..., 64)` + `crypto.timingSafeEqual`. |
| **Session Fixation & Cookies** | [server.js](../server.js#L40-L50), [src/routes.js](../src/routes.js#L117-L135) | `sid` regenerated on login (`destroySession` + `newSession`); `HttpOnly; SameSite=Lax; Path=/; Max-Age=7200`. Preference cookie `view_mode` stores only `'grid'|'list'` (`Max-Age=2592000`, conditional `Secure` over HTTPS). |
| **CSRF Protection** | [server.js](../server.js#L58-L69) | Every `POST` compares `body._csrf` against `session.csrf` with `safeEqual`; `GET` routes never mutate state. |
| **SQL Injection Prevention** | [src/routes.js](../src/routes.js), [server.js](../server.js#L55) | All SQL statements use `?` placeholders; dynamic search filters append only fixed SQL clauses and bound parameters. |
| **XSS Prevention** | [src/render.js](../src/render.js#L10-L57) | All `{{var}}` interpolations pass through `esc()`. Raw `{{{...}}}` is used only for CSRF hidden input, wrapped layout `content`, and pre-escaped `descriptionHtml`. |
| **Upload & Path Traversal Safety** | [src/lib.js](../src/lib.js#L98-L115), [src/routes.js](../src/routes.js#L54-L70), [server.js](../server.js#L35-L36) | Magic-byte check (`jpg`/`png`/`webp`), `2 MB` per file, max 3 photos, random 16-byte hex filenames, regex-whitelisted static routes. |
| **HTTP Security Headers** | [server.js](../server.js#L16-L19) | `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: same-origin`, strict `Content-Security-Policy`. |

## 5. Known Architectural Limitations & Pending Items
- **In-memory sessions:** Sessions are stored in a JS `Map` in [src/lib.js](../src/lib.js#L18); restarting the server logs users out, and expired unvisited sessions are not periodically swept.
- **Local HTTP cookies:** `sid` omits `Secure` (localhost runs over `http://`); `view_mode` adds `Secure` automatically when `req.socket.encrypted` or `x-forwarded-proto === 'https'`.
- **No login rate limiting / email verification:** Documented in [README.md](../README.md#L84).
- **Manual verification pending:** Browser, responsive DevTools, accessibility, and W3C validator checks are recorded as `Not Tested` in [docs/test-matrix.md](test-matrix.md).
