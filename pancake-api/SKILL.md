---
name: pancake-api
description: Use when working with the Pancake API or Pancake webhooks, including generating page access tokens, listing conversations, fetching messages, sending inbox replies, handling Messenger policy errors, locating request and response schemas, generating curl examples, or refreshing the bundled Pancake API docs from developer.pancake.biz.
---

# Pancake API

Use this skill when the task involves Pancake REST APIs or Pancake webhooks.

## Quick start

1. Read [references/endpoint-index.md](references/endpoint-index.md) for the compact REST endpoint inventory.
2. Read [references/webhook-index.md](references/webhook-index.md) for the webhook event inventory.
3. Read [references/workflows.md](references/workflows.md) when the task is operational, such as token generation, conversation lookup, or replying to a customer.
4. Read [references/troubleshooting.md](references/troubleshooting.md) when the user is stuck on shell usage or Pancake/Facebook delivery errors.
5. Open [references/openapi.yaml](references/openapi.yaml) or [references/webhook.yaml](references/webhook.yaml) only when you need exact parameter names, enums, request bodies, or response schemas.

## Authentication model

- `access_token`:
  Used only for account-level endpoints under `https://pages.fm/api/v1`, mainly:
  - `GET /pages`
  - `POST /pages/{page_id}/generate_page_access_token`
- `page_access_token`:
  Used for almost all page-level APIs under:
  - `https://pages.fm/api/public_api/v1`
  - `https://pages.fm/api/public_api/v2`
- Tokens are passed as query parameters. The docs do not use `Authorization` headers.

## Operational notes

- Public API rate limit from the docs: `5` calls per `page_id` per second.
- `page_access_token` is page-scoped.
- `GET /pages/{page_id}/avatar/{psid}` is documented as the only public endpoint without auth.
- The docs schema currently mixes `path` and `query` declarations in a few places. If something looks inconsistent, prefer the literal path shape shown in the endpoint URL and verify against the raw schema in `references/openapi.yaml`.
- For message sending, first inspect the conversation type and recent history. Use `reply_inbox` only for inbox conversations.
- For Messenger inbox sends, expect Facebook policy failures outside the allowed messaging window. Surface the API error clearly instead of retrying blindly.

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

## Refresh workflow

If you need the latest Pancake docs snapshot:

1. Run `scripts/refresh.sh`
2. Re-check `references/endpoint-index.md` and `references/webhook-index.md`

The refresh script re-downloads the upstream OpenAPI files and regenerates the compact indexes.
