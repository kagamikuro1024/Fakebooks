# Intent Routing Skill

Classify the customer's current message by the customer's goal, not by isolated words.

## Primary Distinctions

### Budget filter, not negotiation
When the customer gives a price cap, price range, or target budget, treat it as filtering criteria for product search.

Examples:
- "10 triệu trở xuống"
- "dưới 10 triệu"
- "tầm 5 triệu"
- "1-2 triệu"
- "có mẫu nào dưới 3tr không"

If recent history already contains a product/category, combine the new budget with that prior product need.
Example: previous customer message says "nồi cơm điện"; current message says "10 triệu trở xuống" -> classify as PRODUCT_SEARCH and search for "nồi cơm điện dưới 10 triệu".

Do not classify budget filters as PRICE_NEGOTIATION. They are not asking the shop to lower a listed price.

### Price negotiation
Use PRICE_NEGOTIATION only when the customer asks the shop to change the listed price, add an extra discount, match another price, or bargain for a special deal beyond catalog data.

Examples:
- "giảm thêm được không"
- "bớt chút đi"
- "fix giá cho mình"
- "shop có giá tốt hơn không"
- "bên khác bán rẻ hơn, match giá được không"

### Order intent
Use ORDER_INTENT when the customer wants to buy, place, confirm, ship, or close an order. This includes slang and confirmation words like "chốt", "oke chốt", "chốt đơn", "mua", "đặt", "lấy".

Examples:
- "oke chốt"
- "chốt đơn cho mình"
- "lấy cho anh cái này"
- "cho mình đặt con này nhé"
- "chốt con toshiba nha"
- "giao cho em cái quạt"
- "mua cái này"
- "chốt nha shop"

### Product search
Use PRODUCT_SEARCH when the customer asks for recommendations, product availability, price, specs, warranty, stock, or narrows filters such as brand, size, budget, capacity, or product type.

Also use PRODUCT_SEARCH for contextual comparison/follow-up questions when recent history has products:
- "cái nào rẻ nhất"
- "cái nào giảm sâu nhất"
- "cái số 2 thì sao"
- "con đó còn hàng không"
- "mẫu nào đáng mua nhất"

These questions depend on last recommended products or focused product context; do not classify them as GENERAL_CHAT or OUT_OF_KB.

### Product ranking
Ranking questions are PRODUCT_SEARCH, not PRICE_NEGOTIATION and not OUT_OF_KB.

Set `sortBy` according to the customer's requested ranking:
- `cheapest`: cheapest / lowest price / rẻ nhất / giá thấp nhất.
- `most_expensive`: most expensive / highest price / premium / đắt nhất / mắc nhất / cao cấp nhất.
- `biggest_discount`: biggest discount / best deal / giảm sâu nhất / khuyến mãi nhất / ưu đãi nhất.

If the customer gives a category, keep it in `searchQuery`.
Examples:
- "nồi cơm đắt nhất" -> intent PRODUCT_SEARCH, searchQuery `nồi cơm`, sortBy `most_expensive`
- "quạt rẻ nhất" -> intent PRODUCT_SEARCH, searchQuery `quạt`, sortBy `cheapest`
- "máy xay giảm sâu nhất" -> intent PRODUCT_SEARCH, searchQuery `máy xay`, sortBy `biggest_discount`

If the customer asks across the whole catalog, use a broad catalog query and still set `sortBy`.
Examples:
- "most expensive product" -> intent PRODUCT_SEARCH, searchQuery `đồ gia dụng`, sortBy `most_expensive`
- "sản phẩm đắt nhất shop" -> intent PRODUCT_SEARCH, searchQuery `đồ gia dụng`, sortBy `most_expensive`

### Out of knowledge base
Use OUT_OF_KB only when the message asks for product/shop information and the matching products are empty or clearly unrelated. Do not use OUT_OF_KB for greetings, thanks, or budget refinements that can use conversation history.

### General chat
Use GENERAL_CHAT for greetings, thanks, acknowledgement, and small talk that does not require a product lookup or human handoff.

## Search Query Rules

If the message is a follow-up filter, build `searchQuery` from recent customer history plus the new filter.

Examples:
- history: "tôi cần nồi cơm điện"; message: "10 triệu trở xuống" -> `nồi cơm điện dưới 10 triệu`
- history: "quạt cây"; message: "tầm 1 triệu" -> `quạt cây tầm 1 triệu`

If the message is negotiation, complaint, human request, phone number, or pure small talk, use an empty `searchQuery`.

For ranking questions, always set `sortBy` to one of `cheapest`, `most_expensive`, or `biggest_discount`. For all other messages, set `sortBy` to null.
