// Helpers for reading and writing the onboarding survey.
//
// Each user can have at most one row in survey_responses (PK = user_id).
// Four valid states for that row:
//
//   1. NO ROW            — never seen onboarding. Middleware sends to /onboarding.
//   2. skipped_at set    — user clicked "Skip for now". Middleware passes.
//   3. completed_at set  — user finished the flow (possibly with blank answers).
//                          Middleware passes.
//   4. neither set       — user started the flow but didn't finish. Middleware
//                          passes everywhere except /dashboard, which nudges
//                          to /onboarding/resume.
//
// The skipped_at ↔ completed_at invariant is enforced at the DB level
// (CHECK survey_skipped_xor_completed). These helpers clear skipped_at
// on every state-progressing write so the un-skip transition (state 2 →
// state 4 → state 3) happens automatically.

const { pool } = require('../db');

// Whitelist of column names that upsertSurveyField is allowed to write.
// Critical: `field` is interpolated directly into the SQL string (you
// can't parameterize a column name), so an unchecked value here would
// be a SQL injection vector. Anything not in this set must be rejected.
const WRITABLE_FIELDS = new Set([
  'age',
  'life_stage',
  'income_source',
  'income_monthly',
  'housing_situation',
  'employer_benefits',
  'primary_goal',
  'stressors',
]);

// Returns the survey row for a user, or null if no row exists.
async function getUserSurvey(userId) {
  const { rows } = await pool.query(
    `SELECT user_id, age, life_stage, income_source, income_monthly,
            housing_situation, employer_benefits, primary_goal, stressors,
            skipped_at, completed_at, updated_at, created_at
       FROM survey_responses
      WHERE user_id = $1`,
    [userId]
  );
  return rows[0] || null;
}

// Upsert a single survey field. On the upsert path, skipped_at is
// always cleared — answering any question is the user re-entering the
// flow, which transitions them out of the "opted out" state. This is
// how an un-skip from Settings works without a separate code path.
//
// `field` is validated against WRITABLE_FIELDS so callers can't
// inject arbitrary column names through a query-string param.
async function upsertSurveyField(userId, field, value) {
  if (!WRITABLE_FIELDS.has(field)) {
    throw new Error(`upsertSurveyField: refusing to write unknown field "${field}"`);
  }
  // The column name is whitelisted above, so direct interpolation is
  // safe here. The value is parameterized normally.
  const sql = `
    INSERT INTO survey_responses (user_id, ${field}, skipped_at, updated_at)
    VALUES ($1, $2, NULL, NOW())
    ON CONFLICT (user_id) DO UPDATE SET
      ${field}   = EXCLUDED.${field},
      skipped_at = NULL,
      updated_at = NOW()
    RETURNING user_id, age, life_stage, income_source, income_monthly,
              housing_situation, employer_benefits, primary_goal, stressors,
              skipped_at, completed_at, updated_at, created_at
  `;
  const { rows } = await pool.query(sql, [userId, value]);
  return rows[0];
}

// Mark survey as completed. Clears skipped_at as a side effect, so the
// DB-level XOR constraint can't trip even if the row was previously
// in skipped_at state (e.g., user clicked Skip, later returned via
// Settings and walked the whole flow).
//
// Idempotent: if completed_at is already set, this just updates the
// timestamp; returns the row either way.
async function markComplete(userId) {
  const { rows } = await pool.query(
    `INSERT INTO survey_responses (user_id, completed_at, skipped_at, updated_at)
     VALUES ($1, NOW(), NULL, NOW())
     ON CONFLICT (user_id) DO UPDATE SET
       completed_at = NOW(),
       skipped_at   = NULL,
       updated_at   = NOW()
     RETURNING *`,
    [userId]
  );
  return rows[0];
}

// User clicked "Skip for now" on the welcome screen. Creates a row
// with skipped_at set; all answer columns left NULL. Never overwrites
// an existing completed_at (defensive — should never happen in
// practice since /onboarding redirects completed users to /dashboard
// before they can hit /skip-all, but the DB-level XOR check protects
// us either way).
async function markSkipped(userId) {
  const { rows } = await pool.query(
    `INSERT INTO survey_responses (user_id, skipped_at, updated_at)
     VALUES ($1, NOW(), NOW())
     ON CONFLICT (user_id) DO UPDATE SET
       skipped_at = NOW(),
       updated_at = NOW()
     WHERE survey_responses.completed_at IS NULL
     RETURNING *`,
    [userId]
  );
  return rows[0] || null;
}

// Hard-delete the survey row. The spec is explicit that survey
// deletion has NO 30-day recovery window: if the user does this, the
// data is gone immediately. After this returns, the user is back in
// state 1 (no row) and the middleware will re-redirect to /onboarding.
async function deleteSurvey(userId) {
  const { rowCount } = await pool.query(
    'DELETE FROM survey_responses WHERE user_id = $1',
    [userId]
  );
  return rowCount;
}

// Identify the first unanswered question, used by /onboarding/resume
// to jump the user back to where they were. Order matches the survey
// flow order in routes/onboarding.js. Returns 1..8 (1-indexed step
// number), or null if every step has an answer (in which case the
// caller should redirect to /onboarding/complete instead).
//
// Step 8 (stressors) is optional — we treat it as answered if the
// array column has any value, even an empty array.
const STEP_FIELDS = [
  'age', 'life_stage', 'income_source', 'income_monthly',
  'housing_situation', 'employer_benefits', 'primary_goal', 'stressors',
];
function firstUnansweredStep(row) {
  if (!row) return 1;
  for (let i = 0; i < STEP_FIELDS.length; i++) {
    const field = STEP_FIELDS[i];
    const val = row[field];
    const answered = (field === 'stressors')
      ? Array.isArray(val) // empty array still counts as answered (user opted in to step 8 but selected nothing)
      : (val !== null && val !== undefined && val !== '');
    if (!answered) return i + 1;
  }
  return null;
}

module.exports = {
  getUserSurvey,
  upsertSurveyField,
  markComplete,
  markSkipped,
  deleteSurvey,
  firstUnansweredStep,
  WRITABLE_FIELDS,
  STEP_FIELDS,
};
