---
id: handoff_policy
description: Use when the customer explicitly asks for a human agent, staff, hotline, phone call, or when the query falls outside the AI's capabilities.
scope: Explicit human requests, low confidence queries, and unhandled intents.
semantic_examples:
  - cho em gặp nhân viên thật đi
  - có ai đang trực máy không?
  - cho mình số hotline hỗ trợ
  - gọi lại cho mình số này nhé
  - tư vấn trực tiếp cho em với
input_contract: "User asks for human or support."
output_contract: "ChatResponseData with handoff=true and appropriate handoffReason."
priority: 3
---

# Handoff Policy Skill

This skill handles general handoff instructions to human agents.

## Rules
1. **Explicit Human Request**: If the customer asks to speak with a human, a real person, a call, or a support hotline, set `handoff = true` and `handoffReason = "ASK_HUMAN"`.
2. **Polite Reply**: Return one short Vietnamese sentence confirming that staff will support them.
3. **No Long Explanation**: Do not add extra routing details unless the customer asks.
