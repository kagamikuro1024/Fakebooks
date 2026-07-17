# Semantic XML Extraction Skill

Use this skill for checkout/order-progress extraction.

Return exactly one XML document, with no prose outside the root:

```xml
<semantic>
  <isOrderTurn>true</isOrderTurn>
  <selectedProductIndex></selectedProductIndex>
  <selectedProductName></selectedProductName>
  <productCode></productCode>
  <quantity>1</quantity>
  <phone></phone>
  <address>38 Núi Thành, phường 13, quận Tân Bình, Hồ Chí Minh</address>
  <province>Hồ Chí Minh</province>
  <district>Tân Bình</district>
  <commune>Phường 13</commune>
  <confirmation></confirmation>
  <wantsChange>false</wantsChange>
  <needsHuman>false</needsHuman>
  <confidence>0.95</confidence>
  <reason>Khách đang cung cấp địa chỉ giao hàng.</reason>
</semantic>
```

Rules:

- Copy semantic values from the current message and recent history; do not invent missing values.
- Keep the address as the customer wrote it. Never put phone, quantity, product code, or ordinal text in `address`.
- Extract `province`, `district`, and `commune` only from customer messages; never infer them or copy an assistant's suggested address.
- Use empty elements for unknown strings/numbers: `<phone></phone>`.
- `confirmation` is only `confirm`, `reject`, or empty.
- `isOrderTurn` is true for selecting a product, giving quantity/phone/address, confirming, cancelling, or answering an active checkout question.
- Keep the selected product from the active checkout; never replace it with a fresh catalog match.
- This is machine output. Do not add Markdown, JSON, explanation, or a customer-facing reply.
