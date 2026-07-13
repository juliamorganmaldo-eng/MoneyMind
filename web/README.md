# MoneyMind

A personal finance tool I built to manage my own money — connecting to my bank via the Plaid API, automatically categorizing transactions, detecting anomalies, and surfacing plain-English insights about my spending.

MoneyMind started from a real problem: people I care about were struggling with basic financial literacy and had no judgment-free way to see where their money was going. I built this to change that.

> **Note:** MoneyMind runs locally by design. I chose not to host this as a multi-tenant app — I didn't want to be responsible for other people's financial data without enterprise-grade security infrastructure.

## What It Does

- **Transaction sync** — Connects to bank accounts via Plaid and pulls real transaction history
- **Auto-categorization** — Sorts transactions into categories automatically
- **Anomaly detection** — Flags unusually large charges compared to your median spend per category
- **Subscription audit** — Detects recurring charges, shows monthly and annualized totals
- **Net worth tracking** — Calculates assets vs. liabilities with a 12-month history chart
- **Budget alerts** — Alerts when you're approaching spending thresholds
- **Findings feed** — Surfaces actionable insights in plain English
- **Educational layer** — Term tooltips and "Why does this matter?" expandables throughout
- **Onboarding survey** — Personalizes tone and insights based on your financial situation

## Tech Stack

| Layer | Technology |
|---|---|
| Backend | Node.js, Express |
| Database | PostgreSQL |
| Templating | EJS |
| Bank data | Plaid API (Sandbox) |
| Auth | bcrypt, session-based |
| Encryption | AES-256-GCM (token encryption at rest) |
| Email | Resend |
| Testing | 228+ passing tests |

## Architecture Decisions

**Local-only by design.** An earlier version was deployed as a multi-tenant app with invite-only registration and email verification. I pulled it back to local-only after concluding I wasn't comfortable holding other people's financial data without proper infrastructure. The compliance burden of Plaid production access is real — I chose honesty over shipping fast.

**Deterministic rules over AI for financial insights.** Categorization and anomaly detection use fixed, auditable rules — not an LLM. When something affects someone's understanding of their money, the output needs to be predictable and explainable.

**Test-first discipline.** 228+ passing tests across auth, transaction sync, categorization, and the onboarding survey lifecycle.

## Running Locally

```bash
git clone https://github.com/juliamorganmaldo-eng/MoneyMindd.git
cd MoneyMindd
npm install
cp .env.example .env
# Fill in: DATABASE_URL, PLAID_CLIENT_ID, PLAID_SECRET_SANDBOX, SESSION_SECRET, ENCRYPTION_KEY
psql -U postgres -c "CREATE DATABASE moneymind_web;"
psql -U postgres -d moneymind_web -f schema.sql
npm start
# → http://localhost:3001
```

You'll need a free [Plaid developer account](https://dashboard.plaid.com/signup) for sandbox credentials. No real bank account required.

## About

Built by Julia Maldonado — sophomore studying Business Finance at Mesa San Diego Community College. I actively manage my own investment portfolio and am building toward a career in fintech.

[LinkedIn](https://www.linkedin.com/in/julia-maldonado) · [GitHub](https://github.com/juliamorganmaldo-eng)
