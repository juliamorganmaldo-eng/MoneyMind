// Deterministic mapping from stressor-key → tone adjustments for
// recommendations. Read by the (future, Phase B) recommendation
// engine to soften wording on findings whose category overlaps a
// stressor the user flagged.
//
// PHASE A2 SCOPE: this file just needs to exist and be readable. The
// `softens` and `rewrites` action names are placeholders that Phase B
// will implement. No recommendation engine work in this phase.
//
// MUST stay in sync with the keys the survey sends in the `stressors`
// array — i.e., the values listed in views/onboarding/step.ejs's
// stressors checkbox group. If a key is added there, add it here
// too (with empty softens/rewrites if unknown effect).

const STRESSOR_TONE_RULES = {
  debt: {
    label: 'Debt I owe',
    softens: ['subscription_cut_with_debt_redirect', 'aggressive_payoff_suggestions'],
    rewrites: { duplicate_subscription: 'gentle_debt_aware' },
  },
  income_variable: {
    label: 'Income that goes up and down',
    softens: ['fixed_budget_framing'],
    rewrites: { budget_overrun: 'gentle_variable_income' },
  },
  family: {
    label: 'Family financial situation',
    softens: ['independence_assumptions'],
    rewrites: {},
  },
  school: {
    label: 'School/tuition costs',
    softens: ['discretionary_cut_suggestions'],
    rewrites: {},
  },
  housing: {
    label: 'Rent or housing costs',
    softens: ['fixed_cost_recommendations'],
    rewrites: {},
  },
  no_safety_net: {
    label: 'Not having a safety net',
    softens: ['investment_first_priority'],
    rewrites: {},
  },
  prefer_not_to_say: {
    label: 'Prefer not to say',
    softens: [],
    rewrites: {},
  },
};

module.exports = { STRESSOR_TONE_RULES };
