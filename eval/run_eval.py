"""Run an eval and print/save metrics.

  python run_eval.py --method rules --split all
  python run_eval.py --method llm --provider mock --model fake --prompt prompts/v1.txt --split dev
  python run_eval.py compare results/A.json results/B.json
"""
import argparse, csv, json, os, sys
from datetime import datetime
from rules_baseline import CATEGORIES, load_rows, predict_rows as rules_predict


def metrics(rows, preds):
    gold = {r["id"]: r["correct_category"] for r in rows}
    conf = {g: {p: 0 for p in CATEGORIES} for g in CATEGORIES}  # conf[expected][predicted]
    for i, g in gold.items():
        conf[g][preds[i]["category"]] += 1
    correct = sum(conf[c][c] for c in CATEGORIES)
    per = {}
    for c in CATEGORIES:
        tp = conf[c][c]
        pred_n = sum(conf[g][c] for g in CATEGORIES)
        gold_n = sum(conf[c].values())
        per[c] = {"precision": tp / pred_n if pred_n else None,
                  "recall": tp / gold_n if gold_n else None, "support": gold_n}
    return {"accuracy": correct / len(rows) if rows else 0, "n": len(rows),
            "per_category": per, "confusion": conf}


def fmt(x):
    return "  n/a" if x is None else f"{x:5.2f}"


def report(rows, preds, m):
    print(f"\nAccuracy: {m['accuracy']:.1%}  ({round(m['accuracy']*m['n'])}/{m['n']})\n")
    print(f"{'category':<12} {'prec':>5} {'recall':>6} {'n':>4}")
    for c, v in m["per_category"].items():
        print(f"{c:<12} {fmt(v['precision'])} {fmt(v['recall']):>6} {v['support']:>4}")
    short = [c[:8] for c in CATEGORIES]
    print("\nConfusion matrix (rows = expected, cols = predicted):")
    print(" " * 12 + "".join(f"{s:>10}" for s in short))
    for g in CATEGORIES:
        print(f"{g:<12}" + "".join(f"{m['confusion'][g][p]:>10}" for p in CATEGORIES))
    wrong = [r for r in rows if preds[r["id"]]["category"] != r["correct_category"]]
    print(f"\nMisclassified ({len(wrong)}):")
    for r in wrong:
        p = preds[r["id"]]
        flag = f" [{p['flag']}]" if p.get("flag") else ""
        print(f"  {r['id']}  {r['description']:<28} expected={r['correct_category']:<11} predicted={p['category']}{flag}")


def save(args, rows, preds, m):
    os.makedirs("results", exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    tag = "rules" if args.method == "rules" else f"llm-{args.provider}-{args.model}-{os.path.basename(args.prompt).rsplit('.',1)[0]}"
    base = os.path.join("results", f"{stamp}_{tag}_{args.split}".replace("/", "-"))
    with open(base + ".json", "w") as f:
        json.dump({"run": vars(args), "time": stamp, "metrics": m, "predictions": preds}, f, indent=1)
    with open(base + ".csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["id", "description", "amount", "expected", "predicted", "confidence", "flag"])
        for r in rows:
            p = preds[r["id"]]
            w.writerow([r["id"], r["description"], r["amount"], r["correct_category"], p["category"], p["confidence"], p.get("flag", "")])
    print(f"\nSaved {base}.json and .csv")


def compare(a_path, b_path):
    a, b = (json.load(open(p)) for p in (a_path, b_path))
    print(f"A: {a_path}\nB: {b_path}\n")
    print(f"{'':<12} {'A':>8} {'B':>8}")
    print(f"{'accuracy':<12} {a['metrics']['accuracy']:>8.1%} {b['metrics']['accuracy']:>8.1%}")
    for c in CATEGORIES:
        ra, rb = a["metrics"]["per_category"][c]["recall"], b["metrics"]["per_category"][c]["recall"]
        print(f"{'rec '+c[:8]:<12} {fmt(ra):>8} {fmt(rb):>8}")
    if a["run"].get("split") != b["run"].get("split"):
        print("\nWARNING: runs used different splits; numbers are not directly comparable.")
    common = sorted(set(a["predictions"]) & set(b["predictions"]))
    diff = [i for i in common if a["predictions"][i]["category"] != b["predictions"][i]["category"]]
    print(f"\nRows where A and B disagree ({len(diff)}):")
    for i in diff:
        print(f"  {i}: A={a['predictions'][i]['category']:<11} B={b['predictions'][i]['category']}")


def main():
    if len(sys.argv) > 1 and sys.argv[1] == "compare":
        if len(sys.argv) != 4:
            sys.exit("usage: python run_eval.py compare A.json B.json")
        return compare(sys.argv[2], sys.argv[3])
    ap = argparse.ArgumentParser()
    ap.add_argument("--method", choices=["rules", "llm"], required=True)
    ap.add_argument("--provider", default="mock", help="anthropic | openai | mock")
    ap.add_argument("--model", default="mock-1")
    ap.add_argument("--prompt", default="prompts/v1.txt")
    ap.add_argument("--split", choices=["dev", "holdout", "all"], default="dev")
    ap.add_argument("--data", default="eval_set.csv")
    args = ap.parse_args()
    rows = load_rows(args.data, args.split)
    if args.method == "rules":
        preds = rules_predict(rows)
    else:
        from llm_classifier import Classifier  # lazy: rules mode needs nothing extra
        preds = Classifier(args.provider, args.model, args.prompt).predict_rows(rows)
    m = metrics(rows, preds)
    report(rows, preds, m)
    save(args, rows, preds, m)


if __name__ == "__main__":
    main()
