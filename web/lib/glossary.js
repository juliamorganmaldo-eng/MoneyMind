/**
 * Glossary of financial terms used in MoneyMind.
 *
 * Single source of truth for all term definitions. Adding a new term means
 * adding one entry here — no migrations, no DB changes, no extra wiring.
 *
 * Each entry has:
 *   - short: 1-2 sentences. Shows in the tooltip on hover/tap.
 *   - long:  2-3 paragraphs. Shows when user clicks "Learn more".
 *   - learnMoreUrl: optional external link for users who want to go deeper.
 *
 * Style guide for writing entries:
 *   - Plain English. No jargon used to define jargon.
 *   - "You" not "the user".
 *   - Concrete examples over abstract definitions when possible.
 *   - Honest about tradeoffs and limits — this is a judgment-free app.
 */

const glossary = {
  apr: {
    term: 'APR',
    short: 'Annual Percentage Rate — the yearly cost of borrowing money, expressed as a percentage of what you owe.',
    long: `APR stands for Annual Percentage Rate. It's how much it costs you, per year, to borrow money — shown as a percentage of the amount you owe.

If you have $1,000 on a credit card with a 22% APR, that means you'd pay about $220 in interest over a year if you didn't pay any of it down. Credit card APRs are usually 15–30%. Student loans are typically 4–8%. Mortgages right now are around 6–7%.

The higher the APR, the more expensive the debt. That's why high-APR debt (anything above 8%) usually gets paid off before investing — you're guaranteed to "earn" that APR by not paying it.`,
  },

  apy: {
    term: 'APY',
    short: 'Annual Percentage Yield — how much your money grows per year in a savings or investment account, including compounding.',
    long: `APY stands for Annual Percentage Yield. It tells you how much your money grows over a year in a savings or investment account.

The "Y" (yield) makes APY different from APR. APY includes compounding — meaning the interest you earn also earns interest. APR doesn't.

A high-yield savings account today might offer 4–5% APY. The S&P 500 has historically averaged about 10% per year before inflation, or about 7% after. Higher APY usually means more risk — savings accounts are guaranteed, stocks aren't.`,
  },

  compoundInterest: {
    term: 'compound interest',
    short: 'Earning interest on the interest you already earned. Small amounts grow into big ones over long timeframes.',
    long: `Compound interest is when the interest you've already earned starts earning its own interest. It sounds boring; it's actually the most important concept in personal finance.

Example: $100 invested at 7% per year becomes $107 after year 1. In year 2, you earn 7% on $107 — not $100 — so you have $114.49. By year 30, that original $100 is worth about $761. You didn't add any new money. The growth came from interest earning interest.

This is why starting early matters more than starting big. Someone who invests $100/month from age 20 to 30 and then stops will likely have more at retirement than someone who invests $100/month from age 30 to 65 — because the early money had more years to compound.`,
  },

  expenseRatio: {
    term: 'expense ratio',
    short: 'The yearly fee a fund charges, shown as a percentage of what you have invested.',
    long: `An expense ratio is the annual fee charged by a mutual fund or ETF (exchange-traded fund) for managing your money.

If a fund has a 0.5% expense ratio and you have $10,000 invested, you're paying $50 per year — taken automatically out of the fund's returns. You never see a bill, but the money is gone.

This sounds tiny, but it adds up. A 1% expense ratio over 30 years can cost you tens of thousands of dollars compared to a 0.05% fund. That's why low-cost index funds (often 0.03–0.10%) are usually preferred over actively managed funds (often 0.5–1.5%).`,
  },

  fourOhOneK: {
    term: '401(k)',
    short: 'A retirement account through your job. Money goes in before taxes, grows tax-deferred, and you pay taxes when you take it out at retirement.',
    long: `A 401(k) is a retirement account that you contribute to through your employer. Money is taken from your paycheck before taxes are calculated, which means contributing reduces your taxable income for the year.

Your money grows inside the account without being taxed. You only pay taxes when you withdraw it at retirement (typically after age 59½). Withdrawing early usually triggers a 10% penalty plus regular taxes.

Many employers offer a "match" — they add money to your 401(k) when you contribute. If your employer matches 50% up to 6% of your salary, that's free money. Always contribute at least enough to get the full match — it's the best return you'll ever get.

In 2026, you can contribute up to $23,500 per year to a 401(k) (or $31,000 if you're 50+).`,
  },

  rothIra: {
    term: 'Roth IRA',
    short: 'A retirement account you open yourself. You pay taxes now, but withdrawals at retirement are completely tax-free.',
    long: `A Roth IRA is a retirement account you open on your own (not through an employer). The "Roth" part means you contribute money you've already paid taxes on — and in exchange, all the growth and all the withdrawals at retirement are tax-free.

This is especially valuable when you're young and likely in a lower tax bracket than you'll be later. You're paying today's lower tax rate now, and skipping whatever your future higher tax rate would be.

In 2026, you can contribute up to $7,000 per year to a Roth IRA ($8,000 if you're 50+). There are income limits — if you earn over about $165,000 as a single filer, your contribution starts to phase out.

You can also withdraw the money you contributed (not the growth) at any time, penalty-free. That makes a Roth more flexible than a 401(k) if you're worried about needing the money.`,
  },

  traditionalIra: {
    term: 'Traditional IRA',
    short: 'A retirement account you open yourself. Contributions may reduce your taxes now, but you pay taxes on withdrawals at retirement.',
    long: `A Traditional IRA is the older sibling of the Roth IRA. You open it yourself (not through an employer), and contributions may be tax-deductible — meaning they reduce your taxable income for the year.

The tradeoff: you pay regular income tax on every dollar you withdraw at retirement, including all the growth.

Whether a Traditional or Roth IRA is better depends mostly on whether you expect to be in a higher tax bracket now or at retirement. Most college students and early-career workers will be in a higher bracket later, which makes Roth the more common choice for that age group.

The contribution limit is the same as a Roth — $7,000 per year in 2026 ($8,000 if 50+) — and the limit is shared across both types of IRA combined.`,
  },

  employerMatch: {
    term: 'employer match',
    short: 'Money your company adds to your 401(k) when you contribute. The closest thing to free money in personal finance.',
    long: `An employer match is when your company contributes money to your 401(k) based on what you contribute yourself. It's part of your compensation that you only get if you participate.

Common formulas: "50% match up to 6%" means if you contribute 6% of your salary, your employer adds 3%. "100% match up to 4%" means if you contribute 4%, your employer matches it dollar-for-dollar.

If you make $50,000 and your employer matches 50% up to 6%, contributing 6% ($3,000) gets you another $1,500 from your employer. Not contributing leaves that $1,500 on the table — every year.

This is why the employer match is the #1 priority in most "where should my money go" rankings, ahead of even paying off debt or building an emergency fund. It's a guaranteed 50–100% return that doesn't exist anywhere else.`,
  },

  emergencyFund: {
    term: 'emergency fund',
    short: 'Cash set aside for unexpected expenses — job loss, medical bills, car repairs. Usually 3–6 months of essential expenses.',
    long: `An emergency fund is money you keep accessible for unexpected expenses. Job loss, a medical bill, a car repair, a broken laptop you need for school — life happens.

The standard recommendation is 3–6 months of essential expenses (rent, food, utilities, transportation, minimum debt payments). Three months is the floor for most people; six months is recommended if your income is unstable or you have dependents.

The money should be in a high-yield savings account (HYSA), not invested. The whole point is that it's there when you need it — investing it means it might be worth less at the moment of an emergency, which is exactly when you can't afford that.

Without an emergency fund, an unexpected expense usually goes on a credit card, which then becomes high-interest debt, which then becomes a much bigger problem.`,
  },

  hysa: {
    term: 'HYSA',
    short: 'High-Yield Savings Account — a regular savings account that pays significantly more interest than a typical bank account.',
    long: `A High-Yield Savings Account (HYSA) is a savings account that pays meaningfully higher interest than a traditional bank's savings account.

A typical big-bank savings account pays around 0.01–0.05% APY. A typical HYSA pays 4–5% APY. On $5,000 in savings, that's the difference between $2.50 per year and $225 per year.

HYSAs are usually offered by online-only banks (Ally, Marcus, SoFi, Discover, etc.) or as a feature of brokerages (Fidelity, Schwab). They're FDIC-insured up to $250,000 just like any other bank account.

This is the right place to keep your emergency fund and any short-term savings (under 3–5 years). Longer than that, you're usually better off investing because the rate of return — even after compounding — won't keep up with inflation forever.`,
  },

  principalVsInterest: {
    term: 'principal vs. interest',
    short: 'Principal is the original amount you borrowed. Interest is what you pay the lender for borrowing it.',
    long: `When you take out a loan, your monthly payment is split into two parts: principal and interest.

Principal is the actual amount you originally borrowed. Paying principal reduces your debt.

Interest is what you pay the lender for the privilege of borrowing. Paying interest doesn't reduce your debt — it's just a cost.

Early in a loan, most of each payment goes to interest because the balance is high. As you pay down the balance, more of each payment goes to principal. This is called amortization.

This matters for two reasons. First, it's why making extra payments early in a loan saves much more money than later — early extra payments hit principal that would otherwise rack up years of interest. Second, it's why the "minimum payment" on a credit card barely makes a dent — it's mostly going to interest.`,
  },

  netWorth: {
    term: 'net worth',
    short: 'What you own minus what you owe. The single best snapshot of your overall financial health.',
    long: `Net worth is the simplest measure of your overall financial situation: add up everything you own (cash, investments, car, home, retirement accounts) and subtract everything you owe (credit cards, student loans, car loan, mortgage).

A positive net worth means your assets are bigger than your debts. A negative net worth means the opposite — common and not shameful, especially for college students with student loans and not many savings yet.

The number itself matters less than the trend. Net worth growing month over month means you're moving in the right direction, even if the absolute number is still small or negative.

Net worth is more honest than checking accounts or salary because it captures the full picture. A high earner with high spending and high debt can have lower net worth than a modest earner who saves consistently.`,
  },
};

/**
 * Look up a glossary term by key.
 * Returns null if not found, so callers can decide how to handle missing terms.
 */
function getTerm(key) {
  return glossary[key] || null;
}

/**
 * Get all glossary terms (for an admin/debug view, or for a future glossary page).
 */
function getAllTerms() {
  return Object.entries(glossary).map(([key, value]) => ({ key, ...value }));
}

module.exports = { glossary, getTerm, getAllTerms };
