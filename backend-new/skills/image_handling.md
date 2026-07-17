---
id: image_handling
description: Use when the customer uploads an image, sends a photo of a product, or requests product identification from an image.
scope: Uploaded images, visual product search, and screenshot handling.
semantic_examples:
  - ảnh này là máy gì vậy shop?
  - em gửi ảnh sản phẩm cần tìm nè
  - shop xem hộ mình cái ảnh này còn hàng không
  - [gửi kèm một hình ảnh]
input_contract: "Request contains an uploaded image/photo."
output_contract: "ChatResponseData with retrievedProducts identifying the item or handoff if unclear."
priority: 6
---

# Image Handling Skill

This skill handles visual search requests when an image is uploaded.

## Rules
1. **Fallback if Unconfigured**: If image reasoning is not configured or fails, do not throw a 500 error. Instead, return a validated handoff response.
2. **Identification**: Attempt to match the uploaded product image to Pancake POS inventory.
3. **Multi-product/Unclear**: If the image contains multiple products, is a collage, is screenshot-style, or is too low-quality to identify clearly:
   - Apologize politely.
   - Request the user to send a clearer close-up shot of the product or its label.
   - Set `handoff = true` with `handoffReason = "LOW_CONFIDENCE"` or `OUT_OF_KB`.
