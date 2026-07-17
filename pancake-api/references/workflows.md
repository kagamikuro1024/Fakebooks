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

### Product introductions with images

1. Resolve the live POS variation and prefer `product.image`, falling back to `variation.images[0]`.
2. Send the introduction text normally.
3. Upload the image through `POST /pages/{page_id}/upload_contents`.
4. Send the returned ID in a second request using `content_ids` only.

Do not combine `message` and `content_ids`; Pancake documents them as mutually exclusive. Image failure must not suppress the text reply.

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

## 7. Create a Pancake POS order safely

1. List shops with `GET /shops`; use the returned numeric shop ID.
2. Resolve the live product and variation with `GET /shops/{SHOP_ID}/products/variations`; persist its `product_id`, variation `id`, price, and warehouse ID. Never substitute a local SKU or guessed ID.
3. Resolve province, district, and commune through `/geo/*` endpoints. Keep IDs only when verified from API output; do not invent missing address components.
4. Require customer-provided phone, ward/commune, province/city, items, quantities, and explicit confirmation before `POST /shops/{SHOP_ID}/orders`.
5. Send `shop_id`, billing fields, `items`, `warehouse_id`, and `shipping_address` according to the current request schema. Treat the returned order `id`/`system_id` as the write receipt and persist it as an idempotency guard.

All POS calls use `https://pos.pages.fm/api/v1` with `api_key` in the query string. Keep the key server-side and redact it from logs.

## 8. Answer customer shipping-status questions safely

1. Detect shipping-status requests such as “đơn đang ở đâu”, “đơn đã gửi chưa”, “bao giờ giao”, and “mã vận đơn là gì” separately from cancellation requests.
2. Resolve the exact POS order ID previously persisted for that conversation. Never select another customer's order merely because it is the latest order.
3. Query the live order with `GET /shops/{SHOP_ID}/orders/{ORDER_ID}` before every status reply.
4. Ground the response only in documented fields: `status`/`status_name`, `partner.partner_status`, `partner.partner_name`, and `partner.extend_code` or `partner.order_number_vtp`.
5. Do not invent the carrier, tracking code, current location, or delivery estimate. If the order is not uniquely identified, the status is unknown, or POS fails, hand off with `need help`.
