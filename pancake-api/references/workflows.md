# Pancake Operational Workflows

Use this file when the task is not just "find the endpoint" but "perform the operation safely".

## 1. Generate a page access token

Use the user's `access_token` against the account-level API:

```bash
curl -sS -X POST 'https://pages.fm/api/v1/pages/{page_id}/generate_page_access_token?access_token=YOUR_USER_ACCESS_TOKEN'
```

Expected outcomes:

- success:
  response contains `page_access_token`
- admin failure:
  response may contain `{"message":"Thiếu quyền Admin","success":false}`

Interpretation:

- if admin failure occurs, the token is valid enough to reach the API but the user is not an admin of that page

## 2. List recent conversations for a page

Use the page token with the page-level conversations API:

```bash
curl -sS 'https://pages.fm/api/public_api/v2/pages/{page_id}/conversations?page_access_token=YOUR_PAGE_ACCESS_TOKEN'
```

Useful filters:

```bash
curl -sS 'https://pages.fm/api/public_api/v2/pages/{page_id}/conversations?page_access_token=YOUR_PAGE_ACCESS_TOKEN&unread_first=true'
curl -sS 'https://pages.fm/api/public_api/v2/pages/{page_id}/conversations?page_access_token=YOUR_PAGE_ACCESS_TOKEN&type=COMMENT'
```

What to extract:

- `conversation.id`
- `conversation.type`
- `conversation.updated_at`
- `conversation.snippet`
- `conversation.from.name`

Prefer the most recently updated inbound conversation when the task is to send a reply.

## 3. Fetch messages for one conversation

Before sending, inspect the thread:

```bash
curl -sS 'https://pages.fm/api/public_api/v1/pages/{page_id}/conversations/{conversation_id}/messages?page_access_token=YOUR_PAGE_ACCESS_TOKEN'
```

Check:

- latest inbound timestamp
- whether the conversation is `INBOX`
- whether prior outbound messages succeeded
- whether `can_inbox` is true in the payload

## 4. Send a plain inbox reply

For inbox threads, use:

```bash
curl -sS -X POST \
  'https://pages.fm/api/public_api/v1/pages/{page_id}/conversations/{conversation_id}/messages?page_access_token=YOUR_PAGE_ACCESS_TOKEN' \
  -H 'Content-Type: application/json' \
  -d '{"action":"reply_inbox","message":"YOUR_REPLY_TEXT"}'
```

Minimal rule:

- send `message` for text-only replies
- do not combine `message` and `content_ids` in the same request

Success shape:

```json
{"id":"MESSAGE_ID","success":true,"original_error":null}
```

## 5. Practical decision rule for replying

1. List conversations
2. Pick the freshest inbox conversation
3. Fetch its messages
4. Send with `action=reply_inbox`
5. If the API rejects the send, report the exact error and stop retrying until the cause is understood

## 6. Concrete examples from live use

These examples came from a real working session and are useful as known-good shapes.

Generate token:

```bash
curl -sS -X POST 'https://pages.fm/api/v1/pages/271873612667077/generate_page_access_token?access_token=YOUR_USER_ACCESS_TOKEN'
```

List conversations:

```bash
curl -sS 'https://pages.fm/api/public_api/v2/pages/949434838251404/conversations?page_access_token=YOUR_PAGE_ACCESS_TOKEN&unread_first=true'
```

Fetch messages:

```bash
curl -sS 'https://pages.fm/api/public_api/v1/pages/949434838251404/conversations/949434838251404_36431850946458140/messages?page_access_token=YOUR_PAGE_ACCESS_TOKEN'
```

Send inbox reply:

```bash
curl -sS -X POST \
  'https://pages.fm/api/public_api/v1/pages/949434838251404/conversations/949434838251404_36431850946458140/messages?page_access_token=YOUR_PAGE_ACCESS_TOKEN' \
  -H 'Content-Type: application/json' \
  -d '{"action":"reply_inbox","message":"Hello from Pancake API"}'
```
