// Survey-completion gate. Runs AFTER session/auth setup so we can
// read req.session.userId, and BEFORE the auth-required routers so a
// new user gets bounced to /onboarding before any dashboard fetches.
//
// Four user states (see lib/survey.js):
//   • No row                   → redirect to /onboarding
//   • Row with skipped_at      → pass (user opted out, fine)
//   • Row with completed_at    → pass (user finished)
//   • Row with neither set     → pass, BUT redirect /dashboard → /resume
//
// Only redirects HTML-shaped navigation. XHR/JSON requests pass through
// (the auth-required routers below will enforce session normally) so
// in-flight dashboard polling from a stale tab doesn't 302 into an
// onboarding page that fetch() can't follow sensibly.

const { getUserSurvey } = require('../lib/survey');

// Paths that don't need a survey to be reachable — onboarding itself,
// logout, public pages, static assets, and the privacy policy.
const ALLOW_RE = new RegExp([
  '^/onboarding(?:/|$)',  // /onboarding, /onboarding/step/N, /onboarding/resume, /onboarding/complete
  '^/account/survey/delete$',  // delete-survey POST from Settings
  '^/logout$',
  '^/login$',
  '^/register$',
  '^/forgot-password$', '^/reset-password$',
  '^/verify-email$',
  '^/privacy$',
  '^/account/deleted$',
  '^/css/', '^/js/', '^/img/', '^/fonts/', '^/public/',
  '^/favicon\\.ico$',
].join('|'));

async function surveyCheck(req, res, next) {
  // Skip middleware for unauthenticated users — they have no userId to
  // look up. The auth-required routers below handle their own redirects.
  if (!req.session || !req.session.userId) return next();
  // Skip for paths in the allowlist.
  if (ALLOW_RE.test(req.path)) return next();
  // Skip OPTIONS preflights and any non-GET that's clearly an XHR.
  if (req.method === 'OPTIONS') return next();
  // JSON XHR clients pass through — auth still enforced downstream;
  // we just don't HTML-redirect them.
  if (req.accepts(['html', 'json']) === 'json') return next();

  try {
    const survey = await getUserSurvey(req.session.userId);
    if (!survey) return res.redirect('/onboarding');
    // Skipped or completed → pass.
    if (survey.skipped_at || survey.completed_at) return next();
    // Partial (in progress) — nudge to resume from /dashboard only.
    // Other authed pages pass so the user isn't trapped.
    if (req.path === '/dashboard') return res.redirect('/onboarding/resume');
    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = { surveyCheck };
