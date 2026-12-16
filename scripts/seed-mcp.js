#!/usr/bin/env node
// Seeds the MCP server's SQLite database (moneymind.db) with the same
// synthetic demo transactions as the web app, so the MCP analysis tools
// (detect_recurring_charges, find_duplicate_subscriptions, detect_price_changes,
// draft_email, …) can be demoed with no Plaid account.
//
//   node --experimental-sqlite scripts/seed-mcp.js
//
// Transactions are categorized by the same deterministic rules the web app
// uses (web/lib/csv-import.js) — one shared, auditable categorization path.

const path = require('node:path');
const fs = require('node:fs');

const db = require('../db'); // creates/opens ./moneymind.db and its schema
const { importCsv } = require('../web/lib/csv-import');

const CSV_PATH = path.join(__dirname, '..', 'demo-data', 'demo-transactions.csv');

function main() {
  const { records, skipped, format } = importCsv(fs.readFileSync(CSV_PATH, 'utf8'));
  console.log(`[seed-mcp] parsed ${records.length} transactions from ${format} CSV` +
    (skipped.length ? ` (${skipped.length} skipped)` : ''));

  db.exec('DELETE FROM transactions');
  const insert = db.prepare(
    `INSERT INTO transactions (id, account, date, merchant, amount, category, raw_json)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );

  let n = 0;
  for (const rec of records) {
    insert.run(
      `demo-tx-${n}`,
      rec.account || 'Chase Checking',
      rec.date,
      rec.merchantName || rec.name,
      rec.amount,
      rec.category,
      JSON.stringify(rec.raw)
    );
    n++;
  }

  const { c } = db.prepare('SELECT COUNT(*) AS c FROM transactions').get();
  console.log(`[seed-mcp] moneymind.db now holds ${c} demo transactions ✓`);
}

main();
