from typing import Annotated
from typing_extensions import TypedDict
from langgraph.graph import StateGraph, START, END
from langgraph.graph.message import add_messages
from langgraph.types import RetryPolicy
from langgraph.prebuilt import ToolNode, tools_condition
from langchain_openai import ChatOpenAI
from langchain_core.messages import SystemMessage
from tools import identify_product_from_image, search_products
from dotenv import load_dotenv
from pathlib import Path
import os
import sys

BASE_DIR = Path(__file__).resolve().parent
ROOT_DIR = BASE_DIR.parent
load_dotenv(ROOT_DIR / ".env", override=True)
LLM_SKILLS_DIR = BASE_DIR / "llm_skills"

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")


def _load_llm_skill(filename: str) -> str:
    try:
        return (LLM_SKILLS_DIR / filename).read_text(encoding="utf-8").strip()
    except OSError as exc:
        print(f"[WARN] Could not load LLM skill {filename}: {exc}")
        return ""


# 1. Đọc System Prompt
with open(BASE_DIR / "system_prompt.txt", "r", encoding="utf-8") as f:
    SYSTEM_PROMPT = (
        f.read()
        + "\n\n<sales_conversation_skill>\n"
        + _load_llm_skill("sales_conversation.md")
        + "\n</sales_conversation_skill>\n"
        + "\n\n<order_fulfillment_skill>\n"
        + _load_llm_skill("order_fulfillment.md")
        + "\n</order_fulfillment_skill>\n"
    )

# 2. Khai báo State
class AgentState(TypedDict):
    messages: Annotated[list, add_messages]

def _is_reasoning_model(model: str) -> bool:
    """OpenAI reasoning models (gpt-5, o1, o3, ...) require max_completion_tokens instead of max_tokens."""
    lowered = model.lower()
    return any(prefix in lowered for prefix in ("gpt-5", "o1", "o3", "o4"))


# 3. Khởi tạo LLM và Tools
tools_list = [search_products, identify_product_from_image]
_model_name = os.getenv("OPENAI_MODEL", "gpt-4.1-nano")
_llm_kwargs = {
    "model": _model_name,
    "api_key": os.getenv("OPENAI_API_KEY"),
    "base_url": os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1"),
    "timeout": float(os.getenv("OPENAI_TIMEOUT_SECONDS", "20")),
}
if _is_reasoning_model(_model_name):
    _llm_kwargs["max_completion_tokens"] = int(os.getenv("OPENAI_MAX_TOKENS", "1024"))
else:
    _llm_kwargs["max_tokens"] = int(os.getenv("OPENAI_MAX_TOKENS", "1024"))
llm = ChatOpenAI(**_llm_kwargs)
llm_with_tools = llm.bind_tools(tools_list)

# 4. Agent Node
def agent_node(state: AgentState):
    messages = state["messages"]
    if not isinstance(messages[0], SystemMessage):
        messages = [SystemMessage(content=SYSTEM_PROMPT)] + messages
    response = llm_with_tools.invoke(messages)
    
    # === LOGGING ===
    if response.tool_calls:
        for tc in response.tool_calls:
            print(f"Tool call: {tc['name']}({tc['args']})")
    else:
        print(f"Direct reply")
        
    return {"messages": [response]}

# 5. Xây dựng Graph
builder = StateGraph(AgentState)
builder.add_node("agent", agent_node)

tool_node = ToolNode(tools_list)
builder.add_node("tools", tool_node)

# TODO: Sinh viên khai báo edges
# builder.add_edge(START, ...)
builder.add_edge(START, "agent")
# Route to tools only when the assistant emits tool calls, otherwise end.
builder.add_conditional_edges("agent", tools_condition)
# builder.add_edge("tools", ...)
builder.add_edge("tools", "agent")

graph = builder.compile()

# 6. Chat loop
if __name__ == "__main__":
    print("=" * 60)
    print("SalesBot - Smart Sales Assistant")
    print(" Type 'quit' to exit")
    print("=" * 60)
    conversation_messages = []
    
    while True:
        user_input = input("\nBạn: ").strip()
        if user_input.lower() in ("quit", "exit", "q"):
            break
            
        print("\nSalesBot is thinking...")
        result = graph.invoke(
            {"messages": conversation_messages + [("human", user_input)]}
        )
        conversation_messages = result["messages"]
        final = result["messages"][-1]
        print(f"\nSalesBot: {final.content}")
