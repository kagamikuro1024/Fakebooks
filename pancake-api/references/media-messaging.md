# Pancake Pages media messaging

Authoritative source: `https://developer.pancake.biz/openapi/openapi.yaml`.

## Send an image or other media

Media sending is a two-call flow.

### 1. Upload the file

```bash
curl -sS -X POST \
  'https://pages.fm/api/public_api/v1/pages/{page_id}/upload_contents?page_access_token=PAGE_ACCESS_TOKEN' \
  -F 'file=@/path/to/image.jpg'
```

Endpoint: `POST /pages/{page_id}/upload_contents`

Expects:
- `page_id` path parameter
- `page_access_token` query parameter
- `multipart/form-data` body with binary field `file`

Success output:

```json
{"id":"CONTENT_ID","attachment_type":"PHOTO","success":true}
```

### 2. Send the uploaded content

```bash
curl -sS -X POST \
  'https://pages.fm/api/public_api/v1/pages/{page_id}/conversations/{conversation_id}/messages?page_access_token=PAGE_ACCESS_TOKEN' \
  -H 'Content-Type: application/json' \
  -d '{"action":"reply_inbox","content_ids":["CONTENT_ID"]}'
```

Do not send `message` and `content_ids` together. Pancake defines them as mutually exclusive and may return HTTP 500. For media, omit `message`.

## POS product introductions

1. Resolve the live POS variation.
2. Prefer `product.image`; fall back to `variation.images[0]`.
3. Send introduction text first.
4. Upload and send the image as a second Pages message.
5. Treat image failure as non-fatal; do not suppress the text introduction.
