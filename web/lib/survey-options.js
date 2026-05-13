// Onboarding-survey option lists. Single source of truth for radio,
// checkbox, and suggestion data shown on the survey screens.
//
// MUST stay in sync with the CHECK constraints in schema.sql
// (survey_responses table). If you add or remove a value here, update
// the corresponding CHECK so the DB rejects invalid writes too.
//
// `value` is what gets stored. `label` is what's rendered to the user.

module.exports = {
  lifeStage: [
    { value: 'in_school', label: 'In school full-time' },
    { value: 'both',      label: 'In school and working' },
    { value: 'working',   label: 'Working full-time' },
    { value: 'between',   label: 'Between things right now' },
  ],
  incomeSource: [
    { value: 'job',           label: 'A job' },
    { value: 'family',        label: 'Family support' },
    { value: 'financial_aid', label: 'Financial aid or scholarships' },
    { value: 'multiple',      label: 'Multiple sources' },
    { value: 'none',          label: 'No income right now' },
  ],
  housingSituation: [
    { value: 'rent',        label: 'I rent' },
    { value: 'own',         label: 'I own' },
    { value: 'with_family', label: 'I live with family' },
    { value: 'other',       label: 'Other' },
  ],
  employerBenefits: [
    { value: 'yes',      label: 'Yes' },
    { value: 'no',       label: 'No' },
    { value: 'not_sure', label: 'Not sure' },
  ],
  // Free-text field, but these get rendered as clickable chips that
  // pre-fill the text input. The user can edit before saving.
  goalSuggestions: [
    'Build an emergency fund',
    'Pay off debt',
    'Start investing',
    'Build credit',
    'Save for something specific',
  ],
};
