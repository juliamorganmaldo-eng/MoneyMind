"""Provider-pluggable LLM categorizer.

- Only description and amount are sent to the model (no ids, no account info).
- API keys come ONLY from env vars ANTHROPIC_API_KEY / OPENAI_API_KEY.
- Results are cached in cache/llm_cache.json so re-runs cost nothing.
- '--provider mock' returns deterministic fake output for testing (no network).
"""
import hashlib, json, os, re
from rules_baseline import CATEGORIES

def _load_dotenv(path=".env"):
    if not os.path.exists(path):
        return
    with open(path) as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip().strip("'\""))


CACHE_PATH = os.path.join("cache", "llm_cache.json")


def load_prompt(path):
    with open(path) as f:
        return f.read()


def prompt_version(path):
    # e.g. prompts/v1.txt -> "v1". Plus a short hash so edits to v1 don't reuse stale cache.
    with open(path, "rb") as f:
        h = hashlib.sha256(f.read()).hexdigest()[:8]
    return f"{os.path.splitext(os.path.basename(path))[0]}-{h}"


def render(template, description, amount):
    # str.replace instead of .format so the JSON braces in the prompt are left alone
    return template.replace("{description}", description).replace("{amount}", str(amount))


# ---------- providers (SDKs imported lazily, only when used) ----------
def call_anthropic(model, prompt):
    import anthropic  # pip install anthropic
    client = anthropic.Anthropic(api_key=os.environ["ANTHROPIC_API_KEY"])
    msg = client.messages.create(model=model, max_tokens=100, temperature=0,
                                 messages=[{"role": "user", "content": prompt}])
    return msg.content[0].text


def call_openai(model, prompt):
    import openai  # pip install openai
    client = openai.OpenAI(api_key=os.environ["OPENAI_API_KEY"])
    resp = client.chat.completions.create(model=model, temperature=0,
                                          messages=[{"role": "user", "content": prompt}])
    return resp.choices[0].message.content


def call_mock(model, prompt):
    """Deterministic fake 'LLM' using keywords. Occasionally returns junk on purpose
    so the invalid-output fallback path gets exercised."""
    m = re.search(r"description: (.*)", prompt)
    d = (m.group(1) if m else "").upper()
    if "CHECK" in d:
        return "Sorry, I am not sure."  # invalid on purpose
    table = [("Eating Out", ["EATS", "DOORDASH", "TACO", "COFFEE", "STARBUCKS", "BURGER", "GRUBHUB", "MCDONALD", "CHIPOTLE"]),
             ("Gas", ["SHELL", "CHEVRON", "ARCO", "FUEL", "EXXON", "VALERO", "76 "]),
             ("Groceries", ["SAFEWAY", "TRADER", "WHOLEFDS", "KROGER", "COSTCO", "MKT", "MARKET", "INSTACART"]),
             ("Shopping", ["AMZN", "AMAZON", "TARGET", "BEST BUY", "IKEA", "NIKE", "ETSY"])]
    for cat, kws in table:
        if any(k in d for k in kws):
            return json.dumps({"category": cat, "confidence": 0.8})
    return json.dumps({"category": "Other", "confidence": 0.5})


PROVIDERS = {"anthropic": (call_anthropic, "ANTHROPIC_API_KEY"),
             "openai": (call_openai, "OPENAI_API_KEY"),
             "mock": (call_mock, None)}


def parse_output(text):
    """Return (category, confidence, flag). Invalid output -> ('Other', 0.0, 'invalid_output')."""
    try:
        m = re.search(r"\{.*\}", text or "", re.S)  # tolerate stray text / code fences
        data = json.loads(m.group(0))
        cat = data.get("category")
        conf = float(data.get("confidence", 0))
        if cat not in CATEGORIES or not 0 <= conf <= 1:
            raise ValueError
        return cat, conf, ""
    except Exception:
        return "Other", 0.0, "invalid_output"


class Classifier:
    def __init__(self, provider, model, prompt_path):
        _load_dotenv()
        if provider not in PROVIDERS:
            raise SystemExit(f"Unknown provider {provider}; choose {list(PROVIDERS)}")
        self.fn, key_env = PROVIDERS[provider]
        if key_env and not os.environ.get(key_env):
            raise SystemExit(f"Set the {key_env} environment variable first (never put keys in code).")
        self.provider, self.model = provider, model
        self.template = load_prompt(prompt_path)
        self.pversion = prompt_version(prompt_path)
        self.cache = json.load(open(CACHE_PATH)) if os.path.exists(CACHE_PATH) else {}

    def _key(self, description, amount):
        return json.dumps([self.provider, self.model, self.pversion, description, str(amount)])

    def classify(self, description, amount):
        k = self._key(description, amount)
        if k not in self.cache:
            raw = self.fn(self.model, render(self.template, description, amount))
            cat, conf, flag = parse_output(raw)
            self.cache[k] = {"category": cat, "confidence": conf, "flag": flag, "raw": raw}
        return self.cache[k]

    def save_cache(self):
        os.makedirs(os.path.dirname(CACHE_PATH), exist_ok=True)
        with open(CACHE_PATH, "w") as f:
            json.dump(self.cache, f, indent=1)

    def predict_rows(self, rows):
        out = {r["id"]: self.classify(r["description"], r["amount"]) for r in rows}
        self.save_cache()
        return out
