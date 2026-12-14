# MoneyMind categorization eval

> **⚠️ LABELS ARE A DRAFT.** Every `correct_category` in `eval_set.csv` was drafted by an assistant
> to save time. **Julia must review and fix every row** — labeling is your job, and the eval is only
> as good as the labels. All 100 rows are synthetic (fake merchants/amounts, no real data).

## What is an eval?
A fixed set of examples with the answers you *want*, plus a script that scores a categorizer
against them. It turns "the LLM seems better" into "the LLM gets 84% vs rules 61% on holdout."

## Files
- `eval_set.csv` – 100 synthetic transactions: `id, description, amount, plaid_category` (pipe-separated legacy Plaid path, empty = missing), `correct_category`, `holdout` (`dev`/`holdout`), `notes`.
- `rules_baseline.py` – Python port of the app's rules (first match wins).
- `llm_classifier.py` + `prompts/v1.txt` – LLM categorizer (anthropic / openai / mock), cached in `cache/`.
- `run_eval.py` – scores a method, prints metrics, saves to `results/`; also `compare`.
- `make_eval_set.py` – regenerates the draft CSV (**don't rerun after you start editing labels**; it overwrites them).

## Step 1 – Label
Open `eval_set.csv` in a spreadsheet. For each row, ask "what would *I* want in my budget?" and
fix `correct_category` (exactly one of: Eating Out, Gas, Groceries, Shopping, Other). Write your
reasoning for tricky rows in `notes` (e.g. "Target = Groceries when mostly food"). Write the rules
down so you label consistently.

## Step 2 – Run
```
python run_eval.py --method rules --split all          # baseline, no installs needed
python run_eval.py --method llm --provider mock --split dev   # test pipeline, no API cost
export ANTHROPIC_API_KEY=...    # or OPENAI_API_KEY; never paste keys into code
pip install anthropic           # or openai
python run_eval.py --method llm --provider anthropic --model <model-name> --prompt prompts/v1.txt --split dev
python run_eval.py compare results/<A>.json results/<B>.json
```
Results are cached by (provider, model, prompt version, description, amount), so reruns are free.
To try a new prompt, copy `prompts/v1.txt` to `prompts/v2.txt`, edit, and rerun on **dev**.

## Step 3 – Read the output
- **Accuracy** – share of rows correct.
- **Precision** for a category – when it predicted X, how often was X right.
- **Recall** – of the true X rows, how many it found. Low "Other" precision = lots of things dumped in Other.
- **Confusion matrix** – rows = what it should be, columns = what it said. Off-diagonal = mistakes.
- **Misclassified list** – read these! Often the *label* is wrong, not the model.
- `[invalid_output]` = the LLM returned junk and was forced to Other.

## Common mistakes
- **Tuning on holdout.** Iterate prompts on `dev` only. Run `holdout` once at the end and report that number.
- **Inconsistent labeling.** Same merchant type labeled differently in different rows → noisy scores.
- **Ambiguous merchants** (Target, Costco, Walgreens, 7-Eleven): decide a policy and note it; the descriptor alone may not be enough for anyone.
- **Class imbalance.** In real data "Other"/"Eating Out" may dominate; a model can look accurate by guessing them. Check per-category recall.
- **Treating one run as truth.** 30 holdout rows means each row = ~3 points. A 3-point difference is noise.

## Data privacy
Use only synthetic data. You may add real transactions from **your own** accounts only after
redacting them (no account numbers, names, locations you don't want stored). **Never use Tomren
client data.** Only `description` and `amount` are sent to the LLM.

## Later, in the app
Keep the rules as the default. If you add the LLM layer, store its result with
`category_source='llm'` (rules stay `category_source='rules'`) so you can audit and roll back.
