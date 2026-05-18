// Onboarding survey routes.
//
// Step order (1..8):
//   1: age              (number, 13..120)
//   2: life_stage       (radio)
//   3: income_source    (radio)
//   4: income_monthly   (number, 0..1_000_000)
//   5: housing_situation (radio)
//   6: employer_benefits (radio)
//   7: primary_goal     (free text, ≤ 200 chars, with suggestion chips)
//   8: stressors        (optional, multi-select; step 8 is styled as a bonus step)
//
// After step 7 the user reaches step 8 (stressors). They can skip
// step 8 with the "Skip for now" button on that step, which takes
// them to /onboarding/complete. Step 8 is the only step that's truly
// optional content-wise — every prior step has "Skip" too, but they
// just leave the field NULL.

const express = require('express');
const { requireAuth } = require('../middleware/auth');
const {
  getUserSurvey,
  upsertSurveyField,
  markComplete,
  markSkipped,
  firstUnansweredStep,
  STEP_FIELDS,
} = require('../lib/survey');
const options = require('../lib/survey-options');
const { STRESSOR_TONE_RULES } = require('../lib/stressor-rules');

const router = express.Router();
router.use(express.urlencoded({ extended: false, limit: '32kb' }));
router.use(requireAuth);

const TOTAL_STEPS = 7;       // step 8 is the optional bonus
const STRESSOR_STEP = 8;

// Step config drives the single step.ejs template. Keep these in
// sync with STEP_FIELDS in lib/survey.js — same order, same field names.
const STEPS = [
  {
    n: 1, field: 'age', input: 'number',
    heading: 'How old are you?',
    subcopy: 'Helps us tune advice to where you are in life.',
    min: 13, max: 120,
  },
  {
    n: 2, field: 'life_stage', input: 'radio',
    heading: "Which best describes you right now?",
    subcopy: 'School, work, both, or in between are all common.',
    optionsKey: 'lifeStage',
  },
  {
    n: 3, field: 'income_source', input: 'radio',
    heading: 'Where does most of your income come from?',
    subcopy: "Roughly — we're not auditing you. Pick the closest.",
    optionsKey: 'incomeSource',
  },
  {
    n: 4, field: 'income_monthly', input: 'number',
    heading: 'About how much money comes in each month?',
    subcopy: 'A rough average is fine. After taxes, in U.S. dollars.',
    min: 0, max: 1_000_000,
  },
  {
    n: 5, field: 'housing_situation', input: 'radio',
    heading: 'Where do you live?',
    subcopy: 'Rent, own, family — each shifts our recommendations.',
    optionsKey: 'housingSituation',
  },
  {
    n: 6, field: 'employer_benefits', input: 'radio',
    heading: 'Do you have employer benefits like a 401(k) or HSA?',
    subcopy: "If you're not sure, that's a fine answer — we'll work with it.",
    optionsKey: 'employerBenefits',
  },
  {
    n: 7, field: 'primary_goal', input: 'text',
    heading: 'What financial goal matters most to you right now?',
    subcopy: 'Pick a suggestion or type your own — totally up to you.',
    maxLength: 200,
    suggestions: options.goalSuggestions,
  },
  {
    n: 8, field: 'stressors', input: 'checkbox-group',
    heading: 'Anything specific that feels stressful?',
    subcopy: "We'll soften the tone of recommendations that touch these areas. Pick any, none, or 'prefer not to say'.",
    isBonus: true,
    stressorKeys: Object.keys(STRESSOR_TONE_RULES),
  },
];

// Helper: clamp + validate an integer field within [min,max]. Returns
// null for unparseable input or out-of-range, so the route can re-render
// with an inline error instead of writing garbage.
function parseBoundedInt(raw, min, max) {
  if (typeof raw !== 'string' || raw.trim() === '') return null;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return n;
}

// Lookup a STEPS entry by step number, returning the entry or null.
function getStep(n) {
  if (!Number.isInteger(n) || n < 1 || n > STEPS.length) return null;
  return STEPS[n - 1];
}

// Render the welcome / "let's start" landing page. If the user has
// already completed the survey, redirect them back to /dashboard so
// they don't get re-prompted.
router.get('/onboarding', async (req, res, next) => {
  try {
    const survey = await getUserSurvey(req.session.userId);
    if (survey && survey.completed_at) return res.redirect('/dashboard');
    res.render('onboarding/welcome', { survey });
  } catch (err) {
    next(err);
  }
});

// GET a step — render the step.ejs template. If user has already
// answered, show the existing value pre-filled (so back-navigating
// doesn't blank previous answers).
router.get('/onboarding/step/:n', async (req, res, next) => {
  try {
    const n = Number.parseInt(req.params.n, 10);
    const step = getStep(n);
    if (!step) return res.redirect('/onboarding');
    const survey = await getUserSurvey(req.session.userId);
    if (survey && survey.completed_at) return res.redirect('/dashboard');
    res.render('onboarding/step', {
      step,
      survey,
      options,
      // Pass STRESSOR_TONE_RULES into the template so step.ejs can render
      // the checkbox labels for step 8 without doing `require()` itself.
      // (Templates receive data; they don't import code.)
      stressorRules: STRESSOR_TONE_RULES,
      totalSteps: TOTAL_STEPS,
      stressorStep: STRESSOR_STEP,
      error: null,
      // ?from=settings keeps the Continue button as "Save" and provides
      // a Cancel link back to /settings. Used for inline-edit flows.
      fromSettings: req.query.from === 'settings',
    });
  } catch (err) {
    next(err);
  }
});

// POST a step answer — validate + upsert + advance.
//
// Two terminal cases:
//   • After step 7, the natural next is step 8 (stressors). If the
//     request includes ?from=settings, we instead redirect back to
//     /settings (the user was editing one field, not running the flow).
//   • After step 8, redirect to /onboarding/complete.
//
// "Skip for now" on any step posts WITHOUT a value field; we just
// advance without writing.
router.post('/onboarding/step/:n', async (req, res, next) => {
  try {
    const n = Number.parseInt(req.params.n, 10);
    const step = getStep(n);
    if (!step) return res.redirect('/onboarding');
    const userId = req.session.userId;
    const fromSettings = req.body.from === 'settings' || req.query.from === 'settings';
    const skipping = req.body.skip === '1';

    if (!skipping) {
      const raw = req.body[step.field];
      let value;
      let errorMsg = null;
      if (step.input === 'number') {
        value = parseBoundedInt(raw, step.min, step.max);
        if (value === null) {
          errorMsg = `Please enter a number between ${step.min} and ${step.max}.`;
        }
      } else if (step.input === 'radio') {
        const allowed = options[step.optionsKey].map((o) => o.value);
        if (typeof raw === 'string' && allowed.includes(raw)) value = raw;
        else errorMsg = 'Please pick one of the options below.';
      } else if (step.input === 'text') {
        if (typeof raw === 'string' && raw.trim().length > 0 && raw.length <= step.maxLength) {
          value = raw.trim();
        } else {
          errorMsg = `Please enter a goal between 1 and ${step.maxLength} characters.`;
        }
      } else if (step.input === 'checkbox-group') {
        // Stressors come as an array (multiple checkboxes share the name).
        // Express body-parser delivers a single checked box as a string,
        // multiple as an array. Coerce + filter against the rule set.
        let arr = raw;
        if (typeof arr === 'string') arr = [arr];
        if (!Array.isArray(arr)) arr = [];
        const allowedKeys = new Set(step.stressorKeys);
        value = arr.filter((k) => allowedKeys.has(k));
      }

      if (errorMsg) {
        const survey = await getUserSurvey(userId);
        return res.status(400).render('onboarding/step', {
          step, survey, options,
          stressorRules: STRESSOR_TONE_RULES,
          totalSteps: TOTAL_STEPS, stressorStep: STRESSOR_STEP,
          error: errorMsg, fromSettings,
        });
      }
      await upsertSurveyField(userId, step.field, value);
    }

    // Inline-edit-from-Settings: write the one field, then return.
    if (fromSettings) {
      req.session.flash = 'Survey response updated.';
      return res.redirect('/settings');
    }

    // Onboarding flow: advance to the next step, or complete.
    if (n === STRESSOR_STEP) return res.redirect('/onboarding/complete');
    if (n === TOTAL_STEPS) return res.redirect('/onboarding/step/' + STRESSOR_STEP);
    return res.redirect('/onboarding/step/' + (n + 1));
  } catch (err) {
    next(err);
  }
});

// Resume — jump to the first unanswered question. If everything's
// already answered (e.g. user is back in mid-edit from Settings),
// just send them to /onboarding/complete to finalize.
router.get('/onboarding/resume', async (req, res, next) => {
  try {
    const survey = await getUserSurvey(req.session.userId);
    if (!survey) return res.redirect('/onboarding');
    if (survey.completed_at) return res.redirect('/dashboard');
    const next_n = firstUnansweredStep(survey);
    if (next_n === null) return res.redirect('/onboarding/complete');
    return res.redirect('/onboarding/step/' + next_n);
  } catch (err) {
    next(err);
  }
});

// User clicked "Skip for now" on the welcome screen. Create a row with
// skipped_at set; user can navigate the app freely from here.
router.post('/onboarding/skip-all', async (req, res, next) => {
  try {
    await markSkipped(req.session.userId);
    return res.redirect('/dashboard');
  } catch (err) {
    next(err);
  }
});

// Finalize the onboarding flow. Sets completed_at = NOW() and clears
// skipped_at as a side effect (handled in markComplete).
router.post('/onboarding/complete', async (req, res, next) => {
  try {
    await markComplete(req.session.userId);
    req.session.flash = "You're all set. You can update any of this in Settings anytime.";
    return res.redirect('/dashboard');
  } catch (err) {
    next(err);
  }
});

// GET equivalent — convenient for direct navigation after step 8 / 7.
// Also handles the case where step.ejs's last "Continue" button uses
// a GET-style hyperlink rather than a form submit.
router.get('/onboarding/complete', async (req, res, next) => {
  try {
    await markComplete(req.session.userId);
    req.session.flash = "You're all set. You can update any of this in Settings anytime.";
    return res.redirect('/dashboard');
  } catch (err) {
    next(err);
  }
});

// Delete the user's survey entirely. From the Settings page.
// No password required (deletion is reversible by retaking the survey),
// but the route is auth-required and the user can only delete their
// own row (user_id from session).
router.post('/account/survey/delete', async (req, res, next) => {
  try {
    const { deleteSurvey } = require('../lib/survey');
    await deleteSurvey(req.session.userId);
    req.session.flash = 'Survey responses deleted.';
    return res.redirect('/settings');
  } catch (err) {
    next(err);
  }
});

module.exports = router;
