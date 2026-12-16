// CSV transaction importer.
//
// Reads bank CSV exports and normalizes them into MoneyMind transaction
// records. Supports three formats, auto-detected from the header row:
//
//   • chase_credit   — Chase credit-card export:
//       Transaction Date, Post Date, Description, Category, Type, Amount, Memo
//   • chase_checking — Chase checking/debit export:
//       Details, Posting Date, Description, Amount, Type, Balance, Check or Slip #
//   • generic        — MoneyMind's own synthetic/demo format:
//       date, description, merchant, amount, account, category
//     (`account` and `category` optional; blank `category` → auto-categorized)
//
// Amount convention (Plaid-style, matches the rest of the app):
//   positive = money OUT of the account (spending), negative = money IN.
//   Chase CSVs use the opposite sign for purchases, so those are flipped.
//
// Categorization is deterministic and auditable (no LLM): Chase's own
// category column first, then merchant/description keyword rules, then a
// safe "Other" fallback. This mirrors the app's category-mapping.js, which
// handles Plaid's category arrays; here we work from free-text instead.

const { DEFAULT_CATEGORY_NAMES } = require('./category-mapping');

const FORMAT = {
  CHASE_CREDIT: 'chase_credit',
  CHASE_CHECKING: 'chase_checking',
  GENERIC: 'generic',
};

// ── CSV parsing (RFC-4180-ish: quoted fields, embedded commas, "" escapes) ──
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  const s = String(text).replace(/^﻿/, ''); // strip BOM

  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inQuotes) {
      if (c === '"') {
        if (s[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else {
        field += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ',') {
      row.push(field); field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(field); field = '';
      // Skip blank lines (a lone newline produces one empty field).
      if (!(row.length === 1 && row[0] === '')) rows.push(row);
      row = [];
    } else {
      field += c;
    }
  }
  if (field !== '' || row.length) {
    row.push(field);
    if (!(row.length === 1 && row[0] === '')) rows.push(row);
  }
  return rows;
}

function normalizeHeader(h) {
  return String(h).trim().toLowerCase();
}

function detectFormat(headerCells) {
  const h = headerCells.map(normalizeHeader);
  const has = (name) => h.includes(name);

  if (has('transaction date') && has('post date') && has('amount')) {
    return FORMAT.CHASE_CREDIT;
  }
  if (has('details') && has('posting date') && has('amount')) {
    return FORMAT.CHASE_CHECKING;
  }
  if ((has('date') || has('posting date')) && has('amount')) {
    return FORMAT.GENERIC;
  }
  return null;
}

// MM/DD/YYYY (Chase) or YYYY-MM-DD (generic) → YYYY-MM-DD.
function normalizeDate(raw) {
  const v = String(raw || '').trim();
  const iso = v.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const us = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (us) {
    const mm = us[1].padStart(2, '0');
    const dd = us[2].padStart(2, '0');
    return `${us[3]}-${mm}-${dd}`;
  }
  return null; // unparseable — caller decides what to do
}

function parseAmount(raw) {
  const v = String(raw == null ? '' : raw).replace(/[$,\s]/g, '');
  if (v === '' || v === '-') return NaN;
  return Number(v);
}

// ── Deterministic categorization from free text ─────────────────────────────

// Chase's own "Category" column → one of the 5 MoneyMind categories.
// Only mappings that differ from the "Other" default are listed.
const CHASE_CATEGORY_MAP = {
  'gas': 'Gas',
  'groceries': 'Groceries',
  'food & drink': 'Eating Out',
  'shopping': 'Shopping',
  'home': 'Shopping',
};

// Merchant/description keyword rules, evaluated in order (first match wins).
const KEYWORD_RULES = [
  { category: 'Gas', words: ['SHELL', 'CHEVRON', 'ARCO', 'EXXON', 'MOBIL', 'VALERO', 'TEXACO', 'COSTCO GAS', ' BP ', 'FUEL', 'GAS STATION'] },
  { category: 'Groceries', words: ['TRADER JOE', 'SAFEWAY', 'WHOLE FOODS', 'KROGER', 'RALPHS', 'VONS', 'ALBERTSONS', 'SPROUTS', 'ALDI', 'COSTCO WHSE', 'COSTCO WHOLESALE', 'GROCERY', 'SUPERMARKET'] },
  { category: 'Eating Out', words: ['STARBUCKS', 'MCDONALD', 'CHIPOTLE', 'DOORDASH', 'UBER EATS', 'GRUBHUB', 'TACO', 'PIZZA', 'COFFEE', 'CAFE', 'RESTAURANT', 'PANERA', 'SUBWAY', 'CHICK-FIL-A', 'DUNKIN', 'KFC', 'BURGER'] },
  { category: 'Shopping', words: ['AMAZON', 'TARGET', 'WALMART', 'BEST BUY', 'NIKE', 'SEPHORA', 'ULTA', "MACY", 'NORDSTROM', 'ETSY', 'H&M', 'ZARA', 'IKEA'] },
];

// Returns { category, source }. `source` records why, for auditability.
function categorize(description, chaseCategory) {
  const chase = String(chaseCategory || '').trim().toLowerCase();
  if (chase && CHASE_CATEGORY_MAP[chase]) {
    return { category: CHASE_CATEGORY_MAP[chase], source: 'chase_category' };
  }
  const desc = String(description || '').toUpperCase();
  for (const rule of KEYWORD_RULES) {
    if (rule.words.some((w) => desc.includes(w))) {
      return { category: rule.category, source: 'description_rule' };
    }
  }
  return { category: 'Other', source: 'default' };
}

// ── Row → normalized record, per format ──────────────────────────────────────
function mapRow(format, obj) {
  if (format === FORMAT.CHASE_CREDIT) {
    const amount = parseAmount(obj['amount']);
    const { category, source } = categorize(obj['description'], obj['category']);
    return {
      date: normalizeDate(obj['post date'] || obj['transaction date']),
      name: (obj['description'] || '').trim(),
      merchantName: (obj['description'] || '').trim() || null,
      amount: Number.isNaN(amount) ? NaN : -amount, // Chase: negative = purchase
      category, categorySource: source, account: null, raw: obj,
    };
  }
  if (format === FORMAT.CHASE_CHECKING) {
    const amount = parseAmount(obj['amount']);
    const { category, source } = categorize(obj['description'], null);
    return {
      date: normalizeDate(obj['posting date']),
      name: (obj['description'] || '').trim(),
      merchantName: (obj['description'] || '').trim() || null,
      amount: Number.isNaN(amount) ? NaN : -amount, // Chase: negative = debit
      category, categorySource: source, account: null, raw: obj,
    };
  }
  // GENERIC — already Plaid-style amount (positive = spend). Optional explicit
  // `category` column overrides auto-categorization.
  const amount = parseAmount(obj['amount']);
  const explicit = (obj['category'] || '').trim();
  let category, source;
  if (explicit && DEFAULT_CATEGORY_NAMES.includes(explicit)) {
    category = explicit; source = 'explicit';
  } else {
    ({ category, source } = categorize(obj['description'] || obj['merchant'], null));
  }
  return {
    date: normalizeDate(obj['date'] || obj['posting date']),
    name: (obj['description'] || obj['merchant'] || '').trim(),
    merchantName: (obj['merchant'] || obj['description'] || '').trim() || null,
    amount,
    category, categorySource: source,
    account: (obj['account'] || '').trim() || null,
    raw: obj,
  };
}

// Parse a full CSV document → { format, records, skipped }.
// Rows with an unparseable date or amount are collected in `skipped` rather
// than silently dropped.
function importCsv(text) {
  const grid = parseCsv(text);
  if (grid.length === 0) return { format: null, records: [], skipped: [] };

  const header = grid[0];
  const format = detectFormat(header);
  if (!format) {
    throw new Error(
      'Unrecognized CSV format. Expected a Chase credit/checking export or the ' +
      'generic "date,description,merchant,amount[,account,category]" layout.'
    );
  }

  const keys = header.map(normalizeHeader);
  const records = [];
  const skipped = [];
  for (let r = 1; r < grid.length; r++) {
    const cells = grid[r];
    const obj = {};
    keys.forEach((k, i) => { obj[k] = cells[i] !== undefined ? cells[i] : ''; });
    const rec = mapRow(format, obj);
    if (!rec.date || Number.isNaN(rec.amount)) {
      skipped.push({ line: r + 1, reason: !rec.date ? 'bad date' : 'bad amount', raw: obj });
      continue;
    }
    records.push(rec);
  }
  return { format, records, skipped };
}

module.exports = {
  FORMAT,
  parseCsv,
  detectFormat,
  normalizeDate,
  parseAmount,
  categorize,
  importCsv,
  CHASE_CATEGORY_MAP,
  KEYWORD_RULES,
};
