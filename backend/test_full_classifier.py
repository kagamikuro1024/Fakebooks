"""Replicate the full _classify_intent_with_llm call and print raw response."""
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
ROOT_DIR = BASE_DIR.parent
load_dotenv(ROOT_DIR / ".env", override=True)

import requests
from ai_server import (
    OPENAI_MODEL_NAME,
    OPENAI_BASE_URL,
    INTENT_ROUTING_SKILL,
    INTENT_VALUES,
    SORT_BY_VALUES,
    _is_reasoning_model,
)

system_prompt = (
    "You classify ONE customer message for a Vietnamese home-appliance sales chatbot. "
    "Return ONLY compact JSON with keys: intent, confidence, reason, searchQuery, sortBy. "
    f"Allowed intents: {', '.join(sorted(INTENT_VALUES))}. "
    "Vietnamese customers write informally...\n\n"
    "<intent_routing_skill>\n"
    f"{INTENT_ROUTING_SKILL}\n"
    "</intent_routing_skill>"
)

user_payload = {
    "message": "quat tran duoi 1tr",
    "recentHistory": [],
    "businessRules": {"allowCreateOrder": True, "activeOrderWorkflow": False},
    "matchingProducts": [],
}

reasoning = _is_reasoning_model(OPENAI_MODEL_NAME)
max_tokens_param = "max_completion_tokens" if reasoning else "max_tokens"
max_tokens_value = 1024 if reasoning else 260
payload = {
    "model": OPENAI_MODEL_NAME,
    "messages": [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": json.dumps(user_payload, ensure_ascii=False)},
    ],
    max_tokens_param: max_tokens_value,
}
if not reasoning:
    payload["temperature"] = 0

print(f"Model: {OPENAI_MODEL_NAME}")
print(f"Payload keys: {list(payload.keys())}")

response = requests.post(
    f"{OPENAI_BASE_URL.rstrip('/')}/chat/completions",
    json=payload,
    headers={"Authorization": f"Bearer {os.getenv('OPENAI_API_KEY')}", "Content-Type": "application/json"},
    timeout=20,
)
print(f"Status: {response.status_code}")
data = response.json()
print("Full response:")
print(json.dumps(data, indent=2, ensure_ascii=False))
content = data["choices"][0]["message"].get("content", "")
print(f"\nContent: {content!r}")
