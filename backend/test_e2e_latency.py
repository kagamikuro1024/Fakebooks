"""End-to-end latency check for one product-search message.

This makes a real OpenAI intent-classification call and verifies the agent
is skipped (reply_source == local-product-template). Run only when you are
willing to spend one nano-class LLM call.
"""
from pathlib import Path
import sys
from time import perf_counter

sys.path.insert(0, str(Path(__file__).resolve().parent))

import ai_server
from ai_server import ChatRequest, MessagePayload, BusinessRules

kb = ai_server._create_product_kb()
request = ChatRequest(
    conversationId="latency-test",
    message=MessagePayload(id="msg-1", text="nồi cơm Toshiba", type="text"),
    businessRules=BusinessRules(),
)

started = perf_counter()
data = ai_server._chat_data(request, kb)
elapsed = perf_counter() - started

print(f"Reply source : {data['debug']['model']}")
print(f"Intent       : {data['debug']['intent']} ({data['debug'].get('intentConfidence')})")
print(f"Latency      : {elapsed:.2f}s")
print(f"Reply        : {data['reply'][:200]}...")
print(f"Cards        : {len(data['retrievedProducts'])}")

assert data["debug"]["model"] == "local-product-template", "agent was not skipped"
assert len(data["retrievedProducts"]) > 0
print("\n[E2E] Fast path works with a real LLM intent call.")
