# Pancake Webhook Index

Snapshot source: `https://developer.pancake.biz/openapi/webhook.yaml`

Total webhook event types: `3`

- `POST webhook:messaging`: Messaging event | payload `#/components/schemas/WebhookPayload`
- `POST webhook:post`: Post event | payload `#/components/schemas/PostWebhookPayload`
- `POST webhook:subscription`: Subscription event | payload `#/components/schemas/SubscriptionWebhookPayload`

All webhook events are delivered as HTTP POST requests to your registered endpoint.
