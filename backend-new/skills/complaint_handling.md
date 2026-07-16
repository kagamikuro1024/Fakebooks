---
id: complaint_handling
description: Use when the customer is complaining about product defects, bad service, wrong items, refund requests, or return requests.
scope: Product defects, return, refund, missing items, or complaints.
semantic_examples:
  - hàng bị lỗi không chạy được shop ơi
  - giao sai mẫu cho em rồi, đổi thế nào
  - cho em hoàn tiền đi, máy dùng tệ quá
  - máy mới mua 1 tuần đã hỏng rồi
  - bên mình giao hàng chậm thế
input_contract: "User complains about service, product defects, wrong delivery, or requests refund/return."
output_contract: "ChatResponseData with handoff=true and handoffReason='COMPLAINT'."
priority: 4
---

# Complaint Handling Skill

This skill governs how customer complaints, return/refund requests, or defects are handled.

## Rules
1. **Always Handoff**: If the customer expresses dissatisfaction, reports a broken or defective machine, mentions wrong/missing deliveries, or requests returns/refunds, set `handoff = true` and `handoffReason = "COMPLAINT"`.
2. **Polite Apology**: Say sorry briefly and confirm staff will handle it. Keep it to one short sentence. Do not troubleshoot unless specifically instructed.
