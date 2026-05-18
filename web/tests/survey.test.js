// Phase A2 — onboarding survey.
//
// Coverage:
//   • Schema CHECK constraints reject invalid values (age, life_stage,
//     income_source, income_monthly, stressors XOR completed)
//   • Helper functions: getUserSurvey null vs row; upsertSurveyField
//     creates / updates / clears skipped_at; markComplete sets
//     completed_at + clears skipped_at; markSkipped sets skipped_at;
//     deleteSurvey hard-deletes
//   • Middleware: 4 user states (no row / skipped / completed / partial)
//   • Routes: unauthed redirect, completed redirect, skip-all flow,
//     resume jumps to first unanswered, un-skip transition
//
// Run from web/:
//   node --test --test-timeout=30000 tests/survey.test.js

require('dotenv').config();

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const http = require('node:http');
const bcrypt = require('bcrypt');
const express = require('express');
const session = require('express-session');
const PgSession = require('connect-pg-simple')(session);
const { pool } = require('../db');
const {
  getUserSurvey, upsertSurveyField, markComplete, markSkipped,
  deleteSurvey, firstUnansweredStep,
} = require('../lib/survey');

const SUFFIX = '-' + Date.now() + '-srv';
const FAKE_INVITE = 'SRV-TEST-' + Date.now().toString(36).toUpperCase();
const PASSWORD = 'survey-test-pwd';

let server;
let baseUrl;
const createdEmails = [];

async function makeUser(tag) {
  const email = `srv${SUFFIX}-${tag}@example.com`.toLowerCase();
  createdEmails.push(email);
  const hash = await bcrypt.hash(PASSWORD, 4);
  const { rows } = await pool.query(
    `INSERT INTO users (email, password_hash, invite_code_used, email_verified_at, privacy_policy_agreed_at)
     VALUES ($1, $2, $3, NOW(), NOW()) RETURNING id`,
    [email, hash, FAKE_INVITE]
  );
  return { id: rows[0].id, email };
}

async function login(email) {
  const body = `email=${encodeURIComponent(email)}&password=${encodeURIComponent(PASSWORD)}`;
  return new Promise((resolve, reject) => {
    const req = http.request(baseUrl + '/login', {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        'content-length': Buffer.byteLength(body),
      },
    }, (res) => {
      const setCookie = res.headers['set-cookie'] || [];
      const sid = setCookie.map((c) => c.split(';')[0])
                            .filter((c) => c.startsWith('moneymind.sid='))
                            .join('; ');
      res.resume();
      res.on('end', () => resolve({ status: res.statusCode, cookie: sid }));
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

function request(method, p, { cookie, body, accept } = {}) {
  return new Promise((resolve, reject) => {
    const headers = { accept: accept || 'text/html' };
    if (cookie) headers.cookie = cookie;
    let bodyStr = null;
    if (body && typeof body === 'object') {
      bodyStr = Object.entries(body)
        .flatMap(([k, v]) => Array.isArray(v) ? v.map((x) => [k, x]) : [[k, v]])
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
      headers['content-type'] = 'application/x-www-form-urlencoded';
      headers['content-length'] = Buffer.byteLength(bodyStr);
    }
    const req = http.request(baseUrl + p, { method, headers }, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: data }));
    });
    req.on('error', reject);
    if (bodyStr) req.write(bodyStr);
    req.end();
  });
}

before(async () => {
  await pool.query(`INSERT INTO invite_codes (code) VALUES ($1) ON CONFLICT DO NOTHING`, [FAKE_INVITE]);

  const authRoutes              = require('../routes/auth');
  const onboardingRoutes        = require('../routes/onboarding');
  const dashboardRoutes         = require('../routes/dashboard');
  const privacyRoutes           = require('../routes/privacy');
  const { enforceIdleTimeout }  = require('../middleware/idle-timeout');
  const { surveyCheck }         = require('../middleware/survey-check');
  const { render404, render500 } = require('../lib/render-error');

  const app = express();
  app.set('views', path.join(__dirname, '..', 'views'));
  app.set('view engine', 'ejs');
  app.use(express.urlencoded({ extended: false, limit: '32kb' }));
  app.use(
    session({
      name: 'moneymind.sid',
      store: new PgSession({ pool, tableName: 'session', createTableIfMissing: false }),
      secret: process.env.SESSION_SECRET,
      resave: false,
      saveUninitialized: false,
      rolling: true,
      cookie: { path: '/', httpOnly: true, sameSite: 'lax', secure: false, maxAge: 12 * 3600 * 1000 },
    })
  );
  app.use(enforceIdleTimeout);
  app.use(authRoutes);
  app.use(privacyRoutes);
  app.use(onboardingRoutes);
  app.use(surveyCheck);
  app.use(dashboardRoutes);
  app.use((req, res) => render404(req, res));
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, _next) => render500(req, res, err));

  await new Promise((resolve) => {
    server = app.listen(0, () => {
      baseUrl = 'http://127.0.0.1:' + server.address().port;
      resolve();
    });
  });
});

after(async () => {
  if (server) await new Promise((r) => server.close(r));
  if (createdEmails.length) {
    await pool.query(`DELETE FROM users WHERE email = ANY($1::text[])`, [createdEmails]);
  }
  await pool.query(`DELETE FROM invite_codes WHERE code = $1`, [FAKE_INVITE]);
  await pool.end();
});

// ── Schema CHECK constraints ──────────────────────────────────────────

test('schema rejects age outside 13..120', async () => {
  const u = await makeUser('age');
  await assert.rejects(
    pool.query('INSERT INTO survey_responses (user_id, age) VALUES ($1, $2)', [u.id, 12]),
    /age_check/
  );
  await assert.rejects(
    pool.query('INSERT INTO survey_responses (user_id, age) VALUES ($1, $2)', [u.id, 200]),
    /age_check/
  );
});

test('schema rejects unknown life_stage / income_source / housing_situation / employer_benefits', async () => {
  const u = await makeUser('enum');
  await assert.rejects(
    pool.query('INSERT INTO survey_responses (user_id, life_stage) VALUES ($1, $2)', [u.id, 'retired']),
    /life_stage_check/
  );
  await assert.rejects(
    pool.query('INSERT INTO survey_responses (user_id, income_source) VALUES ($1, $2)', [u.id, 'lottery']),
    /income_source_check/
  );
  await assert.rejects(
    pool.query('INSERT INTO survey_responses (user_id, housing_situation) VALUES ($1, $2)', [u.id, 'cave']),
    /housing_situation_check/
  );
  await assert.rejects(
    pool.query('INSERT INTO survey_responses (user_id, employer_benefits) VALUES ($1, $2)', [u.id, 'maybe']),
    /employer_benefits_check/
  );
});

test('schema XOR: cannot have both skipped_at and completed_at set', async () => {
  const u = await makeUser('xor');
  await assert.rejects(
    pool.query(
      'INSERT INTO survey_responses (user_id, skipped_at, completed_at) VALUES ($1, NOW(), NOW())',
      [u.id]
    ),
    /survey_skipped_xor_completed/
  );
});

// ── Helper functions ──────────────────────────────────────────────────

test('getUserSurvey returns null for no row, object for existing row', async () => {
  const u = await makeUser('get');
  assert.equal(await getUserSurvey(u.id), null);
  await pool.query('INSERT INTO survey_responses (user_id, age) VALUES ($1, 22)', [u.id]);
  const row = await getUserSurvey(u.id);
  assert.equal(row.user_id, u.id);
  assert.equal(row.age, 22);
});

test('upsertSurveyField creates row on first call, updates on subsequent', async () => {
  const u = await makeUser('upsert');
  assert.equal(await getUserSurvey(u.id), null);
  await upsertSurveyField(u.id, 'age', 19);
  let row = await getUserSurvey(u.id);
  assert.equal(row.age, 19);
  await upsertSurveyField(u.id, 'age', 24);
  row = await getUserSurvey(u.id);
  assert.equal(row.age, 24);
});

test('upsertSurveyField refuses to write unknown column (SQL injection guard)', async () => {
  const u = await makeUser('inject');
  await assert.rejects(
    upsertSurveyField(u.id, 'password_hash', 'pwned'),
    /unknown field/
  );
});

test('upsertSurveyField CLEARS skipped_at on write (un-skip transition)', async () => {
  const u = await makeUser('unskip');
  await markSkipped(u.id);
  let row = await getUserSurvey(u.id);
  assert.ok(row.skipped_at, 'pre-condition: row is skipped');
  await upsertSurveyField(u.id, 'age', 25);
  row = await getUserSurvey(u.id);
  assert.equal(row.skipped_at, null, 'skipped_at must be cleared');
  assert.equal(row.age, 25);
});

test('markComplete sets completed_at and clears skipped_at', async () => {
  const u = await makeUser('mc');
  await markSkipped(u.id);
  await markComplete(u.id);
  const row = await getUserSurvey(u.id);
  assert.ok(row.completed_at);
  assert.equal(row.skipped_at, null);
});

test('markSkipped sets skipped_at', async () => {
  const u = await makeUser('ms');
  await markSkipped(u.id);
  const row = await getUserSurvey(u.id);
  assert.ok(row.skipped_at);
  assert.equal(row.completed_at, null);
});

test('deleteSurvey hard-deletes the row', async () => {
  const u = await makeUser('del');
  await markComplete(u.id);
  const before = await getUserSurvey(u.id);
  assert.ok(before, 'pre-condition: row exists');
  const n = await deleteSurvey(u.id);
  assert.equal(n, 1);
  assert.equal(await getUserSurvey(u.id), null);
});

test('firstUnansweredStep walks fields in order', async () => {
  assert.equal(firstUnansweredStep(null), 1);
  assert.equal(firstUnansweredStep({}), 1);
  assert.equal(firstUnansweredStep({ age: 20 }), 2);
  assert.equal(firstUnansweredStep({ age: 20, life_stage: 'working' }), 3);
  // stressors as empty array counts as answered (user opted in to step 8)
  assert.equal(firstUnansweredStep({
    age: 20, life_stage: 'working', income_source: 'job', income_monthly: 3000,
    housing_situation: 'rent', employer_benefits: 'yes', primary_goal: 'save',
    stressors: [],
  }), null);
});

// ── Routes / middleware ───────────────────────────────────────────────

test('unauthenticated GET /onboarding redirects to /login', async () => {
  const r = await request('GET', '/onboarding');
  assert.equal(r.status, 302);
  assert.match(r.headers.location || '', /\/login/);
});

test('STATE 1 — no row: authed user on /dashboard is redirected to /onboarding', async () => {
  const u = await makeUser('state1');
  const { cookie } = await login(u.email);
  const r = await request('GET', '/dashboard', { cookie });
  assert.equal(r.status, 302);
  assert.equal(r.headers.location, '/onboarding');
});

test('STATE 2 — skipped: middleware passes /dashboard through (no redirect to /resume or /onboarding)', async () => {
  const u = await makeUser('state2');
  const { cookie } = await login(u.email);
  await markSkipped(u.id);
  const r = await request('GET', '/dashboard', { cookie });
  // /dashboard may itself redirect, but NOT to /onboarding or /onboarding/resume
  if (r.status === 302) {
    assert.doesNotMatch(r.headers.location || '', /\/onboarding/);
  } else {
    assert.equal(r.status, 200);
  }
});

test('STATE 3 — completed: middleware passes; /onboarding itself redirects to /dashboard', async () => {
  const u = await makeUser('state3');
  const { cookie } = await login(u.email);
  await markComplete(u.id);
  const dash = await request('GET', '/dashboard', { cookie });
  if (dash.status === 302) {
    assert.doesNotMatch(dash.headers.location || '', /\/onboarding/);
  } else {
    assert.equal(dash.status, 200);
  }
  // /onboarding bounces a completed user back to /dashboard
  const onb = await request('GET', '/onboarding', { cookie });
  assert.equal(onb.status, 302);
  assert.equal(onb.headers.location, '/dashboard');
});

test('STATE 4 — partial: /dashboard is nudged to /onboarding/resume', async () => {
  const u = await makeUser('state4');
  const { cookie } = await login(u.email);
  await upsertSurveyField(u.id, 'age', 21); // partial: age only
  const r = await request('GET', '/dashboard', { cookie });
  assert.equal(r.status, 302);
  assert.equal(r.headers.location, '/onboarding/resume');
});

test('/onboarding/resume jumps to first unanswered question', async () => {
  const u = await makeUser('resume');
  const { cookie } = await login(u.email);
  await upsertSurveyField(u.id, 'age', 21);
  await upsertSurveyField(u.id, 'life_stage', 'working');
  // Next unanswered = income_source (step 3)
  const r = await request('GET', '/onboarding/resume', { cookie });
  assert.equal(r.status, 302);
  assert.equal(r.headers.location, '/onboarding/step/3');
});

test('POST /onboarding/skip-all creates row with skipped_at, redirects to /dashboard', async () => {
  const u = await makeUser('skipall');
  const { cookie } = await login(u.email);
  const r = await request('POST', '/onboarding/skip-all', { cookie });
  assert.equal(r.status, 302);
  assert.equal(r.headers.location, '/dashboard');
  const row = await getUserSurvey(u.id);
  assert.ok(row.skipped_at);
  assert.equal(row.completed_at, null);
  // Sanity: all answer fields NULL
  assert.equal(row.age, null);
  assert.equal(row.life_stage, null);
});

test('POST /onboarding/step/:n with valid radio answer writes value and advances', async () => {
  const u = await makeUser('post');
  const { cookie } = await login(u.email);
  // Step 2 = life_stage. Valid value: 'working'
  const r = await request('POST', '/onboarding/step/2', {
    cookie,
    body: { life_stage: 'working' },
  });
  assert.equal(r.status, 302);
  assert.equal(r.headers.location, '/onboarding/step/3');
  const row = await getUserSurvey(u.id);
  assert.equal(row.life_stage, 'working');
});

test('POST /onboarding/step/:n with INVALID radio renders error + does not write', async () => {
  const u = await makeUser('postbad');
  const { cookie } = await login(u.email);
  const r = await request('POST', '/onboarding/step/2', {
    cookie,
    body: { life_stage: 'lottery_winner' },
  });
  assert.equal(r.status, 400);
  assert.match(r.body, /Please pick one of the options/);
  const row = await getUserSurvey(u.id);
  // Either no row, or row exists with life_stage NULL
  assert.equal(row && row.life_stage, null);
});

test('UN-SKIP — POST step on a skipped row clears skipped_at and moves to state 4', async () => {
  const u = await makeUser('unskipflow');
  const { cookie } = await login(u.email);
  // Setup: user is in skipped state
  await markSkipped(u.id);
  let row = await getUserSurvey(u.id);
  assert.ok(row.skipped_at);
  // Action: answer step 1
  const r = await request('POST', '/onboarding/step/1', {
    cookie,
    body: { age: '22' },
  });
  assert.equal(r.status, 302);
  // Result: skipped_at cleared, age written → state 4 (partial)
  row = await getUserSurvey(u.id);
  assert.equal(row.skipped_at, null);
  assert.equal(row.age, 22);
  assert.equal(row.completed_at, null);
});

test('POST /onboarding/step/N?from=settings redirects to /settings after save (inline edit)', async () => {
  const u = await makeUser('fromsettings');
  const { cookie } = await login(u.email);
  await markComplete(u.id);
  const r = await request('POST', '/onboarding/step/1?from=settings', {
    cookie,
    body: { age: '24', from: 'settings' },
  });
  assert.equal(r.status, 302);
  assert.equal(r.headers.location, '/settings');
  const row = await getUserSurvey(u.id);
  assert.equal(row.age, 24);
  // completed_at should still be set — editing doesn't un-complete
  assert.ok(row.completed_at);
});

test('POST /onboarding/complete sets completed_at and redirects to /dashboard', async () => {
  const u = await makeUser('complete');
  const { cookie } = await login(u.email);
  await upsertSurveyField(u.id, 'age', 20);
  const r = await request('POST', '/onboarding/complete', { cookie });
  assert.equal(r.status, 302);
  assert.equal(r.headers.location, '/dashboard');
  const row = await getUserSurvey(u.id);
  assert.ok(row.completed_at);
});

// ── View-render coverage (regression guard for the step.ejs require() bug) ──
//
// Before this gap was caught, no test ever issued a GET /onboarding/step/N
// against the harness — every route test used POST and asserted redirects.
// The step 8 (`checkbox-group`) view contained `require('../../lib/...')`
// that resolved relative to the EJS module, not the .ejs file path, and
// therefore exploded only at render time. The two tests below would have
// caught it on the first run.

test('GET /onboarding/step/N returns 200 for every step (1..8) — render smoke', async () => {
  const u = await makeUser('rendersmoke');
  const { cookie } = await login(u.email);
  for (let n = 1; n <= 8; n++) {
    const r = await request('GET', '/onboarding/step/' + n, { cookie });
    assert.equal(r.status, 200, `step ${n} should render 200, got ${r.status}`);
    // Body should be HTML, not the error page.
    assert.doesNotMatch(r.body, /Something went wrong on our end/,
      `step ${n} response body shows the 500 error page`);
  }
});

test('GET /onboarding/step/8 body contains stressor checkbox options', async () => {
  const u = await makeUser('step8body');
  const { cookie } = await login(u.email);
  const r = await request('GET', '/onboarding/step/8', { cookie });
  assert.equal(r.status, 200);
  // Confirm every stressor key from STRESSOR_TONE_RULES rendered as a
  // checkbox input. If the view ever loses access to stressorRules
  // again, this fails on the labels not appearing.
  const { STRESSOR_TONE_RULES } = require('../lib/stressor-rules');
  Object.keys(STRESSOR_TONE_RULES).forEach((key) => {
    assert.match(r.body, new RegExp('value="' + key + '"'),
      `step 8 missing checkbox value="${key}"`);
    assert.match(r.body, new RegExp(STRESSOR_TONE_RULES[key].label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')),
      `step 8 missing label for ${key}`);
  });
});

test('POST /account/survey/delete hard-deletes survey row (no recovery window)', async () => {
  const u = await makeUser('survdel');
  const { cookie } = await login(u.email);
  await markComplete(u.id);
  const r = await request('POST', '/account/survey/delete', { cookie });
  assert.equal(r.status, 302);
  assert.equal(r.headers.location, '/settings');
  const row = await getUserSurvey(u.id);
  assert.equal(row, null);
});
