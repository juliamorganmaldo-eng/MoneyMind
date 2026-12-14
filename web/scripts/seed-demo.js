#!/usr/bin/env node
// Seeds the web app's PostgreSQL database with synthetic demo data so anyone
// can run MoneyMind with no Plaid account and no real bank connection.
//
//   cd web && node scripts/seed-demo.js
//
// Creates (idempotently — safe to re-run):
//   • a demo login            demo@moneymind.local / demo-password-123
//   • 3 accounts              Chase Checking, Chase Credit, Wells Fargo Savings
//   • ~50 transactions        loaded from demo-data/demo-transactions.csv,
//                             categorized by the deterministic rules in
//                             lib/csv-import.js (no LLM)
//   • 6 months of balance snapshots for the net-worth chart
//
// The demo user's survey is marked complete so login lands on the dashboard.

const path = require('node:path');
const fs = require('node:fs');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const bcrypt = require('bcrypt');
const { pool } = require('../db');
const { encrypt } = require('../lib/crypto');
const { importCsv } = require('../lib/csv-import');
const { DEFAULT_CATEGORY_NAMES } = require('../lib/category-mapping');
const { detectRecurring } = require('../lib/recurring-detection');
const { syncDetectionResults } = require('../lib/recurring-persistence');
const { runDetectors } = require('../lib/findings/orchestrator');

const DEMO_EMAIL = 'demo@moneymind.local';
const DEMO_PASSWORD = 'demo-password-123';
const INVITE_CODE = 'DEMO-SEED-CODE';
const CSV_PATH = path.join(__dirname, '..', '..', 'demo-data', 'demo-transactions.csv');

const ACCOUNTS = [
  { key: 'Chase Checking',      plaid_account_id: 'demo-acct-chk', item: 'chase', name: 'Chase Total Checking',  type: 'depository', subtype: 'checking',    mask: '1182', current_balance: 3250.00,  available_balance: 3250.00 },
  { key: 'Chase Credit',        plaid_account_id: 'demo-acct-cc',  item: 'chase', name: 'Chase Freedom Unlimited', type: 'credit',     subtype: 'credit card', mask: '4409', current_balance: 842.50,   available_balance: null },
  { key: 'Wells Fargo Savings', plaid_account_id: 'demo-acct-sav', item: 'wells', name: 'Wells Fargo Way2Save',   type: 'depository', subtype: 'savings',     mask: '7781', current_balance: 12500.00, available_balance: 12500.00 },
];

const ITEMS = {
  chase: { institution_name: 'Chase',       item_id: 'demo-item-chase' },
  wells: { institution_name: 'Wells Fargo', item_id: 'demo-item-wells' },
};

async function applySchema(client) {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'schema.sql'), 'utf8');
  await client.query(sql);
}

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is not set. Copy web/.env.example to web/.env first.');
  }
  if (!process.env.ENCRYPTION_KEY) {
    throw new Error('ENCRYPTION_KEY is not set. Copy web/.env.example to web/.env and generate one.');
  }

  const { records, skipped, format } = importCsv(fs.readFileSync(CSV_PATH, 'utf8'));
  console.log(`[seed] parsed ${records.length} transactions from ${format} CSV` +
    (skipped.length ? ` (${skipped.length} skipped)` : ''));

  const client = await pool.connect();
  try {
    await applySchema(client);
    await client.query('BEGIN');

    // Fresh start — cascade-deletes any prior demo data.
    await client.query('DELETE FROM users WHERE email = $1', [DEMO_EMAIL]);
    await client.query(
      'INSERT INTO invite_codes (code) VALUES ($1) ON CONFLICT (code) DO NOTHING',
      [INVITE_CODE]
    );

    const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
    const { rows: userRows } = await client.query(
      `INSERT INTO users (email, password_hash, invite_code_used, privacy_policy_agreed_at, email_verified_at)
       VALUES ($1, $2, $3, NOW(), NOW()) RETURNING id`,
      [DEMO_EMAIL, passwordHash, INVITE_CODE]
    );
    const userId = userRows[0].id;

    // 5 default categories + settings.
    const categoryIdByName = new Map();
    for (let i = 0; i < DEFAULT_CATEGORY_NAMES.length; i++) {
      const { rows } = await client.query(
        `INSERT INTO categories (user_id, name, display_order) VALUES ($1, $2, $3) RETURNING id`,
        [userId, DEFAULT_CATEGORY_NAMES[i], i + 1]
      );
      categoryIdByName.set(DEFAULT_CATEGORY_NAMES[i], rows[0].id);
    }
    await client.query('INSERT INTO user_settings (user_id) VALUES ($1)', [userId]);

    // Completed survey so the survey gate lets the demo user into the dashboard.
    await client.query(
      `INSERT INTO survey_responses
         (user_id, age, life_stage, income_source, income_monthly, housing_situation,
          employer_benefits, primary_goal, stressors, completed_at)
       VALUES ($1, 20, 'both', 'job', 2400, 'rent', 'no',
               'Build an emergency fund and start investing', $2, NOW())`,
      [userId, ['debt', 'irregular_income']]
    );

    // Plaid items (fake encrypted tokens — never used; the demo makes no Plaid calls).
    const itemIdByKey = new Map();
    for (const [key, it] of Object.entries(ITEMS)) {
      const { rows } = await client.query(
        `INSERT INTO plaid_items (user_id, institution_name, access_token_encrypted, item_id, cursor)
         VALUES ($1, $2, $3, $4, NULL) RETURNING id`,
        [userId, it.institution_name, encrypt('demo-no-plaid-token'), it.item_id]
      );
      itemIdByKey.set(key, rows[0].id);
    }

    // Accounts.
    const accountByKey = new Map();
    for (const a of ACCOUNTS) {
      const { rows } = await client.query(
        `INSERT INTO accounts
           (user_id, plaid_item_id, plaid_account_id, name, type, subtype, mask,
            current_balance, available_balance, iso_currency_code)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'USD') RETURNING id`,
        [userId, itemIdByKey.get(a.item), a.plaid_account_id, a.name, a.type, a.subtype,
         a.mask, a.current_balance, a.available_balance]
      );
      accountByKey.set(a.key, { ...a, id: rows[0].id });
    }
    const defaultAccount = accountByKey.get('Chase Checking');

    // Transactions.
    let n = 0;
    for (const rec of records) {
      const acct = accountByKey.get(rec.account) || defaultAccount;
      await client.query(
        `INSERT INTO transactions
           (user_id, plaid_item_id, plaid_account_id, plaid_transaction_id,
            name, merchant_name, amount, iso_currency_code, date, authorized_date,
            pending, category_id, category_source)
         VALUES ($1,$2,$3,$4,$5,$6,$7,'USD',$8,$8,FALSE,$9,'plaid_mapped')`,
        [userId, itemIdByKey.get(acct.item), acct.plaid_account_id,
         `demo-tx-${n}`, rec.name, rec.merchantName, rec.amount, rec.date,
         categoryIdByName.get(rec.category) || categoryIdByName.get('Other')]
      );
      n++;
    }

    // Balance snapshots — 6 month-ends so the net-worth chart has a trend.
    // Savings climbs, credit-card balance drifts, checking holds steady.
    const snapMonths = ['2026-07-31', '2026-08-31', '2026-09-30', '2026-10-31', '2026-11-30', '2026-12-14'];
    const trend = {
      'Chase Checking':      [2900, 3050, 3120, 3180, 3210, 3250],
      'Wells Fargo Savings': [10500, 11000, 11400, 11850, 12200, 12500],
      'Chase Credit':        [610, 680, 720, 790, 810, 842.5],
    };
    for (const [key, series] of Object.entries(trend)) {
      const acct = accountByKey.get(key);
      for (let i = 0; i < snapMonths.length; i++) {
        const cents = Math.round(series[i] * 100);
        await client.query(
          `INSERT INTO balance_snapshots
             (user_id, account_id, snapshot_date, balance_cents, available_balance_cents, iso_currency_code)
           VALUES ($1,$2,$3,$4,$4,'USD')
           ON CONFLICT (user_id, account_id, snapshot_date) DO UPDATE
             SET balance_cents = EXCLUDED.balance_cents`,
          [userId, acct.id, snapMonths[i], cents]
        );
      }
    }

    await client.query('COMMIT');

    // Mirror the app's post-sync pipeline so the Subscription Audit and
    // Findings feed have data (these read persisted tables, not raw txns).
    const detected = await detectRecurring(userId);
    await syncDetectionResults(userId, detected);
    await runDetectors(userId);
    console.log(`[seed] detected ${detected.length} recurring charges; findings generated`);

    console.log('\n──────────────────────────────────────────────');
    console.log('  MoneyMind demo data seeded ✓');
    console.log('──────────────────────────────────────────────');
    console.log(`  Login:    ${DEMO_EMAIL}`);
    console.log(`  Password: ${DEMO_PASSWORD}`);
    console.log(`  Accounts: ${ACCOUNTS.length}   Transactions: ${records.length}`);
    console.log('  Start the app:  npm start   → http://localhost:3001');
    console.log('──────────────────────────────────────────────\n');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error('[seed] failed:', err.message);
  process.exit(1);
});
