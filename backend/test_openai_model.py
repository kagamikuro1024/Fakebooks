"""Debug why the configured OpenAI model returns 400."""
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
ROOT_DIR = BASE_DIR.parent
load_dotenv(ROOT_DIR / ".env", override=True)

import requests

model = os.getenv("OPENAI_MODEL", "gpt-4.1-nano")
base_url = os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1").rstrip("/")
api_key = os.getenv("OPENAI_API_KEY", "")

reasoning = any(p in model.lower() for p in ("gpt-5", "o1", "o3", "o4"))
max_tokens_param = "max_completion_tokens" if reasoning else "max_tokens"
payload = {
    "model": model,
    "messages": [
        {"role": "system", "content": "Return only compact JSON with keys: intent, confidence, reason, searchQuery, sortBy."},
        {"role": "user", "content": "quat tran duoi 1tr"},
    ],
    max_tokens_param: 260,
}
if not reasoning:
    payload["temperature"] = 0

print(f"Model: {model}")
print(f"Base URL: {base_url}")
print(f"Key present: {bool(api_key)}")

try:
    response = requests.post(
        f"{base_url}/chat/completions",
        json=payload,
        headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
        timeout=20,
    )
    response.raise_for_status()
    print("SUCCESS")
    print(response.json()["choices"][0]["message"]["content"])
except requests.HTTPError as exc:
    print(f"HTTP ERROR: {exc.response.status_code}")
    try:
        print(exc.response.json())
    except Exception:
        print(exc.response.text)
except Exception as exc:
    print(f"ERROR: {type(exc).__name__}: {exc}")
