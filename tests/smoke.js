'use strict';
// Automated check of the main workflows + negative security tests. Run: npm test
const fs = require('fs'), os = require('os'), path = require('path');
process.env.DB_FILE = path.join(os.tmpdir(), 'workhub-test-' + Date.now() + '.db');
process.env.UPLOADS_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'workhub-uploads-'));
const { open, seed } = require('../src/db');
const server = require('../server');
let pass = 0, fail = 0;
const ok = (c, name) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + name); };

class Client {
  constructor(base) { this.base = base; this.cookies = {}; }
  async req(method, url, fields = {}, raw, extraHeaders = {}) {
    const headers = { Cookie: Object.entries(this.cookies).map(([k, v]) => `${k}=${v}`).join('; '), ...extraHeaders };
    let body;
    if (raw) { body = raw.body; headers['Content-Type'] = raw.type; }
    else if (method === 'POST') { body = new URLSearchParams(fields).toString(); headers['Content-Type'] = 'application/x-www-form-urlencoded'; }
    const r = await fetch(this.base + url, { method, headers, body, redirect: 'manual' });
    const setCookies = r.headers.getSetCookie?.() || [];
    setCookies.forEach(c => { const [kv] = c.split(';'); const i = kv.indexOf('='); this.cookies[kv.slice(0, i)] = kv.slice(i + 1); });
    const text = await r.text();
    return { status: r.status, text, loc: r.headers.get('location'), setCookies, headers: r.headers };
  }
  async csrf(url = '/login') { const r = await this.req('GET', url); return /name="_csrf" value="([a-f0-9]+)"/.exec(r.text)?.[1]; }
  async login(email, password) { const _csrf = await this.csrf(); return this.req('POST', '/login', { _csrf, email, password }); }
}

server.listen(0, '127.0.0.1', async () => {
  const base = 'http://127.0.0.1:' + server.address().port;
  try {
    const anon = new Client(base);
    ok((await anon.req('GET', '/')).status === 200, 'home page loads');
    const home = (await anon.req('GET', '/')).text;
    const hasFooter = h => h.includes('<footer class="site-footer">') && h.includes('Work for Hire') && h.includes('2026')
      && h.includes('Ahmed Hossen') && h.includes('Emran Hossen') && h.includes('href="mailto:ahmed.hossen@knf.stud.vu.lt"');
    ok(hasFooter(home), 'site has shared footer with project name, team, email link and 2026');
    ok(hasFooter((await anon.req('GET', '/jobs')).text) && hasFooter((await anon.req('GET', '/login')).text) && hasFooter((await anon.req('GET', '/register')).text), 'footer appears on /jobs, /login, and /register');
    const jobsPage = (await anon.req('GET', '/jobs')).text;
    ok(home.includes('Help carry sofa down one flight of stairs') && jobsPage.includes('Deep clean two-bedroom apartment kitchen and bath') && (await anon.req('GET', '/jobs?q=zzzznonexistent')).text.includes('No jobs match'), 'fresh database seeds realistic open jobs and empty search shows No jobs match');
    ok((await anon.req('GET', '/admin')).status === 303, 'anonymous user redirected from /admin');
    ok((await anon.req('POST', '/login', { email: 'a@b.c', password: 'x' })).status === 403, 'POST without CSRF token rejected');

    const bad = new Client(base);
    ok((await bad.login('poster@workhub.local', 'wrong')).status === 401, 'wrong password rejected');
    ok((await bad.req('GET', '/uploads/../server.js')).status !== 200, 'path traversal blocked');

    const poster = new Client(base);
    ok((await poster.login('poster@workhub.local', 'Poster123!')).status === 303, 'poster login works');
    ok((await poster.req('GET', '/admin')).status === 403, 'poster forbidden from admin page');
    let t = await poster.csrf('/jobs/new');
    const bnd = '----x' + Date.now();
    const multi = (fields, files = []) => {
      let b = ''; for (const [k, v] of Object.entries(fields)) b += `--${bnd}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`;
      const parts = [Buffer.from(b)];
      for (const f of files) { parts.push(Buffer.from(`--${bnd}\r\nContent-Disposition: form-data; name="photos"; filename="${f.name}"\r\nContent-Type: image/png\r\n\r\n`), f.data, Buffer.from('\r\n')); }
      parts.push(Buffer.from(`--${bnd}--\r\n`));
      return { body: Buffer.concat(parts), type: 'multipart/form-data; boundary=' + bnd };
    };
    const tomorrow = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
    const good = { _csrf: t, title: 'Move a <b>piano</b>', category_id: '1', description: 'Upright piano, ground floor to van.', amount: '80', location: 'Vilnius centre', work_date: tomorrow, work_time: '12:00' };
    let r = await poster.req('POST', '/jobs', {}, multi({ ...good, amount: '-5', title: 'x' }));
    ok(r.status === 422 && r.text.includes('Pay must be') && r.text.includes('Title must'), 'invalid job rejected with field errors');
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(50)]);
    r = await poster.req('POST', '/jobs', {}, multi(good, [{ name: 'evil.png', data: Buffer.from('<?php echo 1;?>') }]));
    ok(r.status === 422 && r.text.includes('not a JPG'), 'fake image upload rejected');
    r = await poster.req('POST', '/jobs', {}, multi(good, [{ name: 'a.png', data: png }]));
    ok(r.status === 303, 'valid job with photo created (redirect after POST)');
    const id = /\/jobs\/(\d+)/.exec(r.loc)[1];
    const page = await poster.req('GET', '/jobs/' + id);
    ok(page.text.includes('&lt;b&gt;piano') && !page.text.includes('<b>piano</b>'), 'HTML in title is escaped (XSS)');
    ok(page.text.includes('/uploads/'), 'photo shown on job page');

    const admin = new Client(base);
    await admin.login('admin@workhub.local', 'Admin123!');
    ok((await admin.req('GET', '/admin')).text.includes('piano'), 'admin sees pending job');
    t = await admin.csrf('/admin');
    ok((await admin.req('POST', `/admin/jobs/${id}/decide`, { _csrf: t, decision: 'reject', note: '' })).loc === '/admin', 'reject without reason is refused');
    ok((await anon.req('GET', '/jobs/' + id)).status === 404, 'job still not public before approval');
    await admin.req('POST', `/admin/jobs/${id}/decide`, { _csrf: t, decision: 'approve' });
    ok((await anon.req('GET', '/jobs')).text.includes('piano'), 'approved job now public');
    ok((await anon.req('GET', '/jobs?q=piano&min=10&cat=1')).text.includes('Move a') && !(await anon.req('GET', '/jobs?q=piano&min=500')).text.includes('Move a'), 'search by keyword + pay + category works');
    const at = await anon.csrf('/jobs');
    await anon.req('POST', '/preferences/view', { _csrf: at, view: 'list', next: '/jobs' });
    ok((await anon.req('GET', '/jobs')).text.includes('card-grid list-view') && (await anon.req('GET', '/')).text.includes('card-grid list-view'), 'list-view class renders on /jobs and / when job rows exist');
    await anon.req('POST', '/preferences/view', { _csrf: at, view: 'grid', next: '/jobs' });
    ok((await admin.req('GET', '/admin/report')).text.includes('Jobs by category'), 'admin report renders');

    const worker = new Client(base);
    await worker.login('worker@workhub.local', 'Worker123!');
    ok((await worker.req('GET', '/jobs/new')).status === 403, 'worker cannot post jobs');
    t = await worker.csrf('/jobs/' + id);
    r = await worker.req('POST', `/jobs/${id}/apply`, { _csrf: t, message: 'I can do it' });
    ok(r.status === 303, 'worker opts in');
    r = await worker.req('POST', `/jobs/${id}/apply`, { _csrf: t });
    ok((await worker.req('GET', '/jobs/' + id)).text.includes('Your application'), 'duplicate apply handled, status shown');

    t = await poster.csrf('/jobs/' + id);
    const aid = /accept\/(\d+)/.exec((await poster.req('GET', '/jobs/' + id)).text)[1];
    ok((await worker.req('POST', `/jobs/${id}/accept/${aid}`, { _csrf: t })).status === 403, 'worker cannot accept applications');
    const other = new Client(base); await other.login('greta@workhub.local', 'Poster123!');
    t = await other.csrf('/jobs/new');
    ok((await other.req('POST', `/jobs/${id}/delete`, { _csrf: t })).status === 403, 'other poster cannot delete my job (ownership)');
    t = await poster.csrf('/jobs/' + id);
    await poster.req('POST', `/jobs/${id}/accept/${aid}`, { _csrf: t });
    ok((await poster.req('GET', '/jobs/' + id)).text.includes('Assigned'), 'worker chosen, job assigned');
    await poster.req('POST', `/jobs/${id}/complete`, { _csrf: t });
    const workerMy = (await worker.req('GET', '/my')).text;
    ok(workerMy.includes('€125') && workerMy.includes('€80'), 'worker earnings calculated including seeded completed job (€45 + €80 = €125)');

    t = await admin.csrf('/admin/categories');
    ok((await poster.req('GET', '/admin/categories')).status === 403, 'poster cannot open category admin');
    ok((await admin.req('POST', '/admin/categories', { _csrf: t, name: 'Pet care' })).status === 303, 'admin adds category');
    ok((await admin.req('POST', '/admin/categories', { _csrf: t, name: 'Pet care' })).status === 422, 'duplicate category rejected');
    ok((await admin.req('POST', '/admin/categories/1/delete', { _csrf: t })).status === 409, 'category in use cannot be deleted (RESTRICT)');
    r = await poster.req('POST', '/jobs', {}, multi({ ...good, _csrf: await poster.csrf('/jobs/new'), work_date: '2099-02-30' }));
    ok(r.status === 422 && r.text.includes('valid date'), 'impossible date 30 Feb rejected');
    r = await poster.req('POST', '/jobs', {}, multi({ ...good, _csrf: await poster.csrf('/jobs/new'), title: 'A'.repeat(500), description: 'B'.repeat(5000) }));
    ok(r.status === 422, 'overlong title/description rejected');

    t = await poster.csrf('/jobs/' + id);
    r = await poster.req('GET', `/jobs/${id}/delete`);
    ok(r.text.includes('Yes, delete'), 'delete asks for confirmation');
    await poster.req('POST', `/jobs/${id}/delete`, { _csrf: t });
    ok((await anon.req('GET', '/jobs/' + id)).status === 404, 'job deleted');

    const reg = new Client(base); t = await reg.csrf('/register');
    ok((await reg.req('POST', '/register', { _csrf: t, name: 'Eve', email: 'eve@x.lt', password: 'short', role: 'admin' })).status === 422, 'weak password / admin role self-registration rejected');
    ok((await reg.req('POST', '/register', { _csrf: t, name: 'Eve', email: 'eve@x.lt', password: 'Secret123', role: 'worker' })).status === 303, 'registration works');
    ok((await reg.login('eve@x.lt', 'Secret123')).status === 303, 'new user can log in');
    const lo = await reg.csrf('/jobs'); await reg.req('POST', '/logout', { _csrf: lo });
    ok((await reg.req('GET', '/my')).status === 303, 'after logout protected page redirects');
    ok(!(await anon.req('GET', '/')).text.includes('theme'), 'no theme switch in the menu');

    // Non-sensitive preference cookie (Grid / List view)
    const pref = new Client(base);
    const jobsDefault = await pref.req('GET', '/jobs?q=test');
    ok(jobsDefault.status === 200 && jobsDefault.text.includes('aria-pressed="true">Grid view'), 'default job layout is Grid view');
    ok((await pref.req('POST', '/preferences/view', { view: 'list' })).status === 403, 'view preference POST without CSRF rejected');
    const pt = await pref.csrf('/jobs');
    const badPref = await pref.req('POST', '/preferences/view', { _csrf: pt, view: 'invalid', next: '/jobs' });
    ok(badPref.status === 422 && !pref.cookies.view_mode, 'invalid view preference rejected without setting cookie');
    const setList = await pref.req('POST', '/preferences/view', { _csrf: pt, view: 'list', next: '/jobs?q=test' });
    const vmCookie = setList.setCookies.find(c => c.startsWith('view_mode=')) || '';
    ok(setList.status === 303 && setList.loc === '/jobs?q=test', 'switching view uses PRG redirect back to /jobs?q=test');
    ok(vmCookie.includes('view_mode=list') && vmCookie.includes('Max-Age=2592000') && vmCookie.includes('Path=/') && vmCookie.includes('SameSite=Lax') && !vmCookie.includes('Secure'), 'view_mode cookie has 30d Max-Age, Path=/, SameSite=Lax (no Secure on HTTP)');
    const jobsList = await pref.req('GET', '/jobs?q=test');
    ok(jobsList.text.includes('aria-pressed="true">List view') && jobsList.text.includes('value="list"'), 'List view restored after reload');
    const badNext = await pref.req('POST', '/preferences/view', { _csrf: pt, view: 'grid', next: '//evil.com' });
    ok(badNext.status === 303 && badNext.loc === '/jobs', 'open redirect in next parameter blocked');
    const setHttps = await pref.req('POST', '/preferences/view', { _csrf: pt, view: 'list', next: '/jobs' }, null, { 'x-forwarded-proto': 'https' });
    ok((setHttps.setCookies.find(c => c.startsWith('view_mode=')) || '').includes('; Secure'), 'Secure attribute added when behind HTTPS');
    await pref.req('POST', '/preferences/view', { _csrf: pt, view: 'grid', next: '/jobs' });
    ok((await pref.req('GET', '/jobs')).text.includes('aria-pressed="true">Grid view'), 'switching back to Grid view persists');
    ok(hasFooter((await poster.req('GET', '/my')).text) && hasFooter((await worker.req('GET', '/my')).text) && hasFooter((await admin.req('GET', '/admin')).text) && hasFooter((await admin.req('GET', '/admin/report')).text), 'footer appears on authenticated /my, /admin, and /admin/report pages');

    // Seeded demo data & idempotency check (separate temporary DB)
    const adminPending = (await admin.req('GET', '/admin')).text;
    ok(adminPending.includes('Wash five balcony windows') && adminPending.includes('Mount wall shelves'), 'seeded pending jobs visible in admin approvals');
    const seedTestPath = path.join(os.tmpdir(), 'workhub-seed-' + Date.now() + '.db');
    const sdb = open(seedTestPath);
    seed(sdb);
    seed(sdb);
    const counts = t => sdb.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n;
    const catCoverage = sdb.prepare('SELECT COUNT(DISTINCT category_id) AS n FROM jobs').get().n;
    const statusCoverage = sdb.prepare('SELECT COUNT(DISTINCT status) AS n FROM jobs').get().n;
    const orphanAssigned = sdb.prepare(`SELECT COUNT(*) AS n FROM jobs j WHERE j.status IN ('assigned','completed') AND (j.worker_id IS NULL OR NOT EXISTS (SELECT 1 FROM applications a WHERE a.job_id=j.id AND a.worker_id=j.worker_id AND a.status='accepted'))`).get().n;
    const rejectedWithoutNote = sdb.prepare(`SELECT COUNT(*) AS n FROM jobs WHERE status='rejected' AND (admin_note IS NULL OR length(trim(admin_note))=0)`).get().n;
    ok(counts('users') === 5 && counts('categories') === 5 && counts('jobs') === 11 && counts('applications') === 8, 'idempotent seeding creates 5 users, 5 categories, 11 jobs, 8 applications without duplicates');
    ok(catCoverage === 5 && statusCoverage === 5 && orphanAssigned === 0 && rejectedWithoutNote === 0, 'seeded jobs span all 5 categories and 5 statuses with valid worker_id and admin_note links');
    sdb.close();
    fs.rmSync(seedTestPath, { force: true });

    // T-05 regression tests: category rename/missing IDs, withdraw/complete checks, applicant access & job edit, 413 upload
    const catPageHtml = (await admin.req('GET', '/admin/categories')).text;
    ok(catPageHtml.includes('value="Moving &amp; hauling"') && catPageHtml.includes('value="Pet care"'), 'category rename inputs prefill existing category names');
    t = await poster.csrf('/jobs/new');
    ok((await poster.req('POST', '/admin/categories/1/edit', { _csrf: t, name: 'Nope' })).status === 403, 'poster cannot rename category');
    t = await admin.csrf('/admin/categories');
    ok((await admin.req('POST', '/admin/categories/99999/edit', { _csrf: t, name: 'Ghost' })).status === 404, 'editing nonexistent category returns 404');
    ok((await admin.req('POST', '/admin/categories/99999/delete', { _csrf: t })).status === 404, 'deleting nonexistent category returns 404');
    const petCid = /admin\/categories\/(\d+)\/edit/.exec(catPageHtml.split('Pet care')[1] || '')?.[1];
    ok(petCid && (await admin.req('POST', `/admin/categories/${petCid}/edit`, { _csrf: t, name: 'Pet sitting' })).status === 303 && (await admin.req('GET', '/admin/categories')).text.includes('Pet sitting'), 'admin renames unused category');
    ok((await admin.req('POST', `/admin/categories/${petCid}/delete`, { _csrf: t })).status === 303, 'admin deletes renamed unused category');

    // Withdraw & complete missing / invalid state / unauthorized checks
    const wt = await worker.csrf('/jobs');
    ok((await worker.req('POST', '/jobs/99999/withdraw', { _csrf: wt })).status === 404, 'withdraw on nonexistent job returns 404');
    ok((await worker.req('POST', '/jobs/4/withdraw', { _csrf: wt })).status === 303 && (await worker.req('GET', '/jobs/4')).text.includes('You have not applied'), 'withdraw without application reports error flash');
    ok((await worker.req('POST', '/jobs/10/withdraw', { _csrf: wt })).status === 303 && (await worker.req('GET', '/jobs/10')).text.includes('Only a pending application'), 'withdraw on accepted application is refused without deleting');
    t = await poster.csrf('/jobs/new');
    ok((await poster.req('POST', '/jobs/99999/complete', { _csrf: t })).status === 404, 'complete on nonexistent job returns 404');
    const ot = await other.csrf('/jobs/new');
    ok((await other.req('POST', '/jobs/1/complete', { _csrf: ot })).status === 403, 'other poster cannot complete job');
    ok((await poster.req('POST', '/jobs/1/complete', { _csrf: t })).status === 303 && (await poster.req('GET', '/jobs/1')).text.includes('Only an assigned job'), 'completing non-assigned job is refused');

    // Editing approved job preserves applications & applicant keeps access while pending/rejected
    const ejR = await poster.req('POST', '/jobs', {}, multi({ ...good, _csrf: await poster.csrf('/jobs/new'), title: 'Editable garden job' }));
    const ejId = /\/jobs\/(\d+)/.exec(ejR.loc)[1];
    await admin.req('POST', `/admin/jobs/${ejId}/decide`, { _csrf: await admin.csrf('/admin'), decision: 'approve' });
    await worker.req('POST', `/jobs/${ejId}/apply`, { _csrf: await worker.csrf('/jobs/' + ejId), message: 'Count me in' });
    await poster.req('POST', `/jobs/${ejId}/edit`, {}, multi({ ...good, _csrf: await poster.csrf(`/jobs/${ejId}/edit`), title: 'Edited garden job', amount: '95' }));
    const applicantPendingView = await worker.req('GET', '/jobs/' + ejId);
    const otherWorker = new Client(base); await otherWorker.login('tomas@workhub.local', 'Worker123!');
    ok(applicantPendingView.status === 200 && applicantPendingView.text.includes('Your application') && applicantPendingView.text.includes('Awaiting approval'), 'applicant retains access and sees preserved application after job edit');
    ok((await otherWorker.req('GET', '/jobs/' + ejId)).status === 404 && (await anon.req('GET', '/jobs/' + ejId)).status === 404, 'non-applicants still get 404 on pending edited job');
    await admin.req('POST', `/admin/jobs/${ejId}/decide`, { _csrf: await admin.csrf('/admin'), decision: 'reject', note: 'Needs clearer scope' });
    const applicantRejectedView = await worker.req('GET', '/jobs/' + ejId);
    ok(applicantRejectedView.status === 200 && applicantRejectedView.text.includes('Rejected') && !applicantRejectedView.text.includes('Needs clearer scope'), 'applicant sees rejected status without exposing private poster admin note');
    ok((await poster.req('GET', '/jobs/' + ejId)).text.includes('Needs clearer scope'), 'poster sees rejection admin note');
    await worker.req('POST', `/jobs/${ejId}/withdraw`, { _csrf: await worker.csrf('/jobs/' + ejId) });
    ok((await worker.req('GET', '/jobs/' + ejId)).status === 404, 'after withdrawing from rejected job worker no longer has private access');

    // Large file upload (> 7 MB) returns HTTP 413 cleanly
    const tooLargePng = Buffer.concat([png, Buffer.alloc(7 * 1024 * 1024 + 1024)]);
    const bigRes = await poster.req('POST', '/jobs', {}, multi({ ...good, _csrf: await poster.csrf('/jobs/new') }, [{ name: 'huge.png', data: tooLargePng }]));
    ok(bigRes.status === 413 && bigRes.text.includes('Upload too large'), 'upload exceeding 7 MB returns HTTP 413 cleanly');

    // T-06 expanded regression coverage (Sections A-J)
    // A. Authentication: protected pages, unknown email, duplicate email, invalid fields, session regeneration & invalid sid
    ok((await anon.req('GET', '/my')).status === 303 && (await anon.req('GET', '/jobs/new')).status === 303, 'anonymous user redirected from /my and /jobs/new');
    ok((await bad.login('unknown@workhub.local', 'Wrong123!')).status === 401, 'unknown email login rejected with 401');
    const reg2 = new Client(base); const rt2 = await reg2.csrf('/register');
    ok((await reg2.req('POST', '/register', { _csrf: rt2, name: 'Dup', email: 'poster@workhub.local', password: 'Password1', role: 'worker' })).status === 422, 'duplicate email registration rejected');
    const badReg = await reg2.req('POST', '/register', { _csrf: rt2, name: 'Al', email: 'not-an-email', phone: 'bad!phone', password: 'Password1', role: 'poster' });
    ok(badReg.status === 422 && badReg.text.includes('Enter a valid email') && badReg.text.includes('Use digits'), 'invalid registration email and phone rejected with field errors');
    const sessTest = new Client(base);
    await sessTest.req('GET', '/');
    const sidBefore = sessTest.cookies.sid;
    await sessTest.login('worker@workhub.local', 'Worker123!');
    ok(sidBefore && sessTest.cookies.sid && sessTest.cookies.sid !== sidBefore, 'session ID regenerated on login (fixation protection)');
    const forged = new Client(base); forged.cookies.sid = '0'.repeat(64);
    ok((await forged.req('GET', '/my')).status === 303, 'forged or unknown session ID treated as unauthenticated');

    // B. Role-Based Authorization: poster edit/accept isolation, worker/poster admin blocks, unauthorized POSTs
    ok((await poster.req('GET', '/my')).status === 200 && (await poster.req('GET', `/jobs/${ejId}/edit`)).status === 200, 'poster accesses /my and own job edit page');
    ok((await other.req('GET', `/jobs/${ejId}/edit`)).status === 403 && (await other.req('POST', `/jobs/${ejId}/accept/1`, { _csrf: await other.csrf('/jobs/new') })).status === 403, 'other poster forbidden from editing or accepting another poster job');
    ok((await worker.req('GET', '/admin/report')).status === 403 && (await worker.req('POST', `/admin/jobs/${ejId}/decide`, { _csrf: await worker.csrf('/jobs'), decision: 'approve' })).status === 403, 'worker forbidden from admin report and moderation');
    ok((await poster.req('POST', '/jobs/1/apply', { _csrf: await poster.csrf('/jobs/new'), message: 'Poster apply' })).status === 403, 'poster forbidden from applying to jobs');
    ok((await anon.req('POST', '/jobs', { _csrf: await anon.csrf('/login'), title: 'Anon job' })).status === 303, 'anonymous POST /jobs redirected to login');

    // C. Job Management: nonexistent IDs, assigned job edit block, photo delete
    ok((await anon.req('GET', '/jobs/99999')).status === 404 && (await poster.req('GET', '/jobs/99999/edit')).status === 404 && (await poster.req('GET', '/jobs/99999/delete')).status === 404 && (await poster.req('POST', '/jobs/99999/delete', { _csrf: await poster.csrf('/jobs/new') })).status === 404, 'nonexistent job ID returns 404 across detail, edit, and delete');
    ok((await poster.req('GET', '/jobs/9/edit')).status === 303, 'assigned job cannot be edited (redirects with error)');
    const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(32)]);
    const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(20)]);
    const pJobR = await poster.req('POST', '/jobs', {}, multi({ ...good, _csrf: await poster.csrf('/jobs/new'), title: 'Photo & filter test job', category_id: '2', amount: '62', work_date: new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10) }, [{ name: 'p1.jpg', data: jpg }, { name: 'p2.webp', data: webp }]));
    const pJobId = /\/jobs\/(\d+)/.exec(pJobR.loc)[1];
    ok(pJobR.status === 303 && (await poster.req('GET', '/jobs/' + pJobId)).text.includes('.webp'), 'valid JPG and WEBP uploads accepted and displayed');
    const pEditHtml = (await poster.req('GET', `/jobs/${pJobId}/edit`)).text;
    const pidMatch = /photos\/(\d+)\/delete/.exec(pEditHtml)?.[1];
    ok(pidMatch && (await poster.req('POST', `/jobs/${pJobId}/photos/${pidMatch}/delete`, { _csrf: await poster.csrf(`/jobs/${pJobId}/edit`) })).status === 303, 'poster can remove individual job photo');

    // D. Search & Filters: max pay, date range (from/to), combined criteria, empty aggregate
    const d14 = new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10);
    await admin.req('POST', `/admin/jobs/${pJobId}/decide`, { _csrf: await admin.csrf('/admin'), decision: 'approve' });
    const filtered = await anon.req('GET', `/jobs?cat=2&max=70&from=${d14}&to=${d14}`);
    ok(filtered.status === 200 && filtered.text.includes('Photo &amp; filter test job') && !filtered.text.includes('Deep clean two-bedroom'), 'combined category + max pay + date range filter narrows results accurately');
    const emptySearch = await anon.req('GET', '/jobs?q=NoSuchMatchXYZ&min=999');
    ok(emptySearch.text.includes('<strong>0</strong> jobs found') && emptySearch.text.includes('€0'), 'empty search results render zero aggregate totals safely');

    // E. Applications: withdraw pending, multi-applicant accept/decline, second accept blocked
    await worker.req('POST', `/jobs/${pJobId}/apply`, { _csrf: await worker.csrf('/jobs/' + pJobId), message: 'First try' });
    ok((await worker.req('POST', `/jobs/${pJobId}/withdraw`, { _csrf: await worker.csrf('/jobs/' + pJobId) })).status === 303 && (await worker.req('GET', '/jobs/' + pJobId)).text.includes('Opt in to this job'), 'withdrawing pending application on open job restores opt-in state');
    await worker.req('POST', `/jobs/${pJobId}/apply`, { _csrf: await worker.csrf('/jobs/' + pJobId), message: '<script>alert(1)</script>' });
    await otherWorker.req('POST', `/jobs/${pJobId}/apply`, { _csrf: await otherWorker.csrf('/jobs/' + pJobId), message: 'Tomas ready' });
    const ownerAppsHtml = (await poster.req('GET', '/jobs/' + pJobId)).text;
    ok(ownerAppsHtml.includes('&lt;script&gt;alert(1)&lt;/script&gt;') && !ownerAppsHtml.includes('<script>alert(1)'), 'XSS payload in application message is HTML-escaped');
    const firstAid = /accept\/(\d+)/.exec(ownerAppsHtml)?.[1];
    const secondAid = [...ownerAppsHtml.matchAll(/accept\/(\d+)/g)][1]?.[1];
    const accRes = await poster.req('POST', `/jobs/${pJobId}/accept/${firstAid}`, { _csrf: await poster.csrf('/jobs/' + pJobId) });
    ok(accRes.status === 303 && (await worker.req('GET', '/jobs/' + pJobId)).text.includes('poster@workhub.local') && (await otherWorker.req('GET', '/jobs/' + pJobId)).text.includes('declined'), 'accepting one applicant reveals contact info and declines competing applicant');
    const reAccept = await poster.req('POST', `/jobs/${pJobId}/accept/${secondAid}`, { _csrf: await poster.csrf('/jobs/' + pJobId) });
    ok(reAccept.status === 303 && (await poster.req('GET', '/jobs/' + pJobId)).text.includes('cannot be chosen now'), 'cannot accept a second applicant once job is assigned');

    // F. Categories: invalid short name rejected
    ok((await admin.req('POST', '/admin/categories', { _csrf: await admin.csrf('/admin/categories'), name: 'A' })).status === 422, 'short category name (<2 chars) rejected');

    // G. File Upload Security: >2 MB single file, >3 photos, unauthorized multipart upload
    const over2Mb = Buffer.concat([png, Buffer.alloc(2 * 1024 * 1024 + 50)]);
    const over2Res = await poster.req('POST', '/jobs', {}, multi({ ...good, _csrf: await poster.csrf('/jobs/new') }, [{ name: 'big.png', data: over2Mb }]));
    ok(over2Res.status === 422 && over2Res.text.includes('larger than 2 MB'), 'single photo exceeding 2 MB rejected with 422');
    const fourPhotos = [{ name: '1.png', data: png }, { name: '2.png', data: png }, { name: '3.png', data: png }, { name: '4.png', data: png }];
    const fourRes = await poster.req('POST', '/jobs', {}, multi({ ...good, _csrf: await poster.csrf('/jobs/new') }, fourPhotos));
    ok(fourRes.status === 422 && fourRes.text.includes('at most 3 photos'), 'uploading more than 3 photos rejected with 422');
    const beforeFiles = fs.readdirSync(process.env.UPLOADS_DIR).length;
    const unauthUpload = await worker.req('POST', '/jobs', {}, multi({ ...good, _csrf: await worker.csrf('/jobs') }, [{ name: 'u.png', data: png }]));
    ok(unauthUpload.status === 403 && fs.readdirSync(process.env.UPLOADS_DIR).length === beforeFiles, 'unauthorized worker file upload rejected without saving file');

    // H. Security: SQL injection, wrong CSRF token, security headers
    ok((await bad.login("' OR 1=1 --", 'anything')).status === 401, 'SQL injection payload in login email safely rejected');
    const sqliSearch = await anon.req('GET', "/jobs?q=' OR 1=1 --&cat=1' OR '1'='1");
    ok(sqliSearch.status === 200 && sqliSearch.text.includes('<strong>0</strong> jobs found'), 'SQL injection payloads in search query handled safely as literal/ignored filters');
    ok((await poster.req('POST', '/jobs', { _csrf: 'badtoken' })).status === 403, 'invalid CSRF token rejected with 403');
    const secPage = await anon.req('GET', '/');
    const secCss = await anon.req('GET', '/css/styles.css');
    ok(secPage.headers.get('x-content-type-options') === 'nosniff' && secPage.headers.get('x-frame-options') === 'DENY' && secPage.headers.get('referrer-policy') === 'same-origin' && (secPage.headers.get('content-security-policy') || '').includes("default-src 'self'") && secCss.headers.get('x-content-type-options') === 'nosniff', 'security headers and CSP set on HTML and static CSS');

    // I. Reports & Calculations: dashboard stats, poster spend, worker upcoming pay, print report
    const posterDash = (await poster.req('GET', '/my')).text;
    const workerDash = (await worker.req('GET', '/my')).text;
    ok(posterDash.includes('Paid out for completed jobs: <strong>€45</strong>') && workerDash.includes('Earned from completed jobs: <strong>€45</strong>') && workerDash.includes('Upcoming (assigned) jobs: <strong>€62</strong>'), 'poster completed spend and worker earned/upcoming pay calculated accurately');
    const rep = await admin.req('GET', '/admin/report');
    ok(rep.status === 200 && rep.text.includes('data-print') && rep.text.includes('Jobs by status') && secCss.text.includes('@media print'), 'print-friendly admin report and print stylesheet rules present');
    const emptyDbPath = path.join(os.tmpdir(), 'workhub-empty-' + Date.now() + '.db');
    const { DatabaseSync } = require('node:sqlite');
    const edb = new DatabaseSync(emptyDbPath);
    edb.exec(fs.readFileSync(path.join(__dirname, '..', 'database', 'schema.sql'), 'utf8'));
    const emptyAgg = edb.prepare(`SELECT COUNT(*) AS n, COALESCE(SUM(amount),0) AS total, COALESCE(AVG(amount),0) AS avg FROM jobs WHERE status='approved'`).get();
    ok(emptyAgg.n === 0 && emptyAgg.total === 0 && emptyAgg.avg === 0, 'empty jobs table returns zeroed aggregate calculations without NULL/NaN');
    edb.close(); fs.rmSync(emptyDbPath, { force: true });

    // Clean up temporary test jobs created in T-06 block
    await poster.req('POST', `/jobs/${pJobId}/delete`, { _csrf: await poster.csrf(`/jobs/${pJobId}/delete`) });
    await poster.req('POST', `/jobs/${ejId}/delete`, { _csrf: await poster.csrf(`/jobs/${ejId}/delete`) });
  } catch (e) { console.error(e); fail++; }
  console.log(`\n${pass} passed, ${fail} failed`);
  await new Promise(resolve => { server.closeAllConnections?.(); server.close(resolve); });
  fs.rmSync(process.env.UPLOADS_DIR, { recursive: true, force: true });
  fs.rmSync(process.env.DB_FILE, { force: true });
  process.exit(fail ? 1 : 0);
});
