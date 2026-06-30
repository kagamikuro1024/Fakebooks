from __future__ import annotations

import json
import os
import sys
from pathlib import Path

import requests
from dotenv import load_dotenv


BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")


def main() -> int:
    api_key = (os.getenv("DEEPSEEK_API_KEY") or "").strip()
    base_url = (os.getenv("DEEPSEEK_BASE_URL") or "https://api.deepseek.com").rstrip("/")
    model = os.getenv("DEEPSEEK_MODEL") or "deepseek-chat"
    timeout = float(os.getenv("INTENT_LLM_TIMEOUT_SECONDS") or "10")

    if not api_key:
        print("DEEPSEEK_API_KEY is missing.")
        return 1

    payload = {
        "model": model,
        "messages": [
            {
                "role": "system",
                "content": "You are a concise assistant. Reply with one short Vietnamese sentence.",
            },
            {
                "role": "user",
                "content": "Xin chao, hay tra loi mot cau chao ngan gon.",
            },
        ],
        "temperature": 0,
        "max_tokens": 60,
    }

    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }

    print(f"POST {base_url}/chat/completions")
    print(f"model={model} timeout={timeout}s")

    try:
        response = requests.post(
            f"{base_url}/chat/completions",
            headers=headers,
            json=payload,
            timeout=timeout,
        )
        print(f"status={response.status_code}")
        response.raise_for_status()
        data = response.json()
        print(json.dumps(data, ensure_ascii=False, indent=2)[:4000])
        return 0
    except requests.Timeout as exc:
        print(f"TIMEOUT: {exc}")
        return 2
    except requests.RequestException as exc:
        print(f"REQUEST_ERROR: {type(exc).__name__}: {exc}")
        if exc.response is not None:
            print(f"response_status={exc.response.status_code}")
            print(exc.response.text[:4000])
        return 3
    except Exception as exc:
        print(f"UNEXPECTED_ERROR: {type(exc).__name__}: {exc}")
        return 4


if __name__ == "__main__":
    sys.exit(main())
