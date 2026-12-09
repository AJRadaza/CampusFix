import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import sharp from 'sharp';
import { readdir, readFile } from 'node:fs/promises';
import { app } from '../src/app.js';
import { pool } from '../src/config/database.js';
import { demoAccountIds, demoReportIds } from '../src/services/assistant.js';
if (!process.env.DB_NAME?.startsWith('campusfix_test_'))
  throw new Error('Tests must run in an isolated test database through npm test.');
const sessions = {};
let catalog,
  reportId,
  version = 1,
  outsider;
const auth = (role) => ({ Authorization: `Bearer ${sessions[role].token}` });
const payload = () => ({
  title: 'Leaking faucet at the maintenance desk',
  description: 'The faucet continues to drip after closing the handle completely.',
  categoryId: 'civil-sanitary',
  locationId: catalog.locations[0].id,
});
before(async () => {
  for (const role of ['reporter', 'coordinator', 'maintenance']) {
    const result = await request(app)
      .post('/api/auth/login')
      .send({ email: `${role}@campusfix.test`, password: process.env.DEMO_PASSWORD });
    assert.equal(result.status, 200, JSON.stringify(result.body));
    sessions[role] = result.body;
  }
  catalog = (await request(app).get('/api/catalog').set(auth('reporter'))).body;
  const result = await request(app)
    .post('/api/auth/register')
    .send({
      name: 'Other Test Reporter',
      email: `other-${Date.now()}@example.test`,
      password: process.env.DEMO_PASSWORD,
      consent: true,
    });
  assert.equal(result.status, 201);
  outsider = result.body;
});
after(async () => {
  await pool.end();
});
test('database-backed health is available', async () => {
  const r = await request(app).get('/api/health');
  assert.equal(r.status, 200);
  assert.equal(r.body.database, 'connected');
});
test('anonymous requests cannot read report data', async () => {
  const r = await request(app).get('/api/reports');
  assert.equal(r.status, 401);
});
test('login uses a neutral error for wrong credentials', async () => {
  const r = await request(app)
    .post('/api/auth/login')
    .send({ email: 'reporter@campusfix.test', password: 'incorrect' });
  assert.equal(r.status, 401);
  assert.equal(r.body.message, 'Email or password is incorrect.');
});
test('registration rejects an injected privileged role', async () => {
  const r = await request(app).post('/api/auth/register').send({
    name: 'Fake Admin',
    email: 'admin-attack@example.test',
    password: process.env.DEMO_PASSWORD,
    consent: true,
    role: 'coordinator',
  });
  assert.equal(r.status, 400);
});
test('server rejects invalid report input', async () => {
  const r = await request(app).post('/api/reports').set(auth('reporter')).send({ title: '' });
  assert.equal(r.status, 400);
});
test('reporter cannot impersonate someone through assisted reporting', async () => {
  const r = await request(app)
    .post('/api/reports')
    .set(auth('reporter'))
    .send({ ...payload(), assisted: true, reporterId: outsider.user.id });
  assert.equal(r.status, 403);
});
test('report creation atomically persists history, notifications, and audit entry', async () => {
  const r = await request(app).post('/api/reports').set(auth('reporter')).send(payload());
  assert.equal(r.status, 201, JSON.stringify(r.body));
  reportId = r.body.id;
  const detail = await request(app).get(`/api/reports/${reportId}`).set(auth('reporter'));
  assert.equal(detail.body.report.status, 'Submitted');
  assert.equal(detail.body.history.length, 1);
  const [[{ count }]] = await pool.execute(
    'SELECT COUNT(*) AS count FROM notifications WHERE report_id=?',
    [reportId],
  );
  assert.equal(count, 2);
  const [[{ actions }]] = await pool.execute(
    "SELECT COUNT(*) AS actions FROM audit_logs WHERE entity_id=? AND action='report.create'",
    [reportId],
  );
  assert.equal(actions, 1);
});
test('ownership and assignment restrictions are enforced on server', async () => {
  for (const headers of [{ Authorization: `Bearer ${outsider.token}` }, auth('maintenance')]) {
    const r = await request(app).get(`/api/reports/${reportId}`).set(headers);
    assert.equal(r.status, 404);
  }
  const r = await request(app).get('/api/audit').set(auth('reporter'));
  assert.equal(r.status, 403);
});
test('assistant scopes lookups before calling Gemini and sends only demo workflow facts', async (t) => {
  const provider = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({
      candidates: [
        {
          finishReason: 'STOP',
          content: {
            parts: [
              {
                text: JSON.stringify({
                  explanation: 'A coordinator has yet to start reviewing your report.',
                }),
              },
            ],
          },
        },
      ],
    }),
  );
  demoAccountIds.add(sessions.reporter.user.id);
  demoReportIds.add(reportId);
  t.after(() => {
    demoAccountIds.clear();
    demoReportIds.clear();
  });
  const ask = (headers, extra = {}) =>
    request(app)
      .post('/api/assistant')
      .set(headers)
      .send({ question: 'status', reportId, ...extra });
  assert.equal((await ask({})).status, 401);
  const other = { Authorization: `Bearer ${outsider.token}` };
  assert.equal((await ask(other)).status, 404);
  assert.equal((await ask(auth('maintenance'))).status, 404);
  assert.equal(
    (await ask(auth('reporter'), { text: 'This field must stay out of the provider request.' }))
      .status,
    400,
  );
  const list = await request(app).get('/api/assistant').query({ reportId }).set(other);
  assert.deepEqual(list.body.reports, []);
  assert.equal(provider.mock.callCount(), 0);

  const coordinator = await ask(auth('coordinator'));
  assert.equal(coordinator.body.source, 'campusfix');
  assert.equal(provider.mock.callCount(), 0);
  const report = await ask(auth('reporter'));
  assert.equal(report.body.source, 'gemini');
  assert.equal(report.body.facts.status, 'Submitted');
  assert.equal(report.body.facts.id, reportId);
  assert.equal(provider.mock.callCount(), 1);
  const [url, options] = provider.mock.calls[0].arguments;
  assert.match(url, /^https:\/\/generativelanguage\.googleapis\.com\//);
  const body = JSON.parse(options.body);
  assert.deepEqual(JSON.parse(body.contents[0].parts[0].text), {
    question: 'status',
    status: 'Submitted',
    meaning: 'Your report is waiting for a coordinator to review it.',
    allowedActions: ['Cancelled'],
  });
  assert.equal(body.tools, undefined);
  assert.ok(!options.body.includes(report.body.facts.reference));
  assert.ok(!options.body.includes(sessions.reporter.user.id));

  provider.mock.mockImplementation(async () => Response.json({}, { status: 429 }));
  const fallback = await ask(auth('reporter'));
  assert.equal(fallback.body.source, 'campusfix');
  assert.equal(fallback.body.facts.status, 'Submitted');
  const summary = await request(app)
    .post('/api/assistant')
    .set(auth('reporter'))
    .send({ question: 'summary' });
  assert.equal(summary.body.source, 'campusfix');
  assert.equal(summary.body.facts.total, 7);
  assert.deepEqual(summary.body.facts.counts[0], { status: 'Submitted', count: 2 });
  assert.equal(summary.body.facts.awaitingReview, 3);
  assert.equal(provider.mock.callCount(), 2);
});
test('report can be edited before review', async () => {
  const r = await request(app)
    .patch(`/api/reports/${reportId}`)
    .set(auth('reporter'))
    .send({ ...payload(), title: 'Leaking faucet beside the workshop', version });
  assert.equal(r.status, 200);
  version++;
});
test('stale edits are rejected without overwriting newer data', async () => {
  const r = await request(app)
    .patch(`/api/reports/${reportId}`)
    .set(auth('reporter'))
    .send({ ...payload(), version: 1 });
  assert.equal(r.status, 409);
});
test('reporter cannot self-approve or assign a report', async () => {
  const r = await request(app)
    .post(`/api/reports/${reportId}/transitions`)
    .set(auth('reporter'))
    .send({
      status: 'Assigned',
      note: 'Trying an invalid assignment.',
      assigneeId: sessions.maintenance.user.id,
      version,
    });
  assert.equal(r.status, 409);
});
test('full workflow includes correction, assignment, repair, verification and QR lookup', async () => {
  const move = async (role, status, extra = {}) => {
    const r = await request(app)
      .post(`/api/reports/${reportId}/transitions`)
      .set(auth(role))
      .send({ status, note: `Test maintenance update: ${status}.`, version, ...extra });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    version++;
  };
  await move('coordinator', 'Under Review');
  await move('coordinator', 'Needs Information');
  await move('reporter', 'Submitted');
  await move('coordinator', 'Under Review');
  await move('coordinator', 'Assigned', {
    assigneeId: sessions.maintenance.user.id,
    priority: 'High',
  });
  const access = await request(app).get(`/api/reports/${reportId}`).set(auth('maintenance'));
  assert.equal(access.status, 200);
  await move('maintenance', 'In Progress');
  await move('maintenance', 'Resolved');
  const premature = await request(app).get(`/api/verify/${reportId}`);
  assert.equal(premature.status, 404);
  const forbidden = await request(app)
    .post(`/api/reports/${reportId}/transitions`)
    .set(auth('maintenance'))
    .send({ status: 'Closed', note: 'Not allowed to verify.', version });
  assert.equal(forbidden.status, 409);
  await move('coordinator', 'Closed');
  const verified = await request(app).get(`/api/verify/${reportId}`);
  assert.equal(verified.status, 200);
  assert.equal(verified.body.record.status, 'Closed');
  assert.equal(verified.body.record.reporter_name, undefined);
  assert.equal(verified.body.record.description, undefined);
  const detail = await request(app).get(`/api/reports/${reportId}`).set(auth('reporter'));
  assert.equal(detail.body.history.length, 9);
});
test('assigned maintenance can post private progress photos with optional captions', async () => {
  const png = await sharp({
    create: { width: 8, height: 6, channels: 3, background: '#298451' },
  })
    .png()
    .toBuffer();
  const photo = `data:image/png;base64,${png.toString('base64')}`;
  const created = await request(app).post('/api/reports').set(auth('reporter')).send(payload());
  assert.equal(created.status, 201);
  const id = created.body.id;
  let revision = 1;
  const update = (role, status, fields = {}) =>
    request(app)
      .post(`/api/reports/${id}/transitions`)
      .set(auth(role))
      .send({ status, version: revision, ...fields });
  const move = async (role, status, fields) => {
    const result = await update(role, status, fields);
    assert.equal(result.status, 200, JSON.stringify(result.body));
    revision++;
    return result.body;
  };
  await move('coordinator', 'Under Review', { note: 'Ready for maintenance.' });
  await move('coordinator', 'Assigned', {
    assigneeId: sessions.maintenance.user.id,
    note: 'Assign the fixture to maintenance.',
  });
  assert.equal((await update('maintenance', 'In Progress', { photo })).status, 409);
  await move('maintenance', 'In Progress', { note: 'The work has started.' });
  assert.equal((await update('reporter', 'In Progress', { photo })).status, 403);
  assert.equal((await update('coordinator', 'In Progress', { photo })).status, 403);
  assert.equal((await update('maintenance', 'Resolved', { photo })).status, 403);
  assert.equal(
    (await update('maintenance', 'In Progress', { photo: 'data:image/png;base64,aW52YWxpZA==' }))
      .status,
    400,
  );
  assert.equal((await update('maintenance', 'In Progress')).status, 400);
  const result = await move('maintenance', 'In Progress', { photo });
  assert.equal(result.message, 'Progress photo added.');
  assert.equal(
    (await update('maintenance', 'In Progress', { photo, version: revision - 1 })).status,
    409,
  );
  await move('maintenance', 'In Progress', { photo, note: 'Fixed the connection.' });
  await move('maintenance', 'Resolved', { note: 'Completed the repair.' });
  assert.equal((await update('maintenance', 'In Progress', { photo })).status, 409);

  const detail = await request(app).get(`/api/reports/${id}`).set(auth('reporter'));
  assert.equal(detail.body.report.status, 'Resolved');
  const events = detail.body.history.filter((event) => event.has_photo);
  assert.equal(events.length, 2);
  assert.deepEqual(
    events.map((event) => event.note),
    ['Progress photo added.', 'Fixed the connection.'],
  );
  assert.equal(events[0].to_status, 'In Progress');
  assert.equal(events[0].image_data, undefined);
  const path = `/api/reports/${id}/history/${events[0].id}/photo`;
  for (const role of ['reporter', 'maintenance', 'coordinator']) {
    const image = await request(app).get(path).set(auth(role));
    assert.equal(image.status, 200);
    assert.match(image.headers['content-type'], /image\/jpeg/);
    assert.equal(image.headers['cache-control'], 'no-store');
    assert.equal((await sharp(image.body).metadata()).format, 'jpeg');
  }
  assert.equal((await request(app).get(path)).status, 401);
  assert.equal(
    (
      await request(app)
        .get(path)
        .set({ Authorization: `Bearer ${outsider.token}` })
    ).status,
    404,
  );
  assert.equal(
    (
      await request(app)
        .get(`/api/reports/${reportId}/history/${events[0].id}/photo`)
        .set(auth('coordinator'))
    ).status,
    404,
  );
  const [[{ count }]] = await pool.execute(
    "SELECT COUNT(*) AS count FROM notifications WHERE user_id=? AND report_id=? AND message LIKE '%Progress photo added.%'",
    [sessions.reporter.user.id, id],
  );
  assert.equal(count, 2);
  await assert.rejects(
    pool.execute('DELETE FROM report_progress_photos WHERE event_id=?', [events[0].id]),
    { code: 'ER_TABLEACCESS_DENIED_ERROR' },
  );
});
test('closed requests cannot be cancelled or edited', async () => {
  const r = await request(app)
    .post(`/api/reports/${reportId}/transitions`)
    .set(auth('reporter'))
    .send({ status: 'Cancelled', note: 'Cancel after closure.', version });
  assert.equal(r.status, 409);
});
test('cancellation is supported for a new report', async () => {
  const created = await request(app).post('/api/reports').set(auth('reporter')).send(payload());
  const r = await request(app)
    .post(`/api/reports/${created.body.id}/transitions`)
    .set(auth('reporter'))
    .send({ status: 'Cancelled', note: 'Reported twice by mistake.', version: 1 });
  assert.equal(r.status, 200);
});
test('coordinator can submit an assisted report with an audit trail', async () => {
  const r = await request(app)
    .post('/api/reports')
    .set(auth('coordinator'))
    .send({ ...payload(), assisted: true, reporterId: outsider.user.id });
  assert.equal(r.status, 201);
  const [[row]] = await pool.execute(
    'SELECT assisted,created_by,reporter_id FROM reports WHERE id=?',
    [r.body.id],
  );
  assert.equal(row.assisted, 1);
  assert.equal(row.created_by, sessions.coordinator.user.id);
  assert.equal(row.reporter_id, outsider.user.id);
});
test('photo is validated, re-encoded and protected by report ownership', async () => {
  const image = await sharp({
    create: { width: 20, height: 20, channels: 3, background: '#aaccee' },
  })
    .png()
    .toBuffer();
  const r = await request(app)
    .post('/api/reports')
    .set(auth('reporter'))
    .send({ ...payload(), photo: `data:image/png;base64,${image.toString('base64')}` });
  assert.equal(r.status, 201);
  const photo = await request(app).get(`/api/reports/${r.body.id}/photo`).set(auth('reporter'));
  assert.equal(photo.status, 200);
  assert.match(photo.headers['content-type'], /image\/jpeg/);
  const denied = await request(app)
    .get(`/api/reports/${r.body.id}/photo`)
    .set({ Authorization: `Bearer ${outsider.token}` });
  assert.equal(denied.status, 404);
  const invalid = await request(app)
    .post('/api/reports')
    .set(auth('reporter'))
    .send({ ...payload(), photo: 'data:image/png;base64,aW52YWxpZA==' });
  assert.equal(invalid.status, 400);
});
test('search treats SQL injection as data', async () => {
  const r = await request(app)
    .get('/api/reports')
    .query({ search: "' OR 1=1 --" })
    .set(auth('reporter'));
  assert.equal(r.status, 200);
  assert.equal(r.body.total, 0);
});
test('summary, CSV export and audit are available to coordinator', async () => {
  const r = await request(app).get('/api/summary').set(auth('coordinator'));
  assert.equal(r.status, 200);
  assert.ok(r.body.counts.length);
  const filtered = await request(app)
    .get('/api/reports')
    .query({ status: 'Active work' })
    .set(auth('coordinator'));
  assert.equal(filtered.status, 200);
  assert.ok(
    filtered.body.reports.every((report) => ['Assigned', 'In Progress'].includes(report.status)),
  );
  const csv = await request(app).get('/api/export').set(auth('coordinator'));
  assert.equal(csv.status, 200);
  assert.match(csv.text, /reference,title,category/);
  const audit = await request(app).get('/api/audit').set(auth('coordinator'));
  assert.equal(audit.status, 200);
  assert.ok(audit.body.entries.length);
  const denied = await request(app).get('/api/export').set(auth('maintenance'));
  assert.equal(denied.status, 403);
});
test('notifications cannot be read across accounts', async () => {
  const result = await request(app)
    .get('/api/notifications')
    .set({ Authorization: `Bearer ${outsider.token}` });
  assert.ok(result.body.notifications.every((n) => n.user_id === outsider.user.id));
  const read = await request(app)
    .patch('/api/notifications/read')
    .set({ Authorization: `Bearer ${outsider.token}` });
  assert.equal(read.status, 204);
});
test('least-privilege account cannot modify audit entries or schema', async () => {
  await assert.rejects(pool.query('DELETE FROM audit_logs'));
  await assert.rejects(pool.query('CREATE TABLE unauthorized (id INT)'));
});
test('password reset tokens are single-use and revoke existing sessions', async () => {
  const mailDir = new URL('../../.local/mail/', import.meta.url);
  const before = new Set(await readdir(mailDir).catch(() => []));
  const requested = await request(app)
    .post('/api/auth/forgot-password')
    .send({ email: outsider.user.email });
  assert.equal(requested.status, 200);
  const files = (await readdir(mailDir)).filter((name) => !before.has(name));
  const message = await readFile(new URL(files[0], mailDir), 'utf8');
  const token = message.match(/token=([a-f0-9]{64})/)[1];
  const reset = await request(app)
    .post('/api/auth/reset-password')
    .send({ token, password: process.env.DEMO_PASSWORD });
  assert.equal(reset.status, 200);
  const revoked = await request(app)
    .get('/api/auth/me')
    .set({ Authorization: `Bearer ${outsider.token}` });
  assert.equal(revoked.status, 401);
  const reuse = await request(app)
    .post('/api/auth/reset-password')
    .send({ token, password: process.env.DEMO_PASSWORD });
  assert.equal(reuse.status, 400);
});
test('mail provider failure removes the reset grant and keeps a neutral response', async (t) => {
  for (const [key, value] of Object.entries({
    MAIL_PROVIDER: 'brevo',
    BREVO_API_KEY: 'isolated-test-key',
    MAIL_FROM: 'sender@example.test',
  })) {
    const previous = process.env[key];
    process.env[key] = value;
    t.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
  }
  const delivery = t.mock.method(
    globalThis,
    'fetch',
    async () => new Response('Unavailable', { status: 503 }),
  );
  const response = await request(app)
    .post('/api/auth/forgot-password')
    .send({ email: outsider.user.email });
  assert.equal(response.status, 200);
  assert(response.body.message.startsWith('If an active account matches'));
  const [[row]] = await pool.execute(
    'SELECT COUNT(*) AS count FROM password_resets WHERE user_id=? AND used_at IS NULL',
    [outsider.user.id],
  );
  assert.equal(row.count, 0);
  assert.equal(delivery.mock.callCount(), 1);
});
test('timestamps round-trip in UTC regardless of the server system zone', async () => {
  const row = await request(app).get(`/api/reports/${reportId}`).set(auth('coordinator'));
  const created = new Date(row.body.report.created_at.replace(' ', 'T') + 'Z');
  assert.ok(Math.abs(Date.now() - created.getTime()) < 60000);
});
test('coordinators can change staff roles with session revocation and assignment protection', async () => {
  const email = 'role-management@example.test';
  const password = process.env.DEMO_PASSWORD;
  const registered = await request(app).post('/api/auth/register').send({
    name: 'Fictional Role Test',
    email,
    password,
    consent: true,
  });
  assert.equal(registered.status, 201);
  const target = registered.body.user;
  const path = `/api/staff/accounts/${target.id}/role`;
  const lookup = (role, value) =>
    request(app).post('/api/staff/accounts/lookup').set(auth(role)).send({ email: value });
  const patch = (role, expectedRole, headers = auth('coordinator'), endpoint = path) =>
    request(app).patch(endpoint).set(headers).send({ role, expectedRole });

  assert.equal((await lookup('reporter', email)).status, 403);
  assert.equal((await lookup('maintenance', email)).status, 403);
  assert.equal((await lookup('coordinator', 'coordinator@campusfix.test')).status, 404);
  const found = await lookup('coordinator', email.toUpperCase());
  assert.deepEqual(found.body.account, {
    id: target.id,
    name: target.name,
    email,
    role: 'reporter',
  });
  assert.equal((await patch('maintenance', 'reporter', auth('reporter'))).status, 403);
  assert.equal((await patch('coordinator', 'reporter')).status, 400);
  assert.equal(
    (
      await patch(
        'maintenance',
        'reporter',
        auth('coordinator'),
        `/api/staff/accounts/${sessions.coordinator.user.id}/role`,
      )
    ).status,
    403,
  );

  const promoted = await patch('maintenance', 'reporter');
  assert.equal(promoted.status, 200);
  assert.equal(promoted.body.account.role, 'maintenance');
  assert.equal((await patch('maintenance', 'reporter')).status, 409);
  const oldAuth = { Authorization: `Bearer ${registered.body.token}` };
  assert.equal((await request(app).get('/api/auth/me').set(oldAuth)).status, 401);
  const login = await request(app).post('/api/auth/login').send({ email, password });
  assert.equal(login.body.user.role, 'maintenance');
  const freshAuth = { Authorization: `Bearer ${login.body.token}` };
  assert.equal((await patch('reporter', 'maintenance', freshAuth)).status, 403);

  const report = await request(app).post('/api/reports').set(auth('reporter')).send(payload());
  assert.equal(report.status, 201);
  const transition = (status, version, extra = {}) =>
    request(app)
      .post(`/api/reports/${report.body.id}/transitions`)
      .set(auth('coordinator'))
      .send({ status, version, note: 'Fictional assignment check.', ...extra });
  assert.equal((await transition('Under Review', 1)).status, 200);
  assert.equal((await transition('Assigned', 2, { assigneeId: target.id })).status, 200);
  assert.equal((await patch('reporter', 'maintenance')).status, 409);
  assert.equal(
    (await transition('Assigned', 3, { assigneeId: sessions.maintenance.user.id })).status,
    200,
  );
  const demoted = await patch('reporter', 'maintenance');
  assert.equal(demoted.body.account.role, 'reporter');
  assert.equal((await request(app).get('/api/auth/me').set(freshAuth)).status, 401);
  const [[{ count }]] = await pool.execute(
    "SELECT COUNT(*) AS count FROM audit_logs WHERE action='user.role_changed' AND actor_id=? AND entity_id=?",
    [sessions.coordinator.user.id, target.id],
  );
  assert.equal(count, 2);
});
test('accounts can replace and remove only their own private profile picture', async () => {
  const path = '/api/auth/avatar';
  const first = await sharp({
    create: { width: 512, height: 256, channels: 3, background: '#377350' },
  })
    .withMetadata({ orientation: 6 })
    .jpeg()
    .toBuffer();
  const second = await sharp({
    create: { width: 12, height: 12, channels: 3, background: '#754d89' },
  })
    .png()
    .toBuffer();
  const firstPhoto = `data:image/jpeg;base64,${first.toString('base64')}`;
  const secondPhoto = `data:image/png;base64,${second.toString('base64')}`;
  const save = (photo, extra = {}, headers = auth('reporter')) =>
    request(app)
      .patch(path)
      .set(headers)
      .send({ photo, ...extra });
  assert.equal((await request(app).get(path)).status, 401);
  assert.equal((await save(firstPhoto, {}, {})).status, 401);
  assert.equal((await request(app).get(path).set(auth('reporter'))).status, 204);
  assert.equal((await save(firstPhoto, { userId: sessions.maintenance.user.id })).status, 400);
  assert.equal((await save(firstPhoto)).status, 204);
  const served = await request(app).get(path).set(auth('reporter'));
  assert.equal(served.status, 200);
  assert.match(served.headers['content-type'], /^image\/jpeg/);
  assert.equal(served.headers['cache-control'], 'no-store');
  const metadata = await sharp(served.body).metadata();
  assert.equal(metadata.width, 128);
  assert.equal(metadata.height, 256);
  assert.equal(metadata.exif, undefined);
  assert.equal((await request(app).get(path).set(auth('maintenance'))).status, 204);
  assert.equal((await save('data:image/png;base64,aW52YWxpZA==')).status, 400);
  assert.deepEqual((await request(app).get(path).set(auth('reporter'))).body, served.body);
  assert.equal((await save(secondPhoto)).status, 204);
  const replacement = await request(app).get(path).set(auth('reporter'));
  assert.equal((await sharp(replacement.body).metadata()).width, 12);
  assert.equal((await save(null)).status, 204);
  assert.equal((await request(app).get(path).set(auth('reporter'))).status, 204);
  const [[{ count }]] = await pool.execute(
    "SELECT COUNT(*) AS count FROM audit_logs WHERE entity_id=? AND action IN ('user.avatar_saved','user.avatar_removed')",
    [sessions.reporter.user.id],
  );
  assert.equal(count, 3);
});
test('logout revokes the bearer token immediately', async () => {
  const r = await request(app).post('/api/auth/logout').set(auth('reporter'));
  assert.equal(r.status, 204);
  const me = await request(app).get('/api/auth/me').set(auth('reporter'));
  assert.equal(me.status, 401);
});
