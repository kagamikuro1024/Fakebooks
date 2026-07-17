---
name: pancake-api
description: "Use when working with Pancake Pages, Pancake POS, or Pancake webhooks: authentication, conversations, messages, customers, products, inventory, orders, addresses, statistics, request/response schemas, curl examples, and refreshing the bundled official API specifications."
version: 1.1.1
author: Hermes Agent
license: MIT
metadata:
  hermes:
    tags: [pancake, pos, pages, api, webhooks]
    related_skills: []
---

# Pancake API

Use this skill when the task involves Pancake Pages REST APIs, Pancake POS REST APIs, or Pancake webhooks. Keep Pages and POS credentials, hosts, and resource IDs separate.

`docs.pancake.biz` also contains user manuals for Landing, Storefront, Botcake, CRM, Fintab, and Pancake Work. The API catalog linked from that site is Pancake POS; the separate Pancake Pages API source is `developer.pancake.biz`.

## Quick start

1. Read [references/endpoint-index.md](references/endpoint-index.md) for the compact Pages endpoint inventory.
2. Read [references/pos-endpoint-index.md](references/pos-endpoint-index.md) for all POS operations, what each does, inputs, request bodies, and response outlines. Resolve named bodies in [references/pos-schema-index.md](references/pos-schema-index.md).
3. Read [references/media-messaging.md](references/media-messaging.md) for the upload-then-send image/file flow and the `message`/`content_ids` restriction.
4. Read [references/webhook-index.md](references/webhook-index.md) for the Pages webhook event inventory.
5. Read [references/workflows.md](references/workflows.md) for operational flows such as token generation, conversation lookup, replying, product lookup, or POS order creation.
6. Read [references/single-product-sales-lifecycle.md](references/single-product-sales-lifecycle.md) for the project-specific sales state and delivery rules.
7. Read [references/troubleshooting.md](references/troubleshooting.md) for shell usage and Pancake/Facebook delivery errors.
8. Open `references/openapi.yaml`, `references/webhook.yaml`, or `references/pos-openapi.json` only for exact enums, examples, descriptions, and deeply nested schemas.

## Authentication model

First identify the product from the host; token names are not interchangeable.

- `access_token`:
  Used only for account-level endpoints under `https://pages.fm/api/v1`, mainly:
  - `GET /pages`
  - `POST /pages/{page_id}/generate_page_access_token`
- `page_access_token`:
  Used for almost all page-level APIs under:
  - `https://pages.fm/api/public_api/v1`
  - `https://pages.fm/api/public_api/v2`
- Pages tokens are passed as query parameters. The docs do not use `Authorization` headers.
- Pancake POS uses `api_key` as a query parameter at `https://pos.pages.fm/api/v1`. Create it under **Settings → Application → API KEY**.

## Operational notes

- Public API rate limit from the docs: `5` calls per `page_id` per second.
- POS resources are generally scoped by numeric `shop_id`; use verified IDs returned by the API, never inferred names or local IDs.
- `page_access_token` is page-scoped.
- `GET /pages/{page_id}/avatar/{psid}` is documented as the only public endpoint without auth.
- The docs schema currently mixes `path` and `query` declarations in a few places. If something looks inconsistent, prefer the literal path shape shown in the endpoint URL and verify against the raw schema in `references/openapi.yaml`.
- For message sending, first inspect the conversation type and recent history. Use `reply_inbox` only for inbox conversations.
- For Messenger inbox sends, expect Facebook policy failures outside the allowed messaging window. Surface the API error clearly instead of retrying blindly.
- For product introductions, prefer `product.image`, fall back to the variation's first `images[]` URL, then send text first and uploaded media second. Pancake rejects `message` and `content_ids` in one request.

## Practical workflow

For common live operations, follow [references/workflows.md](references/workflows.md):

- generate `page_access_token`
- list recent conversations
- fetch one conversation's messages
- send a plain inbox reply
- verify whether a send failure is due to Messenger policy

For shell mistakes and common API failures, use [references/troubleshooting.md](references/troubleshooting.md).

## Bundled sources

- REST docs source: `https://developer.pancake.biz/openapi/openapi.yaml`
- Webhook docs source: `https://developer.pancake.biz/openapi/webhook.yaml`
- POS docs: `https://docs.pancake.biz/pos/api/`
- POS schema: `https://docs.pancake.biz/pos/api/openapi.json?lang=en`

## Refresh workflow

If you need the latest Pancake docs snapshot:

1. Run `scripts/refresh.sh`
2. Re-check `references/endpoint-index.md`, `references/webhook-index.md`, and both POS indexes.

The refresh script re-downloads the upstream OpenAPI files and regenerates the compact indexes.
