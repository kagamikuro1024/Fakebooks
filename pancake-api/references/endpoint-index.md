# Pancake REST Endpoint Index

Snapshot source: `https://developer.pancake.biz/openapi/openapi.yaml`

Total endpoints: `31`

Base URLs observed in schema:
- `https://pages.fm/api/v1`
- `https://pages.fm/api/public_api/v1`
- `https://pages.fm/api/public_api/v2`

Auth names are taken from the schema security definitions.

## Call logs

- `GET /pages/{page_id}/sip_call_logs`: Retrieve call logs | base `https://pages.fm/api/public_api/v1` | auth `PageAccessToken` | required `page_id(path), id(query), page_access_token(query), page_number(query), page_size(query)`

## Chat Plugin

- `GET /pke_chat_plugin/messages`: Get messages of a conversation | base `https://pages.fm/api/v1` | auth `none` | required `conversation_id(query), page_id(query)`
- `POST /pke_chat_plugin/messages`: Send message or create a new conversation | base `https://pages.fm/api/v1` | auth `none` | required `page_id(query)`

## Conversations

- `GET /pages/{page_id}/conversations`: Conversations | base `https://pages.fm/api/public_api/v2` | auth `PageAccessToken` | required `page_access_token(query), page_id(path)`
- `POST /pages/{page_id}/conversations/{conversation_id}/assign`: Assign conversation | base `https://pages.fm/api/public_api/v1` | auth `PageAccessToken` | required `page_id(path), conversation_id(path), page_access_token(query)`
- `POST /pages/{page_id}/conversations/{conversation_id}/read`: Mark conversation as read | base `https://pages.fm/api/public_api/v1` | auth `PageAccessToken` | required `page_id(path), conversation_id(path), page_access_token(query)`
- `POST /pages/{page_id}/conversations/{conversation_id}/tags`: Conversation's tag | base `https://pages.fm/api/public_api/v1` | auth `PageAccessToken` | required `page_id(path), conversation_id(path), page_access_token(query)`
- `POST /pages/{page_id}/conversations/{conversation_id}/unread`: Mark conversation as unread | base `https://pages.fm/api/public_api/v1` | auth `PageAccessToken` | required `page_id(path), conversation_id(path), page_access_token(query)`

## Customers

- `GET /pages/{page_id}/avatar/{psid}`: Get customer avatar | base `https://pages.fm/api/v1` | auth `none` | required `page_id(path), psid(path)`
- `GET /pages/{page_id}/page_customers`: Get page customers information | base `https://pages.fm/api/public_api/v1` | auth `PageAccessToken` | required `page_id(path), page_access_token(query), since(query), until(query), page_number(query)`
- `PUT /pages/{page_id}/page_customers/{page_customer_id}`: Update customer information | base `https://pages.fm/api/public_api/v1` | auth `PageAccessToken` | required `page_id(path), page_customer_id(path), page_access_token(query)`
- `DELETE /pages/{page_id}/page_customers/{page_customer_id}/notes`: Delete a customer note | base `https://pages.fm/api/v1` | auth `none` | required `page_id(path), page_customer_id(path), page_access_token(query)`
- `POST /pages/{page_id}/page_customers/{page_customer_id}/notes`: Add a new customer note | base `https://pages.fm/api/public_api/v1` | auth `PageAccessToken` | required `page_id(path), page_customer_id(path), page_access_token(query)`
- `PUT /pages/{page_id}/page_customers/{page_customer_id}/notes`: Update a customer note | base `https://pages.fm/api/v1` | auth `none` | required `page_id(path), page_customer_id(path), page_access_token(query)`

## Export Data

- `GET /pages/{page_id}/export_data`: Export conversations from ads | base `https://pages.fm/api/public_api/v1` | auth `PageAccessToken` | required `page_id(path), page_access_token(query), since(query), until(query), action(query)`

## Messages

- `GET /pages/{page_id}/conversations/{conversation_id}/messages`: Get messages | base `https://pages.fm/api/public_api/v1` | auth `PageAccessToken` | required `page_access_token(query), conversation_id(path), page_id(path)`
- `POST /pages/{page_id}/conversations/{conversation_id}/messages`: Send a message (private reply, inbox, comment reply or whatsapp template message) | base `https://pages.fm/api/public_api/v1` | auth `PageAccessToken` | required `page_id(path), conversation_id(path), page_access_token(query)`

## Page's Contents

- `POST /pages/{page_id}/upload_contents`: Upload media content | base `https://pages.fm/api/public_api/v1` | auth `PageAccessToken` | required `page_id(path), page_access_token(query)`

## Pages

- `GET /pages`: List pages | base `https://pages.fm/api/v1` | auth `UserAccessToken` | required `access_token(query)`
- `POST /pages/{page_id}/generate_page_access_token`: Generate page_access_token | base `https://pages.fm/api/v1` | auth `UserAccessToken` | required `page_id(query), access_token(query)`

## Posts

- `GET /pages/{page_id}/posts`: Get posts | base `https://pages.fm/api/public_api/v1` | auth `PageAccessToken` | required `page_id(path), since(query), until(query), page_number(query), page_size(query), page_access_token(query)`

## Statistics

- `GET /pages/{page_id}/statistics/ads`: Ads | base `https://pages.fm/api/public_api/v1` | auth `PageAccessToken` | required `page_id(path), page_access_token(query), since(query), until(query), type(query)`
- `GET /pages/{page_id}/statistics/customer_engagements`: Engagement | base `https://pages.fm/api/public_api/v1` | auth `PageAccessToken` | required `page_id(path), page_access_token(query), date_range(query)`
- `GET /pages/{page_id}/statistics/page_customers`: New customer | base `https://pages.fm/api/public_api/v1` | auth `PageAccessToken` | required `page_id(path), page_access_token(query), date_range(query)`
- `GET /pages/{page_id}/statistics/pages`: Page | base `https://pages.fm/api/public_api/v1` | auth `PageAccessToken` | required `page_id(path), page_access_token(query), since(query), until(query)`
- `GET /pages/{page_id}/statistics/pages_campaigns`: Ads campaign | base `https://pages.fm/api/public_api/v1` | auth `PageAccessToken` | required `page_id(path), page_access_token(query), since(query), until(query)`
- `GET /pages/{page_id}/statistics/tags`: Tag | base `https://pages.fm/api/public_api/v1` | auth `PageAccessToken` | required `page_id(path), page_access_token(query), since(query), until(query)`
- `GET /pages/{page_id}/statistics/users`: User | base `https://pages.fm/api/public_api/v1` | auth `PageAccessToken` | required `page_id(path), page_access_token(query), date_range(query)`

## Tags

- `GET /pages/{page_id}/tags`: Get list tags | base `https://pages.fm/api/public_api/v1` | auth `PageAccessToken` | required `page_id(path), page_access_token(query)`

## Users

- `POST /pages/{page_id}/round_robin_users`: Update round robin users | base `https://pages.fm/api/public_api/v1` | auth `PageAccessToken` | required `page_id(path)`
- `GET /pages/{page_id}/users`: Get list of users | base `https://pages.fm/api/public_api/v1` | auth `PageAccessToken` | required `page_id(path)`
