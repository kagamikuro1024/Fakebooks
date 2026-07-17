"""Smoke test for the AI_FAST_REPLY fast path.

Patches the intent classifier so no LLM credits are spent, then verifies that
PRODUCT_SEARCH and GENERAL_CHAT replies are served from local templates without
calling the OpenAI agent.
"""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))

import ai_server
from ai_server import ChatRequest, MessagePayload, BusinessRules

# Capture whether the agent was invoked.
agent_calls = []
original_invoke_agent_reply = ai_server._invoke_agent_reply


def _patched_invoke_agent_reply(request):
    agent_calls.append(request.message.text)
    return None, "agent-skipped-by-test"


ai_server._invoke_agent_reply = _patched_invoke_agent_reply

# Build the same KB the app uses.
kb = ai_server._create_product_kb()


def make_request(text: str):
    return ChatRequest(
        conversationId="test-conv",
        message=MessagePayload(id="msg-1", text=text, type="text"),
        businessRules=BusinessRules(),
    )


def classify_as_product_search(request, hits):
    return ai_server.IntentClassification(
        intent="PRODUCT_SEARCH",
        confidence=0.95,
        reason="patched for test",
        search_query=request.message.text,
        sort_by=None,
    )


def classify_as_general_chat(request, hits):
    return ai_server.IntentClassification(
        intent="GENERAL_CHAT",
        confidence=0.95,
        reason="patched for test",
        search_query="",
        sort_by=None,
    )


# Test 1: product search should hit the local template and skip the agent.
ai_server._classify_intent_with_llm = classify_as_product_search
agent_calls.clear()
data = ai_server._chat_data(make_request("nồi cơm Toshiba"), kb)
assert data["debug"]["model"] == "local-product-template", data["debug"]["model"]
assert data["debug"]["intent"] == "PRODUCT_SEARCH"
assert len(data["retrievedProducts"]) > 0, "expected product cards"
assert "nồi cơm" in data["reply"].lower() or "toshiba" in data["reply"].lower(), data["reply"]
assert agent_calls == [], f"agent should not be called, got {agent_calls}"
print("[PASS] PRODUCT_SEARCH fast path")

# Test 2: general chat should hit the small-talk/general template and skip the agent.
ai_server._classify_intent_with_llm = classify_as_general_chat
agent_calls.clear()
data = ai_server._chat_data(make_request("chào shop"), kb)
assert data["debug"]["model"] in {"small-talk-template", "general-template"}, data["debug"]["model"]
assert data["debug"]["intent"] == "GENERAL_CHAT"
assert data["retrievedProducts"] == [], "general chat should not return product cards"
assert agent_calls == [], f"agent should not be called, got {agent_calls}"
print("[PASS] GENERAL_CHAT fast path")

# Test 3: with AI_FAST_REPLY=false, product search should fall through to the agent.
ai_server._classify_intent_with_llm = classify_as_product_search
agent_calls.clear()
orig_fast = ai_server.os.environ.get("AI_FAST_REPLY")
ai_server.os.environ["AI_FAST_REPLY"] = "false"
try:
    data = ai_server._chat_data(make_request("nồi cơm Toshiba"), kb)
    assert agent_calls == ["nồi cơm Toshiba"], f"agent should be called, got {agent_calls}"
    print("[PASS] AI_FAST_REPLY=false falls back to agent")
finally:
    if orig_fast is None:
        ai_server.os.environ.pop("AI_FAST_REPLY", None)
    else:
        ai_server.os.environ["AI_FAST_REPLY"] = orig_fast

print("\nAll fast-path smoke tests passed.")
