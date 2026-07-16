"""Debug the 'quat tran duoi 1tr' -> '1' conversation with a valid OpenAI model."""
from pathlib import Path
import sys
import os

sys.path.insert(0, str(Path(__file__).resolve().parent))

import ai_server

# Force a valid model name for this test (the real .env currently uses an invalid name).
ai_server.OPENAI_MODEL_NAME = "gpt-4.1-nano"
from ai_server import ChatRequest, MessagePayload, BusinessRules, HistoryItem

kb = ai_server._create_product_kb()


def make_request(text: str, history=None):
    return ChatRequest(
        conversationId="debug-conv",
        message=MessagePayload(id="msg", text=text, type="text"),
        conversationHistory=history or [],
        businessRules=BusinessRules(allowCreateOrder=True),
    )


def dump(data, label):
    print(f"\n=== {label} ===")
    print(f"intent: {data['debug']['intent']}")
    print(f"confidence: {data['debug'].get('intentConfidence')}")
    print(f"reply_source: {data['debug']['model']}")
    print(f"sortIntent: {data['debug'].get('sortIntent')}")
    print(f"intentError: {data['debug'].get('intentError')}")
    print(f"retrievalQuery: {data['debug'].get('retrievalQuery')}")
    print(f"latencyMs: {data['debug'].get('latencyMs')}")
    print(f"reply:\n{data['reply']}")
    print(f"cards: {[p['name'] for p in data['retrievedProducts']]}")
    if data['debug'].get('orderSlots'):
        import json
        print(f"orderSlots: {json.dumps(data['debug']['orderSlots'], ensure_ascii=False)}")


req1 = make_request("quat tran duoi 1tr")
data1 = ai_server._chat_data(req1, kb)
dump(data1, "Turn 1: quat tran duoi 1tr")

history = [
    HistoryItem(role="customer", content="quat tran duoi 1tr"),
    HistoryItem(role="assistant", content=data1["reply"]),
]
req2 = make_request("1", history)
data2 = ai_server._chat_data(req2, kb)
dump(data2, "Turn 2: 1")
