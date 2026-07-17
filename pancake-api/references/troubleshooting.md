# Pancake Troubleshooting

## Shell mistakes

### Mistake: pasting a URL directly into bash

This fails because bash tries to execute the URL as a command.

Wrong:

```bash
https://pages.fm/api/v1/pages/123/generate_page_access_token?access_token=...
```

Correct:

```bash
curl -X POST 'https://pages.fm/api/v1/pages/123/generate_page_access_token?access_token=...'
```

### Mistake: splitting `curl` across lines without continuation

Wrong:

```bash
curl -X POST
'https://pages.fm/api/...'
```

Correct:

```bash
curl -X POST 'https://pages.fm/api/...'
```

Or:

```bash
curl -X POST \
  'https://pages.fm/api/...'
```

## API failures

### `Thiếu quyền Admin`

Typical response:

```json
{"message":"Thiếu quyền Admin","page_access_token":null,"success":false}
```

Meaning:

- the user token does not have admin rights on the target page

Action:

- use an admin user's `access_token`
- or switch to a page where that user is admin

### Messenger window policy error

Typical response:

```json
{
  "message":"(#10) Tin nhắn này được gửi ngoài khoảng thời gian cho phép...",
  "success":false,
  "e_code":10,
  "e_subcode":2018278
}
```

Meaning:

- Facebook Messenger rejected the outbound message because the conversation is outside the allowed messaging window

Action:

- do not retry the same send blindly
- choose a conversation with a recent inbound message
- or use an allowed Messenger tag/template flow if the business case qualifies

## Practical operator guidance

- If a send fails, first compare the target thread's latest inbound timestamp against the current date.
- Prefer unread or very recently updated inbox threads when testing message sends.
- Report exact API payloads and errors. Pancake and Facebook failures are operationally meaningful and should not be paraphrased into vague summaries.
