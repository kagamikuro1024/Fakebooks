# Pancake single-product sales lifecycle

Project-specific policy for deterministic sales automation on a one-product Pancake page.

## Conversation tags

- `mua`: greeting or product inquiry.
- `chot`: phone plus complete customer-provided address; remove `mua` and retain `chot` after order creation.
- `need help`: human handoff only.
- Resolve tag IDs through the Pages tag API; never guess IDs.

## Draft and order transitions

1. Greeting/product inquiry -> `mua`.
2. Phone + complete address -> local draft awaiting confirmation; `mua` -> `chot`.
3. Explicit `xác nhận` -> atomically confirm and create one POS order.
4. No response for 30 minutes in `chot` -> atomically claim the overdue draft before creating one order.
5. Incomplete address -> keep a verification draft, remain `mua`, and do not start auto-confirmation.
6. Persist POS order and draft IDs for idempotency; failed POS submission hands off with `need help`.

A complete address requires customer-provided street/detail, ward/commune, and province/city. District is optional. Suggestions must not silently supply missing customer fields.

## Cancellation

Fetch the exact persisted POS order before deciding. Cancellation is allowed only before status `2` (`Shipped`). Unknown status is not evidence of cancellability: hand off with `need help`. Do not compare status IDs numerically; use the documented allowed set.

## Product media

- Prefer POS `product.image`; fall back to `variation.images[0]`.
- Preserve `imageUrl` in selected products.
- Send introduction text first, then upload/send the image as a separate Pages message.
- Never combine `message` and `content_ids`; image failure must not suppress text.

## Operational pitfalls

- Pages limits calls to 5 per page per second. A 250 ms poll timer can still exceed that limit because one poll fans out into conversation/message calls; `isRunning` prevents overlap, not rate-limit violations. Monitor HTTP 429 and raise the interval if they appear.
- Promotions, discounts, and shipping offers are out of scope until explicitly configured.
