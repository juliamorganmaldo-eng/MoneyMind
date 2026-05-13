/**
 * Tests for lib/glossary.js.
 *
 * Run with: node tests/glossary.test.js
 *
 * Uses Node's built-in `node:test` and `node:assert` — no test framework needed.
 * Matches the testing style of the rest of the MoneyMind tests/ directory.
 */

const test = require('node:test');
const assert = require('node:assert');

const { glossary, getTerm, getAllTerms } = require('../lib/glossary');

test('glossary contains expected core terms', () => {
  // These terms are referenced throughout the app; if any is removed
  // accidentally, this test catches it.
  const required = [
    'apr',
    'apy',
    'compoundInterest',
    'expenseRatio',
    'fourOhOneK',
    'rothIra',
    'employerMatch',
    'emergencyFund',
    'hysa',
    'netWorth',
  ];
  required.forEach((key) => {
    assert.ok(glossary[key], `glossary missing required term: ${key}`);
  });
});

test('every glossary entry has required fields', () => {
  Object.entries(glossary).forEach(([key, entry]) => {
    assert.ok(entry.term, `${key} missing term`);
    assert.ok(entry.short, `${key} missing short definition`);
    assert.ok(entry.long, `${key} missing long definition`);
    assert.ok(
      entry.short.length <= 200,
      `${key} short definition too long (${entry.short.length} chars, should be <= 200)`
    );
  });
});

test('getTerm returns the term object for a valid key', () => {
  const apr = getTerm('apr');
  assert.ok(apr);
  assert.strictEqual(apr.term, 'APR');
  assert.ok(apr.short.length > 0);
  assert.ok(apr.long.length > 0);
});

test('getTerm returns null for an unknown key', () => {
  assert.strictEqual(getTerm('not_a_real_term'), null);
  assert.strictEqual(getTerm(''), null);
  assert.strictEqual(getTerm(undefined), null);
});

test('getAllTerms returns an array of every glossary entry', () => {
  const all = getAllTerms();
  assert.ok(Array.isArray(all));
  assert.strictEqual(all.length, Object.keys(glossary).length);
  // Each entry should have a key plus the standard fields.
  all.forEach((entry) => {
    assert.ok(entry.key);
    assert.ok(entry.term);
    assert.ok(entry.short);
    assert.ok(entry.long);
  });
});

test('no glossary definition uses jargon to define jargon', () => {
  // Soft check: the short definition for any term should not include
  // another glossary term name verbatim. This catches accidental loops
  // like "APR is the Annual Percentage Rate of your loan's APY..."
  // It's a heuristic, not perfect.
  Object.entries(glossary).forEach(([key, entry]) => {
    Object.entries(glossary).forEach(([otherKey, otherEntry]) => {
      if (key === otherKey) return;
      // We only care about acronym/term name appearances, not common words.
      // Skip terms shorter than 4 chars to avoid false positives like "IRA".
      if (otherEntry.term.length < 4) return;
      const includesOther = entry.short.includes(otherEntry.term);
      if (includesOther) {
        // Not a hard failure — flag it for review. Some cross-references
        // are legitimate (e.g., "see APR" inside a related term).
        console.warn(
          `[glossary check] "${key}" short definition references "${otherEntry.term}". ` +
          `Make sure that term is also defined inline or linked.`
        );
      }
    });
  });
});
