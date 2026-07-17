#!/usr/bin/env python3

from __future__ import annotations

from collections import defaultdict
import json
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


def one_line(value: str) -> str:
    return " ".join((value or "").split()).replace("|", "\\|")


def schema_label(schema: dict, depth: int = 0) -> str:
    if not schema:
        return "unspecified"
    if "$ref" in schema:
        return schema["$ref"].rsplit("/", 1)[-1]
    if "oneOf" in schema or "anyOf" in schema:
        key = "oneOf" if "oneOf" in schema else "anyOf"
        return " | ".join(schema_label(item, depth) for item in schema[key])
    kind = schema.get("type") or ("object" if "properties" in schema else "value")
    if kind == "array":
        return f"array<{schema_label(schema.get('items', {}), depth + 1)}>"
    if kind != "object" or depth >= 2:
        enum = schema.get("enum")
        return f"{kind} enum={enum}" if enum else kind
    required = set(schema.get("required", []))
    fields = [
        f"{name}{'*' if name in required else '?'}: {schema_label(field, depth + 1)}"
        for name, field in schema.get("properties", {}).items()
    ]
    additional = schema.get("additionalProperties")
    if additional:
        label = schema_label(additional, depth + 1) if isinstance(additional, dict) else "value"
        fields.append(f"[key]: {label}")
    return "object{" + ", ".join(fields) + "}"


def resolve_ref(spec: dict, value: dict) -> dict:
    ref = value.get("$ref") if isinstance(value, dict) else None
    if not ref or not ref.startswith("#/"):
        return value
    resolved = spec
    for part in ref[2:].split("/"):
        resolved = resolved[part.replace("~1", "/").replace("~0", "~")]
    return resolved


def operation_parameters(spec: dict, path_item: dict, operation: dict) -> list[str]:
    params = [*path_item.get("parameters", []), *operation.get("parameters", [])]
    result = []
    for raw_param in params:
        param = resolve_ref(spec, raw_param)
        marker = "required" if param.get("required") else "optional"
        schema = schema_label(param.get("schema", {}))
        detail = one_line(param.get("description", ""))
        line = f"`{param.get('name')}` ({param.get('in')}, {marker}, {schema})"
        result.append(f"{line} — {detail}" if detail else line)
    return result


def content_schemas(content: dict) -> str:
    if not content:
        return "no documented body"
    return "; ".join(
        f"`{media_type}` {schema_label(media.get('schema', {}))}"
        for media_type, media in content.items()
    )


def build_pos_endpoint_index() -> str:
    spec = json.loads((REFS / "pos-openapi.json").read_text(encoding="utf-8"))
    methods = {"get", "post", "put", "patch", "delete", "head", "options"}
    grouped: dict[str, list[tuple[str, str, dict, dict]]] = defaultdict(list)
    for path, path_item in spec.get("paths", {}).items():
        for method, operation in path_item.items():
            if method.lower() in methods:
                tag = (operation.get("tags") or ["Untagged"])[0]
                grouped[tag].append((path, method.upper(), path_item, operation))

    count = sum(map(len, grouped.values()))
    lines = [
        "# Pancake POS Endpoint Reference",
        "",
        "Snapshot source: `https://docs.pancake.biz/pos/api/openapi.json?lang=en`",
        "",
        f"Operations: `{count}` | Base URL: `https://pos.pages.fm/api/v1` | Auth: `api_key` query parameter unless an operation says otherwise.",
        "",
        "Legend: `*` means a required object field; `?` means optional. The schema is a compact outline; consult `pos-openapi.json` for descriptions, examples, and deeply nested fields.",
        "",
    ]
    for tag in sorted(grouped):
        lines.extend((f"## {tag}", ""))
        for path, method, path_item, operation in sorted(grouped[tag], key=lambda item: (item[0], item[1])):
            summary = one_line(operation.get("summary", ""))
            description = one_line(operation.get("description", ""))
            lines.append(f"### `{method} {path}` — {summary}")
            lines.append(f"Does: {description if description and description != summary else summary}")
            params = operation_parameters(spec, path_item, operation)
            lines.append("Expects:")
            lines.extend(f"- {param}" for param in params)
            body = resolve_ref(spec, operation.get("requestBody", {}))
            if body:
                marker = "required" if body.get("required") else "optional"
                lines.append(f"- body ({marker}): {content_schemas(body.get('content', {}))}")
            if not params and not body:
                lines.append("- no documented inputs beyond authentication")
            lines.append("Returns:")
            for status, raw_response in operation.get("responses", {}).items():
                response = resolve_ref(spec, raw_response)
                desc = one_line(response.get("description", ""))
                lines.append(f"- `{status}` {desc}: {content_schemas(response.get('content', {}))}")
            lines.append("")
    return "\n".join(lines).rstrip() + "\n"


def build_pos_schema_index() -> str:
    spec = json.loads((REFS / "pos-openapi.json").read_text(encoding="utf-8"))
    schemas = spec.get("components", {}).get("schemas", {})
    lines = [
        "# Pancake POS Schema Index",
        "",
        "Compact definitions for named request and response objects in `pos-endpoint-index.md`.",
        "Required fields end in `*`; optional fields end in `?`. Use `pos-openapi.json` for field descriptions, formats, examples, and deeper nesting.",
        "",
    ]
    for name, schema in sorted(schemas.items()):
        description = one_line(schema.get("description", ""))
        lines.append(f"## `{name}`")
        if description:
            lines.append(description)
        lines.extend((f"`{schema_label(schema)}`", ""))
    return "\n".join(lines).rstrip() + "\n"


def main() -> None:
    (REFS / "endpoint-index.md").write_text(build_endpoint_index(), encoding="utf-8")
    (REFS / "webhook-index.md").write_text(build_webhook_index(), encoding="utf-8")
    (REFS / "pos-endpoint-index.md").write_text(build_pos_endpoint_index(), encoding="utf-8")
    (REFS / "pos-schema-index.md").write_text(build_pos_schema_index(), encoding="utf-8")


if __name__ == "__main__":
    main()
