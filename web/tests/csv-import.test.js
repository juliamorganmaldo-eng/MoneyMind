// Unit tests for the CSV transaction importer (Chase + generic formats).
// Run from web/:   node --test tests/csv-import.test.js

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  FORMAT, parseCsv, detectFormat, normalizeDate, parseAmount, categorize, importCsv,
} = require('../lib/csv-import');

const DEMO_DIR = path.join(__dirname, '..', '..', 'demo-data');

// ── parseCsv ────────────────────────────────────────────────────────────────
test('parseCsv handles quoted fields with embedded commas', () => {
  const grid = parseCsv('a,b,c\n1,"hello, world",3\n');
  assert.deepEqual(grid, [['a', 'b', 'c'], ['1', 'hello, world', '3']]);
});

test('parseCsv handles escaped double-quotes and CRLF, skips blank lines', () => {
  const grid = parseCsv('x\r\n"she said ""hi"""\r\n\r\n');
  assert.deepEqual(grid, [['x'], ['she said "hi"']]);
});

// ── detectFormat ────────────────────────────────────────────────────────────
test('detectFormat recognizes the three supported layouts', () => {
  assert.equal(detectFormat(['Transaction Date', 'Post Date', 'Description', 'Category', 'Type', 'Amount', 'Memo']), FORMAT.CHASE_CREDIT);
  assert.equal(detectFormat(['Details', 'Posting Date', 'Description', 'Amount', 'Type', 'Balance', 'Check or Slip #']), FORMAT.CHASE_CHECKING);
  assert.equal(detectFormat(['date', 'description', 'merchant', 'amount', 'account', 'category']), FORMAT.GENERIC);
  assert.equal(detectFormat(['foo', 'bar']), null);
});

// ── normalizeDate / parseAmount ──────────────────────────────────────────────
test('normalizeDate converts Chase MM/DD/YYYY and passes ISO through', () => {
  assert.equal(normalizeDate('12/09/2026'), '2026-12-09');
  assert.equal(normalizeDate('2/3/2026'), '2026-02-03');
  assert.equal(normalizeDate('2026-12-09'), '2026-12-09');
  assert.equal(normalizeDate('not a date'), null);
});

test('parseAmount strips $ and commas, blanks become NaN', () => {
  assert.equal(parseAmount('$1,234.56'), 1234.56);
  assert.equal(parseAmount('-46.10'), -46.10);
  assert.ok(Number.isNaN(parseAmount('')));
});

// ── categorize ──────────────────────────────────────────────────────────────
test('categorize prefers Chase category, then keyword rules, then Other', () => {
  assert.deepEqual(categorize('WHATEVER', 'Groceries'), { category: 'Groceries', source: 'chase_category' });
  assert.deepEqual(categorize('SHELL OIL 574120', ''), { category: 'Gas', source: 'description_rule' });
  assert.deepEqual(categorize("TRADER JOE'S #182", ''), { category: 'Groceries', source: 'description_rule' });
  assert.deepEqual(categorize('STARBUCKS STORE 118', ''), { category: 'Eating Out', source: 'description_rule' });
  assert.deepEqual(categorize('AMAZON.COM*2K4LP', ''), { category: 'Shopping', source: 'description_rule' });
  assert.deepEqual(categorize('NETFLIX.COM', ''), { category: 'Other', source: 'default' });
});

test('Chase category wins even when the description looks like another category', () => {
  // Description says SHELL (gas) but Chase tagged it Groceries → trust Chase.
  assert.equal(categorize('SHELL', 'Groceries').category, 'Groceries');
});

// ── importCsv: real Chase credit-card export ─────────────────────────────────
test('importCsv parses the Chase credit-card sample and flips purchase signs', () => {
  const text = fs.readFileSync(path.join(DEMO_DIR, 'chase-credit-sample.csv'), 'utf8');
  const { format, records, skipped } = importCsv(text);

  assert.equal(format, FORMAT.CHASE_CREDIT);
  assert.equal(skipped.length, 0);
  assert.equal(records.length, 6);

  const tj = records.find((r) => r.name.includes('TRADER'));
  assert.equal(tj.amount, 78.42);          // -78.42 purchase → +78.42 spend
  assert.equal(tj.category, 'Groceries');

  // Embedded comma inside a quoted Description must stay one field.
  const sbux = records.find((r) => r.name.startsWith('STARBUCKS'));
  assert.equal(sbux.name, 'STARBUCKS STORE 118, SAN DIEGO');
  assert.equal(sbux.category, 'Eating Out');

  // A payment/credit stays negative (money in).
  const pmt = records.find((r) => r.name.includes('AUTOMATIC PAYMENT'));
  assert.equal(pmt.amount, -500.00);
});

// ── importCsv: generic demo dataset ──────────────────────────────────────────
test('importCsv parses the generic demo dataset with no skipped rows', () => {
  const text = fs.readFileSync(path.join(DEMO_DIR, 'demo-transactions.csv'), 'utf8');
  const { format, records, skipped } = importCsv(text);

  assert.equal(format, FORMAT.GENERIC);
  assert.equal(skipped.length, 0);
  assert.ok(records.length >= 50);

  // Payroll rows are inflows (kept negative in the Plaid-style convention).
  const payroll = records.filter((r) => r.name.includes('PAYROLL'));
  assert.ok(payroll.length >= 3);
  assert.ok(payroll.every((r) => r.amount < 0));

  // Netflix appears on two different accounts (the duplicate-subscription demo).
  const netflixAccounts = new Set(
    records.filter((r) => r.name.includes('NETFLIX')).map((r) => r.account)
  );
  assert.ok(netflixAccounts.size >= 2);

  // Spotify shows a price increase across the months (price-change demo).
  const spotify = records.filter((r) => r.name.includes('SPOTIFY')).map((r) => r.amount);
  assert.ok(Math.max(...spotify) > Math.min(...spotify));
});

test('importCsv throws on an unrecognized header', () => {
  assert.throws(() => importCsv('foo,bar\n1,2\n'), /Unrecognized CSV format/);
});

test('importCsv collects rows with bad dates/amounts in skipped[]', () => {
  const text = 'date,description,merchant,amount,account,category\n'
    + 'not-a-date,Test,Test,1.00,Chase Checking,\n'
    + '2026-12-01,Good Row,Good,9.99,Chase Checking,\n';
  const { records, skipped } = importCsv(text);
  assert.equal(records.length, 1);
  assert.equal(skipped.length, 1);
  assert.equal(skipped[0].reason, 'bad date');
});
