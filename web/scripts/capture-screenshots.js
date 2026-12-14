#!/usr/bin/env node
// Dev-only helper: logs in as the demo user and captures screenshots of the
// headline pages for the README. Drives the already-installed Google Chrome
// via puppeteer-core (install transiently with:  npm i --no-save puppeteer-core).
//
// Prereqs: app running on :3001 with `npm run seed` already applied.
//   node scripts/capture-screenshots.js

const path = require('node:path');
const puppeteer = require('puppeteer-core');

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const BASE = 'http://localhost:3001';
const OUT = path.join(__dirname, '..', '..', 'docs', 'screenshots');
const PAGES = [
  { path: '/dashboard', file: 'dashboard.png' },
  { path: '/net-worth', file: 'net-worth.png' },
  { path: '/subscriptions', file: 'subscriptions.png' },
  { path: '/findings', file: 'findings.png' },
];

(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    defaultViewport: { width: 1360, height: 900, deviceScaleFactor: 2 },
  });
  const page = await browser.newPage();

  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle2' });
  await page.type('input[name="email"]', 'demo@moneymind.local');
  await page.type('input[name="password"]', 'demo-password-123');
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'networkidle2' }),
    page.click('button[type="submit"]'),
  ]);

  for (const p of PAGES) {
    await page.goto(`${BASE}${p.path}`, { waitUntil: 'networkidle2' });
    await new Promise((r) => setTimeout(r, 800)); // let charts/fetches settle
    await page.screenshot({ path: path.join(OUT, p.file), fullPage: true });
    console.log('captured', p.file);
  }

  await browser.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
