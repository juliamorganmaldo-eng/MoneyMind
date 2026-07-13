# Known Issues

Living list of small bugs, flakes, and gaps that aren't urgent enough to
fix-and-block-on but need to be tracked so they don't get forgotten.
Each entry: what, where, when first observed, leading hypothesis.

---

## Flaky test: `tests/auth/idle-timeout.test.js:123`

- **Test name:** `exactly at the boundary (30 min sharp) is NOT yet expired`
- **Symptom:** Fails on first run with `TypeError: req.session.destroy is not a function`. Passes on retry without any code change.
- **Hypothesis:** The test sets `lastActivityAt = Date.now() - IDLE_TIMEOUT_MS` and then calls the middleware, which does its own `Date.now()`. Any wall-clock drift > 0 ms between those two calls makes `now - last > IDLE_TIMEOUT_MS` true (just barely), so the middleware enters the "expired" branch and calls `req.session.destroy()` — which the test's mock req doesn't define. Race window is ~1 ms; reliability depends on machine load at the moment of test execution.
- **First observed:** 2026-05-18, during Phase A2 privacy-policy merge full-suite run.
- **Suggested fix (later):** make the test seed `lastActivityAt = Date.now() - IDLE_TIMEOUT_MS + 100` (clearly inside the window) instead of exactly at the boundary, OR change the middleware's strict-greater-than check to `>=` so the boundary case is unambiguously inside the expired branch (and update the test expectation accordingly). Pick one; don't do both.
- **Workaround:** re-run the suite. Failure is transient.
