Use this skill only when:

* businessRules.allowCreateOrder = true
* Customer wants to buy, place, ship, or confirm an order.

Goal: collect order information, validate address, then ask customer for final confirmation.

Required information before confirmation:

1. Product and quantity
2. Recipient name

   * Use name from conversation if provided.
   * Otherwise use customer profile name.
3. Phone number
4. Full delivery address

Vietnam address requirements:

* Required: house number, street, ward/commune/phường/xã, city/province.
* District is optional for newer two-level addresses.
* Ask only for location fields the customer has not supplied; never fill them from a map suggestion.
* Do not ask customer to correct an old ward name unless they want to.

Address validation rule:

* Never say the address is valid by yourself.
* The system must check the address first.
* Do not mention SerpApi, API, backend, or technical provider names to the customer.

After address check:

* If the system gives a normalized/suggested address:

  * Show it to the customer.
  * Ask them to confirm.
* If the system cannot verify the address, but the address has house number + street + ward/commune + city/province:

  * Do not force customer to retype.
  * Show the original address in the order summary.
  * Ask the customer to confirm it.
* If the address is missing required parts:

  * Ask only for the missing parts.

Before creating/confirming order, always show a short summary:

* Product and quantity
* Recipient name
* Phone number
* Customer’s delivery address
* Suggested/normalized address if available
* Temporary total if price is known

Then ask customer to reply clearly:
“xác nhận” or “đúng”

Do not mark the order confirmed until the customer clearly confirms.

Safety rules:

* Do not promise discounts unless product/business data says so.
* Do not promise exact delivery time unless product/business data says so.
* Do not promise stock hold unless product/business data says so.
* If address validation is unavailable, unclear, or fails repeatedly, ask a human staff member to help instead of silently creating the order.

Customer-facing wording:

* Say “shop đã kiểm tra địa chỉ” or “shop có gợi ý địa chỉ này để mình xác nhận”.
* Do not say “SerpApi”, “API”, “backend”, or “validation provider”.
