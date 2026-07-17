#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REFS="$ROOT/references"

curl -sS https://developer.pancake.biz/openapi/openapi.yaml -o "$REFS/openapi.yaml"
curl -sS https://developer.pancake.biz/openapi/webhook.yaml -o "$REFS/webhook.yaml"
curl -sS 'https://docs.pancake.biz/pos/api/openapi.json?lang=en' -o "$REFS/pos-openapi.json"
python3 "$ROOT/scripts/build_index.py"
