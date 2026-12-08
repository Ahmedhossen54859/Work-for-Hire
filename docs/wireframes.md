# Wireframes — Work for Hire

These wireframes reflect the actual implemented templates in `templates/layout.html` and `templates/pages/`.

## 1. Shared Shell & Homepage (`/` — `layout.html` + `home.html`)

```text
+-----------------------------------------------------------------------+
| [Skip to content]                                                     |
| Work for Hire                                                         |
| [Home*] [Find work] [Log in] [Register]   (or role links + [Log out]) |
+-----------------------------------------------------------------------+
|  [Flash Message Banner (optional)]                                    |
|                                                                       |
|  Get small jobs done, or earn by doing them                           |
|  Short intro paragraph...                                             |
|  [Create a free account] (guests)   [Browse open jobs]                |
|                                                                       |
|  Work for Hire in numbers                                             |
|  +------------------------+  +------------------------+               |
|  | <N>                    |  | EUR <Total>            |               |
|  | open jobs              |  | total pay on offer     |               |
|  +------------------------+  +------------------------+               |
|  +------------------------+                                           |
|  | EUR <Avg>              |                                           |
|  | average pay per job    |                                           |
|  +------------------------+                                           |
|                                                                       |
|  How it works                                                         |
|  1. Poster posts job -> 2. Admin approves -> 3. Workers opt in -> 4.  |
|                                                                       |
|  Latest jobs (honors Grid / List view cookie)                         |
|  +------------------------+  +------------------------+               |
|  | Job Title (link)       |  | Job Title (link)       |               |
|  | Category - Location    |  | Category - Location    |               |
|  | Date/Time - Applicants |  | Date/Time - Applicants |               |
|  | EUR Amount  [Open]     |  | EUR Amount  [Open]     |               |
|  +------------------------+  +------------------------+               |
+-----------------------------------------------------------------------+
| Work for Hire (c) 2026 | Team: Ahmed Hossen, Emran Hossen             |
| Contact: ahmed.hossen@knf.stud.vu.lt                                  |
+-----------------------------------------------------------------------+
```

## 2. Jobs Listing & Search (`/jobs` — `jobs.html`)

```text
+-----------------------------------------------------------------------+
| Open jobs                                                             |
|                                                                       |
| Search                                                                |
| [Keyword: _______] [Category: All v] [Min EUR: __] [Max EUR: __]      |
| [From date: _____] [To date: _____]  [Search] [Reset]                 |
|                                                                       |
| Results                                                               |
| <N> jobs found. Combined pay: <Total>. Average pay: <Avg>.            |
| [Grid view] [List view]   <-- POST /preferences/view (30d cookie)     |
|                                                                       |
| (Grid view: 2-col >=700px | List view: 1-col rows with right price)   |
| +-------------------------------------------------------------------+ |
| | Job Title (link)                                     EUR Amount   | |
| | Category - Location                                  [Open]       | |
| | Date at Time - N applicant(s)                                     | |
| +-------------------------------------------------------------------+ |
+-----------------------------------------------------------------------+
```

## 3. Job Details (`/jobs/:id` — `job.html`)

```text
+-----------------------------------------------------------------------+
| <Job Title>                                         [Status Badge]    |
| [Admin Rejection Note Banner - visible to Owner/Admin when rejected]  |
| EUR <Amount>  one-time payment                                        |
|                                                                       |
| Details                                                               |
| - Category: ...   - Where: ...   - When: ...   - Posted by: ...       |
| <Description text>                                                    |
|                                                                       |
| Photos (if any, 1..3 gallery grid)                                    |
| [ Photo 1 ]  [ Photo 2 ]                                              |
|                                                                       |
| (If Worker): Your application / Opt in to this job                    |
|   - Can apply: [Optional message textarea] [Opt in]                   |
|   - Applied pending: [Withdraw application]                           |
|   - Accepted: Poster email & phone revealed                           |
|                                                                       |
| (If Admin & pending): Admin decision -> [Note input] [Approve][Reject]|
|                                                                       |
| (If Poster Owner):                                                    |
|   Manage this job: [Edit] [Mark as completed and paid] [Delete]       |
|   Applicants (N) (scrollable .table-wrap):                            |
|   | Worker (+contact if accepted) | Message | Status | [Choose] |     |
+-----------------------------------------------------------------------+
```

## 4. Login & Register (`/login`, `/register` — `login.html`, `register.html`)

```text
+---------------------------------------+  +---------------------------------------+
| Log in                                |  | Create an account                     |
| Email:    [_________________________] |  | Full name: [________________________] |
| Password: [_________________________] |  | Email:     [________________________] |
|           (field error if invalid)    |  | Phone:     [________________________] |
| [Log in]                              |  | Password:  [________________________] |
| No account yet? Register              |  | I want to: [Post jobs / Do work  v]   |
+---------------------------------------+  | [Register]                            |
                                           +---------------------------------------+
```

## 5. Role Dashboards (`/my` & `/admin` — `my-poster.html`, `my-worker.html`, `admin.html`)

```text
Poster Dashboard (/my):                    Worker Dashboard (/my):
+---------------------------------------+  +---------------------------------------+
| My jobs                               |  | My applications                       |
| Paid out for completed jobs: EUR <X>  |  | Earned: EUR <X> | Upcoming: EUR <Y>   |
| [Post a job]                          |  | Jobs I opted in to (.table-wrap):     |
| Your posts  [Grid view] [List view]   |  | | Job | Category | Date | Pay | Stat| |
| [Job Card]  [Job Card]                |  | | ... | ...      | ...  | ... | ... | |
+---------------------------------------+  +---------------------------------------+

Admin Approvals Queue (/admin):
+-----------------------------------------------------------------------+
| Jobs waiting for approval (N)                                         |
| +-------------------------------------------------------------------+ |
| | <Title link>  Category - EUR - Date - posted by <Poster>          | |
| | <Excerpt up to 200 chars>                                         | |
| | Note to poster: [____________________]  [Approve]  [Reject]       | |
| +-------------------------------------------------------------------+ |
+-----------------------------------------------------------------------+
```

*Responsive behavior ([public/css/styles.css](../public/css/styles.css)):* Below `600px`, `.form-row` stacks to `1` column and padding tightens (`16px`); tables sit inside `.table-wrap` (`overflow-x: auto`) so the viewport never scrolls horizontally; `.card-grid` expands to `2` columns at `>= 700px` unless `.list-view` is active.
