---
id: order_policy
description: Use when the customer wants to buy, place, confirm, cancel, modify, or check the shipping status of an order, or when they are in the active order/checkout workflow.
scope: Order placement, shipping, checkout collection, and order changes.
semantic_examples:
  - tôi muốn chốt mua cái này
  - đặt cho anh nồi cơm Toshiba nhé
  - giao về số 12 đường Lê Lợi, quận 1, HCM nha
  - số điện thoại nhận hàng là 0912345678
  - xác nhận đơn hàng nha shop
  - cho mình hủy đơn hàng vừa đặt nhé
  - đơn của tôi đang ở đâu
  - đơn đã gửi chưa
  - mã vận đơn của tôi là gì
input_contract: "User wants to buy, confirm, change, cancel, or check shipping status, or provides order details."
output_contract: "ChatResponseData with order details/status updated, prompting for missing slots or final confirmation."
priority: 2
---

# Order Policy Skill

This skill governs the collection and confirmation of order information.

## Rules for Order Collection
1. **Check `allowCreateOrder`**: If `businessRules.allowCreateOrder` is `false`, you MUST NOT promise or proceed to create an order. Instead, polite wording should inform them that you are noting the intent and hand off to a human agent.
2. **Collect Required Slots**: If `allowCreateOrder` is `true`, collect the following details:
   - Product name and quantity.
   - Recipient name (use name from the chat profile if not specified).
   - Recipient phone number.
   - Delivery address.
   - The draft is only a checklist, not a script: accept product changes and any supplied detail in any order. Ask naturally for one still-missing detail; never emit a fixed `/xinsdt`, `/xinsdtdc`, or `/xinthemdiachi` reply.
3. **Address Verification**:
   - Accept both old addresses (free-form delivery detail + ward/commune + district + city/province) and new two-level addresses (free-form delivery detail + ward/commune + city/province). Copy the delivery detail before the administrative fields exactly as the customer typed it; do not validate or rewrite that free-form part.
   - When asking for an address, request the old address format with phường/xã and quận/huyện because it maps most reliably to POS. Do not reject a complete new two-level address.
   - Ask only for missing customer-provided parts. Never infer them or copy them from the assistant's/map's suggested address.
   - Populate province, district, and commune from the customer's text whenever present. For an address-only message, set `orderSlots.address` to the entire customer message verbatim: never remove leading delivery-detail words or arbitrary text before the commune. Example: input `để ở quán nước đầu làng, xã Hải An, tỉnh Ninh Bình` requires address=`để ở quán nước đầu làng, xã Hải An, tỉnh Ninh Bình`. Copy each administrative value with its marker exactly as typed; district remains optional for a complete two-level address.
   - Copy address parts from the customer; never invent, rename, or silently normalize them. Marker words delimit components: in `38 nui thanh phuong 13 quan tan binh`, `Núi Thành` is the street, `phường 13` is the ward, and `quận Tân Bình` is the district.
   - A short address fragment sent after an order summary is a correction to that component. Merge it into the previously collected address and make the latest customer value authoritative; for example, `phuong tan binh` replaces the prior ward with `phường Tân Bình`. Do not retain the contradicted value, ask for the full address again, or request a component already present (`38` is already the house number).
   - Do not say that the system validated the address; refer to check as "shop đã kiểm tra". Never mention SerpApi, API, or validation systems.
4. **Summary & Confirmation**:
   - Before confirming the order, output a compact summary containing product name, qty, name, phone, address, and total price.
   - Keep the summary short; avoid extra explanations.
   - Ask the customer to agree before finalizing. Treat natural affirmative replies such as "ok", "okay", "đúng", "được", "đồng ý", "chốt", "lên đơn", or "xác nhận" as confirmation; reject or correction text is not confirmation.
   - Do not set the order as fully confirmed until they explicitly agree.
5. **Shipping Status Tool — `get_shipping_status`**:
   - Use for "đơn đang ở đâu", "đơn đã gửi chưa", "bao giờ giao", "mã vận đơn là gì", and equivalent shipping-status questions. Do not use it for cancellation.
   - Input: `{ "orderId": string }`. Copy `businessRules.activePosOrderId` exactly. If it is absent, do not call the tool; add `need help` and hand off.
   - Output: `{ "ok": boolean, "orderId"?: string, "status"?: integer, "statusName"?: string, "partnerName"?: string, "partnerStatus"?: string, "trackingCode"?: string, "error"?: string }`.
   - Call the tool before answering. When `ok=true`, use only non-empty output fields. When `ok=false`, add `need help` and hand off.
   - Never infer or invent status, carrier, tracking code, location, or delivery estimate from chat history.
