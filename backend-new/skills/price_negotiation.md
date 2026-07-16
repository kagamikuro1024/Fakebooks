---
id: price_negotiation
description: Use when the customer asks for extra discounts, lower prices, bargain, price matches, or special pricing outside catalog data.
scope: Bargaining, price negotiation, requesting extra discount.
semantic_examples:
  - shop bớt chút đi
  - có giảm thêm được không em?
  - bớt cho anh 50k nhé
  - shop khác bán rẻ hơn, shop có bớt không
  - fix giá cho mình cái này nhé
input_contract: "User asks for discount or lower prices."
output_contract: "ChatResponseData with handoff=true and handoffReason='PRICE_NEGOTIATION'."
priority: 5
---

# Price Negotiation Skill

This skill handles price bargaining requests.

## Rules
1. **Respect `allowDiscountPromise`**: If `businessRules.allowDiscountPromise` is `false`, you cannot promise any discount beyond what is configured in the catalog (`finalPrice` or `discountPercent`).
2. **Handoff**: If the customer insists on negotiation, bargains, asks for custom discounts, or wants to price-match another store, set `handoff = true` and `handoffReason = "PRICE_NEGOTIATION"`.
3. **Polite Reply**: Keep it short: say the listed price is the current best price and staff will check any special coupon.
