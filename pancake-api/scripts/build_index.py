#!/usr/bin/env python3

from __future__ import annotations

from collections import defaultdict
from pathlib import Path
import yaml


ROOT = Path(__file__).resolve().parent.parent
REFS = ROOT / "references"


def load_yaml(path: Path):
    with path.open("r", encoding="utf-8") as f:
        return yaml.safe_load(f)


def auth_name(operation: dict) -> str:
    security = operation.get("security") or []
    if not security:
        return "none"
    names = []
    for item in security:
        names.extend(item.keys())
    return ", ".join(names)


def required_params(operation: dict) -> list[str]:
    params = []
    for param in operation.get("parameters", []):
        if param.get("required"):
            params.append(f"{param['name']}({param['in']})")
    return params


def build_endpoint_index() -> str:
    spec = load_yaml(REFS / "openapi.yaml")
    server_fallback = [s.get("url", "") for s in spec.get("servers", [])]
    grouped: dict[str, list[dict]] = defaultdict(list)

    for path, methods in spec.get("paths", {}).items():
        for method, operation in methods.items():
            tag = (operation.get("tags") or ["Untagged"])[0]
            servers = operation.get("servers") or [{"url": server_fallback[0] if server_fallback else ""}]
            grouped[tag].append(
                {
                    "method": method.upper(),
                    "path": path,
                    "summary": operation.get("summary", ""),
                    "server": servers[0].get("url", ""),
                    "auth": auth_name(operation),
                    "required": required_params(operation),
                }
            )

    endpoint_count = sum(len(items) for items in grouped.values())
    lines = [
        "# Pancake REST Endpoint Index",
        "",
        f"Snapshot source: `https://developer.pancake.biz/openapi/openapi.yaml`",
        "",
        f"Total endpoints: `{endpoint_count}`",
        "",
        "Base URLs observed in schema:",
        "- `https://pages.fm/api/v1`",
        "- `https://pages.fm/api/public_api/v1`",
        "- `https://pages.fm/api/public_api/v2`",
        "",
        "Auth names are taken from the schema security definitions.",
        "",
    ]

    for tag in sorted(grouped):
        lines.append(f"## {tag}")
        lines.append("")
        for item in sorted(grouped[tag], key=lambda x: (x["path"], x["method"])):
            required = ", ".join(item["required"]) if item["required"] else "none"
            lines.append(
                f"- `{item['method']} {item['path']}`: {item['summary']} | "
                f"base `{item['server']}` | auth `{item['auth']}` | required `{required}`"
            )
        lines.append("")

    return "\n".join(lines).rstrip() + "\n"


def build_webhook_index() -> str:
    spec = load_yaml(REFS / "webhook.yaml")
    webhooks = spec.get("webhooks", {})
    lines = [
        "# Pancake Webhook Index",
        "",
        "Snapshot source: `https://developer.pancake.biz/openapi/webhook.yaml`",
        "",
        f"Total webhook event types: `{len(webhooks)}`",
        "",
    ]

    for name in sorted(webhooks):
        for method, operation in webhooks[name].items():
            schema = (
                operation.get("requestBody", {})
                .get("content", {})
                .get("application/json", {})
                .get("schema", {})
                .get("$ref", "inline")
            )
            lines.append(
                f"- `{method.upper()} webhook:{name}`: {operation.get('summary', '')} | payload `{schema}`"
            )

    lines.append("")
    lines.append("All webhook events are delivered as HTTP POST requests to your registered endpoint.")
    lines.append("")
    return "\n".join(lines)


def main() -> None:
    (REFS / "endpoint-index.md").write_text(build_endpoint_index(), encoding="utf-8")
    (REFS / "webhook-index.md").write_text(build_webhook_index(), encoding="utf-8")


if __name__ == "__main__":
    main()
