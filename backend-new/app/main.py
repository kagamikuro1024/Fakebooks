import json
import os
from pathlib import Path

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .agent import Agent
from .contracts import BusinessRules, ChatRequest, CustomerPayload, HistoryItem, MessagePayload


BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")
load_dotenv(BASE_DIR.parent / ".env", override=True)

app = FastAPI(title="One-Agent AI Sales Chatbot", version="3.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in os.getenv(
        "CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000",
    ).split(",") if origin.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

provider = os.getenv("AI_PROVIDER", "openai")
agent = Agent(
    os.getenv("AI_SKILLS_DIR", str(BASE_DIR / "skills")),
    os.getenv("AI_SYSTEM_PROMPT", str(BASE_DIR / "system_prompt.md")),
    provider,
)


async def require_auth(authorization: str | None = Header(default=None)) -> None:
    expected_key = os.getenv("AI_API_KEY")
    if expected_key and authorization != f"Bearer {expected_key}":
        raise HTTPException(status_code=401, detail={
            "code": "UNAUTHORIZED",
            "message": "Missing or invalid Authorization bearer token.",
        })


@app.get("/health")
async def health():
    return {
        "status": "ok",
        "service": "one-agent-ai-sales-chatbot",
        "version": "3.0.0",
        "openaiEnabled": bool(os.getenv("OPENAI_API_KEY")),
        "provider": provider,
        "skills": agent.skills.ids,
    }


@app.post("/v1/chat")
async def chat(request: ChatRequest, _: None = Depends(require_auth)):
    try:
        return {"success": True, "data": agent.process_chat(request).model_dump()}
    except Exception as exc:
        return JSONResponse(status_code=500, content={
            "success": False,
            "error": {"code": "INTERNAL_ERROR", "message": str(exc)},
        })


@app.post("/v1/chat/image")
async def chat_image(
    conversationId: str = Form(default=""),
    customer: str = Form(default="{}"),
    channel: str = Form(default="website"),
    text: str = Form(default=""),
    productContext: str = Form(default="[]"),
    conversationHistory: str = Form(default="[]"),
    businessRules: str = Form(default="{}"),
    image: UploadFile = File(...),
    _: None = Depends(require_auth),
):
    request = ChatRequest(
        conversationId=conversationId,
        customer=CustomerPayload(**json.loads(customer)),
        channel=channel,
        message=MessagePayload(id=image.filename or "image", text=text, type="image"),
        productContext=json.loads(productContext),
        conversationHistory=[HistoryItem(**item) for item in json.loads(conversationHistory)],
        businessRules=BusinessRules(**json.loads(businessRules)),
    )
    return await chat(request, None)