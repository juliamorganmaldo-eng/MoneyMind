# MoneyMind

**A privacy-first personal finance app that turns raw bank transactions into plain-English insights — and exposes the same analysis engine as tools an AI assistant can call.**

MoneyMind connects to bank accounts (via Plaid) or imports CSV statements, categorizes every transaction with deterministic rules, and surfaces the things that actually matter: a subscription whose price quietly went up, a charge you're paying twice, a category you're overspending in, a savings goal you just hit.

> **Local-only by design.** An earlier version was deployed as a multi-tenant app. I pulled it back to local-only after concluding I wasn't comfortable holding other people's financial data without production-grade compliance infrastructure. Everything here runs on your own machine with synthetic demo data — no real bank account required.

![Dashboard](docs/screenshots/dashboard.png)

---

## Highlights

| | |
|---|---|
| 💸 **Subscription audit** | Detects recurring charges, flags price increases and duplicate subscriptions, and annualizes the cost. |
| 📈 **Net-worth tracking** | Assets vs. liabilities with a 6-month trend, classified from account type. |
| 🔎 **Findings feed** | Ranks insights (critical / tips / positive) — price hikes, new recurring charges, spending shifts, savings-goal progress. |
| 🏦 **Bank sync _or_ CSV import** | Plaid sandbox for live data, or import a real **Chase CSV export** — no bank needed for the demo. |
| 🤖 **MCP tools** | The same engine exposed as Model Context Protocol tools, so an AI assistant (e.g. Claude) can analyze your finances and draft dispute letters / cancellation emails. |

<p align="center">
  <img src="docs/screenshots/subscriptions.png" width="49%" alt="Subscription audit" />
  <img src="docs/screenshots/findings.png" width="49%" alt="Findings feed" />
</p>

---

## Architecture

MoneyMind is **two front-ends over one analysis core.** The categorization and
detection logic is deterministic and shared; each interface persists to the
store that fits it.

```
                 ┌─────────────────────────────────────────────┐
   Data in  ──▶  │  Plaid Sandbox API   │   CSV import          │
                 │  (live transactions) │   (Chase / generic)   │
                 └───────────┬──────────┴───────────┬───────────┘
                             ▼                       ▼
                 ┌─────────────────────────────────────────────┐
                 │   Shared analysis core (deterministic)       │
                 │   • category mapping (no LLM)                │
                 │   • recurring / duplicate / price-change     │
                 │   • findings detectors                       │
                 └───────────┬──────────────────────┬───────────┘
                             ▼                       ▼
                 ┌────────────────────┐   ┌──────────────────────┐
                 │  Web app           │   │  MCP server          │
                 │  Express + EJS     │   │  stdio tools for AI  │
                 │  PostgreSQL        │   │  SQLite              │
                 │  → dashboard UI    │   │  → draft emails,     │
                 │                    │   │    disputes, scripts │
                 └────────────────────┘   └──────────────────────┘
```

**Why deterministic rules instead of an LLM for categorization?** When output
affects someone's understanding of their own money, it needs to be predictable
and auditable. I kept the rules as the source of truth and built a separate
[eval harness](eval/) (rules vs. LLM, precision/recall/confusion matrix) to
measure — rather than assume — whether an LLM layer would actually help.

---

## Tech stack

| Layer | Technology |
|---|---|
| Web backend | Node.js, Express |
| Web database | PostgreSQL |
| MCP server | `@modelcontextprotocol/sdk`, Node's experimental `node:sqlite` |
| Templating | EJS |
| Bank data | Plaid API (Sandbox) + CSV importer |
| Auth | bcrypt, session-based, timing-equalized login |
| Secrets at rest | AES-256-GCM (Plaid token encryption) |
| AI drafting | Anthropic Claude (dispute letters, emails, phone scripts) |
| Eval | Python (synthetic dataset, precision/recall scoring) |
| Testing | `node:test` |

---

## Quickstart — web app (≈5 commands)

No bank account needed. The seed loads synthetic transactions and creates a demo login.

```bash
git clone https://github.com/juliamorganmaldo-eng/MoneyMindd.git && cd MoneyMindd/web
npm install
cp .env.example .env         # then set SESSION_SECRET + ENCRYPTION_KEY (generator one-liners are in the file)
createdb moneymind_web       # PostgreSQL; point DATABASE_URL at it in .env
npm run seed && npm start    # seeds demo data, then serves http://localhost:3001
```

Log in with:

```
demo@moneymind.local  /  demo-password-123
```

The schema is applied automatically on boot and by the seed — no manual migration step.

### Import a real Chase statement (optional)

The CSV importer (`web/lib/csv-import.js`) auto-detects Chase's credit-card and
checking export formats as well as a generic layout, and categorizes each row
deterministically. See `demo-data/chase-credit-sample.csv` for the expected shape.

---

## Quickstart — MCP server

Exposes 9 tools (transaction analysis + AI drafting) over stdio for an AI assistant.
Requires **Node ≥ 22** (for `node:sqlite`).

```bash
cd MoneyMindd
npm install
npm run seed                 # loads synthetic data into SQLite — no Plaid needed
```

Then register it with your MCP client (e.g. Claude Code's `.mcp.json`):

```json
{ "mcpServers": { "moneymind": {
  "command": "node", "args": ["--experimental-sqlite", "server.js"]
} } }
```

Tools include `detect_recurring_charges`, `find_duplicate_subscriptions`,
`detect_price_changes`, and `draft_dispute_letter` / `draft_email` / `draft_phone_script`.

---

## Testing

```bash
npm test            # from repo root: CSV importer + categorization rules (no DB needed)
cd web && npm test  # full web suite (requires PostgreSQL)
```

The importer and categorization tests are pure functions and run with zero setup.

---

## What I learned

- **Deterministic beats clever for money.** I resisted reaching for an LLM on the categorization hot-path and instead built an eval harness to prove the tradeoff with real metrics (accuracy, per-category recall, a confusion matrix). "The LLM seems better" became a number I could defend.
- **Multi-tenant isolation belongs in the schema, not just the app.** Transactions carry a composite foreign key `(user_id, plaid_account_id)` so a bug in application code *physically cannot* attach one user's transaction to another user's account. Categories use the same pattern.
- **Security details that don't show up in a demo.** AES-256-GCM encryption for Plaid tokens at rest, a timing-equalized login path (constant-time bcrypt compare whether or not the account exists) to avoid leaking which emails are registered, and idle-timeout + rate-limiting middleware.
- **Knowing when _not_ to ship.** Taking the app from multi-tenant back to local-only was the harder, more honest call — Plaid production access and custodying other people's financial data carry a real compliance burden I chose not to fake.
- **One engine, two surfaces — with an honest caveat.** Both the web UI and the MCP tools run the same deterministic analysis core. They do *not* yet share a data store: the web app persists to **PostgreSQL** and the MCP server to **SQLite**, so each is seeded independently today. **Known limitation / next step:** unify both on PostgreSQL behind a single data-access layer, so the MCP tools read and write the same accounts a logged-in user sees in the web app.

---

## Project layout

```
server.js        MCP server (9 tools)          web/        Express + PostgreSQL web app
db.js            SQLite store for MCP          eval/       Python categorization eval harness
scripts/         MCP seed + utilities          demo-data/  synthetic CSVs for the demo
```

---

## About

Built by **Julia Maldonado** — sophomore studying Business Finance at Mesa San Diego Community College. I actively manage my own investment portfolio and am building toward a career in fintech.

[LinkedIn](https://www.linkedin.com/in/julia-maldonado) · [GitHub](https://github.com/juliamorganmaldo-eng)

> MoneyMind provides analysis and education, not regulated financial advice.
