"""Rules baseline: a faithful Python port of MoneyMind's rules categorizer.
First matching rule wins. A pattern matches if it is a case-insensitive PREFIX
of Plaid's legacy category array; '*' matches any single segment."""
import csv

CATEGORIES = ["Eating Out", "Gas", "Groceries", "Shopping", "Other"]

RULES = [
    (["Food and Drink", "Groceries"], "Groceries"),
    (["Food and Drink", "Supermarkets"], "Groceries"),
    (["Shops", "Supermarkets and Groceries"], "Groceries"),
    (["Shops", "Food and Beverage Store"], "Groceries"),
    (["Travel", "Gas Stations"], "Gas"),
    (["Shops", "Gas Stations"], "Gas"),
    (["Service", "Gas Stations"], "Gas"),
    (["Food and Drink", "*"], "Eating Out"),
    (["Food and Drink"], "Eating Out"),
    (["Shops", "*"], "Shopping"),
    (["Shops"], "Shopping"),
    (["*"], "Other"),
]


def _matches(pattern, path):
    if len(path) < len(pattern):  # array must be at least as long as pattern
        return False
    return all(p == "*" or p.lower() == s.lower() for p, s in zip(pattern, path))


def categorize(plaid_path):
    """plaid_path: list of strings (may be empty/None). Returns one of CATEGORIES."""
    if not plaid_path:
        return "Other"
    for pattern, cat in RULES:
        if _matches(pattern, plaid_path):
            return cat
    return "Other"


def parse_plaid(cell):
    """CSV stores the path pipe-separated: 'Food and Drink|Restaurants'."""
    return [s.strip() for s in (cell or "").split("|") if s.strip()]


def load_rows(path="eval_set.csv", split="all"):
    with open(path, newline="") as f:
        rows = list(csv.DictReader(f))
    return rows if split == "all" else [r for r in rows if r["holdout"] == split]


def predict_rows(rows):
    """Used by run_eval.py. Returns {id: {'category':..., 'confidence':1.0, 'flag':''}}."""
    return {r["id"]: {"category": categorize(parse_plaid(r["plaid_category"])),
                      "confidence": 1.0, "flag": ""} for r in rows}


if __name__ == "__main__":
    for r in load_rows():
        print(r["id"], r["description"], "->", categorize(parse_plaid(r["plaid_category"])))
