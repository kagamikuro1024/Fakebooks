from __future__ import annotations

import concurrent.futures
import json
import os
import re
import tempfile
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from pathlib import Path
from time import perf_counter
from typing import Any

import requests
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field

BASE_DIR = Path(__file__).resolve().parent
ROOT_DIR = BASE_DIR.parent
load_dotenv(ROOT_DIR / ".env", override=True)
LLM_SKILLS_DIR = BASE_DIR / "llm_skills"

os.environ.setdefault("PRODUCT_KB_JSON", str(BASE_DIR / "data" / "products_kb.json"))
os.environ.setdefault("PRODUCT_CHUNKS_JSON", str(BASE_DIR / "data" / "chunks.json"))
os.environ.setdefault("PRODUCT_IMAGES_DIR", str(BASE_DIR / "data" / "images"))

import tools as agent_tools
from product_kb import (
    CATEGORY_SUBTYPES,
    IN_STOCK_STATUS,
    ProductKB,
    SearchHit,
    detect_category,
    format_vnd,
    has_subtype,
    meaningful_query_tokens,
    normalize_text,
    parse_price_constraint,
    parse_sort_intent,
)

SERVICE_NAME = "ai-sales-chatbot"
SERVICE_VERSION = "1.0.0"
FALLBACK_MODEL_NAME = "langgraph-salesbot"
LOCAL_MODEL_NAME = "local-product-kb-v1"
OPENAI_MODEL_NAME = os.getenv("OPENAI_MODEL", "gpt-4.1-nano")
OPENAI_BASE_URL = os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1")
INTENT_LLM_TIMEOUT_SECONDS = float(os.getenv("INTENT_LLM_TIMEOUT_SECONDS", "5"))
MAX_IMAGE_UPLOAD_BYTES = int(os.getenv("MAX_IMAGE_UPLOAD_BYTES", str(8 * 1024 * 1024)))
ALLOWED_IMAGE_CONTENT_TYPES = {"image/jpeg", "image/png", "image/webp", "image/gif"}
MIN_PRODUCT_HIT_SCORE = float(os.getenv("MIN_PRODUCT_HIT_SCORE", "4.0"))
# When OpenAI is configured but fails, allow Gemini to answer text chats.
# Default is FALSE so OpenAI problems are visible instead of silently switching models.
GEMINI_TEXT_FALLBACK_ENABLED = os.getenv("AI_GEMINI_TEXT_FALLBACK", "").lower() in {"1", "true", "yes"}
INTENT_VALUES = {
    "PRODUCT_SEARCH",
    "GENERAL_CHAT",
    "CUSTOMER_PHONE",
    "ORDER_INTENT",
    "COMPLAINT",
    "OUT_OF_KB",
    "ASK_HUMAN",
    "PRICE_NEGOTIATION",
}
SORT_BY_VALUES = {"biggest_discount", "cheapest", "most_expensive"}

PHONE_RE = re.compile(r"(?<!\d)(?:\+?84|0)(?:[\s.\-]?\d){8,10}(?!\d)")
PRODUCT_CODE_RE = re.compile(r"\bGDU\d{3,6}\b", re.IGNORECASE)
IMAGE_CODE_RE = re.compile(r"Mã sản phẩm:\s*([A-Za-z0-9_-]+)", re.IGNORECASE)
IMAGE_SUGGESTED_CODE_RE = re.compile(r"Mã gợi ý:\s*([A-Za-z0-9_-]+)", re.IGNORECASE)
IMAGE_STATE_RE = re.compile(r"Trạng thái:\s*([A-Za-z0-9_-]+)", re.IGNORECASE)
IMAGE_CONFIDENCE_RE = re.compile(r"Độ tin cậy:\s*(high|medium|low)", re.IGNORECASE)
IMAGE_SCORE_RE = re.compile(r"score:\s*(\d+(?:\.\d+)?)%", re.IGNORECASE)
_ORDINAL_SELECTION_RE = re.compile(
    r"^\s*(?:\d+|"
    r"(?:mẫu|cái|sp|sản\s*phẩm)\s*\d+|"
    r"cái\s*(?:đầu|nhất|thứ\s*(?:\d+|nhất))|"
    r"thứ\s*(?:\d+|nhất)|"
    r"cuối)\s*$",
    re.IGNORECASE,
)
_ASSISTANT_LIST_RE = re.compile(r"(?:^|\n)\s*\d+\.\s+\S", re.MULTILINE)
SMALL_TALK_PATTERNS = (
    r"(xin )?chao( shop| ban| em| anh| chi| ad)?",
    r"(hi|hello|helo|hey|alo|aloo|hii+|hihi+)( shop| ban| em| anh| chi| ad)?",
    r"(shop|em|ad|admin) oi",
    r"(cam on|thanks|thank you|tks|ok|oke|okie|da|vang|uh|um|bye|tam biet)",
)
# Safety net: the LLM classifier (gpt-4.1-nano) sometimes misclassifies greetings/short
# messages as ASK_HUMAN. Only trust ASK_HUMAN when the message contains explicit
# human-request tokens. normalize_text strips diacritics so we match both forms.
_HUMAN_REQUEST_RE = re.compile(
    r"(nhan\s*vien|tu\s*vien|tu\s*van|gap|goi|hotline|staff|human|admin|truc\s*tiep)",
    re.IGNORECASE,
)
_PRODUCT_CHANGE_RE = re.compile(
    r"\b(?:(?:mua|lay|chon|xem|tim|kiem|doi)(?:\s+(?:sang|qua|lai))?\s+"
    r"(?:cai|mau|mon|san\s+pham|loai|hang)\s+khac|"
    r"(?:cai|mau|mon|san\s+pham|loai|hang)\s+khac|"
    r"khong\s+(?:lay|chot|mua|thich|ung))\b",
    re.IGNORECASE,
)
_BARE_ORDER_REJECTION_RE = re.compile(
    r"^(?:khong|ko|k|hong|thoi|bo qua|khong dau|khong can|khong nua|huy|huy don)"
    r"(?:\s+(?:a|nha|nhe|shop|em|anh|chi))*$",
    re.IGNORECASE,
)
# NOTE: Các list cụm-từ-cứng để dò ý định đã được GỠ theo yêu cầu chủ nhà.
# Ý định khách hàng (đặt hàng, khiếu nại, mặc cả, gặp người, chat chung...) nay
# do FULL LLM phân loại (xem _classify_intent_with_llm) để hiểu cả viết tắt /
# tiếng lóng / không dấu. Chỉ giữ regex cho THỰC THỂ số điện thoại (PHONE_RE).


class ProductPayload(BaseModel):
    model_config = ConfigDict(extra="ignore")

    productCode: str
    name: str
    imageUrl: str | None = None
    quantity: int = 0
    status: str = ""
    description: str = ""
    price: int = 0
    discountPercent: float = 0
    finalPrice: int | None = None
    brand: str = ""
    warranty: str = ""
    dimensions: str = ""
    color: str = ""
    source: str = ""
    productUrl: str | None = None


class SyncRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    source: str = "product_crm"
    syncMode: str = "full"
    products: list[ProductPayload] = Field(default_factory=list)


class CustomerPayload(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str = ""
    name: str = ""


class MessagePayload(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str = ""
    text: str = ""
    type: str = "text"
    timestamp: str = ""


class HistoryItem(BaseModel):
    model_config = ConfigDict(extra="ignore")

    role: str
    content: str


class BusinessRules(BaseModel):
    model_config = ConfigDict(extra="ignore")

    allowCreateOrder: bool = False
    allowDiscountPromise: bool = False
    handoffWhenPhoneDetected: bool = True
    handoffWhenLowConfidence: bool = True
    minConfidence: float = 0.65
    activeOrderWorkflow: bool = False
    activeOrderStatus: str | None = None


class ChatRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    conversationId: str = ""
    customer: CustomerPayload = Field(default_factory=CustomerPayload)
    channel: str = "website"
    message: MessagePayload = Field(default_factory=MessagePayload)
    conversationHistory: list[HistoryItem] = Field(default_factory=list)
    businessRules: BusinessRules = Field(default_factory=BusinessRules)


@dataclass
class IntentClassification:
    intent: str
    confidence: float
    reason: str = ""
    model: str = LOCAL_MODEL_NAME
    error: str | None = None
    # Truy vấn tìm sản phẩm đã được LLM diễn giải (làm sạch viết tắt/không dấu).
    search_query: str | None = None
    sort_by: str | None = None


_agent_graph: Any | None = None
_agent_graph_error: str | None = None


def _backend_path_from_env(name: str, default: Path) -> Path:
    raw = os.getenv(name)
    path = Path(raw) if raw else default
    return path if path.is_absolute() else BASE_DIR / path


def _success(data: dict) -> dict:
    return {"success": True, "data": data}


def _error_response(status_code: int, code: str, message: str) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={"success": False, "error": {"code": code, "message": message}},
    )


def _load_llm_skill(filename: str) -> str:
    try:
        return (LLM_SKILLS_DIR / filename).read_text(encoding="utf-8").strip()
    except OSError as exc:
        print(f"[WARN] Could not load LLM skill {filename}: {exc}")
        return ""


INTENT_ROUTING_SKILL = _load_llm_skill("intent_routing.md")
ORDER_FULFILLMENT_SKILL = _load_llm_skill("order_fulfillment.md")
SEMANTIC_EXTRACTION_SKILL = _load_llm_skill("semantic_extraction.md")


async def require_auth(authorization: str | None = Header(default=None)) -> None:
    expected_key = os.getenv("AI_API_KEY")
    if not expected_key:
        return
    expected_header = f"Bearer {expected_key}"
    if authorization != expected_header:
        raise HTTPException(
            status_code=401,
            detail={"code": "UNAUTHORIZED", "message": "Missing or invalid Authorization bearer token."},
        )


def _has_real_openai_key() -> bool:
    key = (os.getenv("OPENAI_API_KEY") or "").strip()
    if not key:
        return False
    lowered = key.lower()
    return not (
        lowered.startswith("your-")
        or "your-" in lowered
        or "replace-with" in lowered
        or key == "your-d...here"
    )


def _is_reasoning_model(model: str) -> bool:
    """OpenAI reasoning models (gpt-5, o1, o3, ...) require max_completion_tokens instead of max_tokens."""
    lowered = model.lower()
    return any(prefix in lowered for prefix in ("gpt-5", "o1", "o3", "o4"))


def _intent_llm_timeout() -> float:
    """Reasoning models need a longer timeout because they emit thinking tokens first."""
    if _is_reasoning_model(OPENAI_MODEL_NAME):
        return max(INTENT_LLM_TIMEOUT_SECONDS, 20.0)
    return INTENT_LLM_TIMEOUT_SECONDS


def _log_ai_config() -> None:
    openai_ok = _has_real_openai_key()
    gemini_ok = _has_real_gemini_key()
    agent_disabled = os.getenv("AI_DISABLE_AGENT", "").lower() in {"1", "true", "yes"}
    if not openai_ok:
        print("[WARN] OPENAI_API_KEY is missing or still a placeholder. Text replies will NOT use OpenAI.")
    else:
        print(f"[OK] OpenAI configured (model: {OPENAI_MODEL_NAME}).")
    if not gemini_ok:
        print("[WARN] GEMINI_API_KEY is missing or still a placeholder. Image search/vision will not work.")
    else:
        print("[OK] Gemini configured (vision + embeddings).")
    if agent_disabled:
        print("[INFO] AI_DISABLE_AGENT is set; the OpenAI agent is disabled.")
    print(f"[INFO] Gemini text fallback: {'enabled' if GEMINI_TEXT_FALLBACK_ENABLED else 'disabled'}.")


def _get_agent_graph() -> Any | None:
    global _agent_graph, _agent_graph_error
    if _agent_graph is not None:
        return _agent_graph
    if _agent_graph_error is not None:
        return None
    try:
        from agent import graph
    except Exception as exc:
        _agent_graph_error = f"{type(exc).__name__}: {exc}"
        return None
    _agent_graph = graph
    return _agent_graph


def _history_messages(request: ChatRequest) -> list[tuple[str, str]]:
    messages: list[tuple[str, str]] = []
    for item in request.conversationHistory[-16:]:
        content = item.content.strip()
        if not content:
            continue
        role = "human" if item.role == "customer" else "ai"
        messages.append((role, content))
    text = request.message.text.strip()
    if text:
        messages.append(("human", text))
    return messages


def _json_object_from_text(text: str) -> dict:
    try:
        parsed = json.loads(text)
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}", text, flags=re.DOTALL)
        if not match:
            raise
        parsed = json.loads(match.group(0))
    if not isinstance(parsed, dict):
        raise ValueError("classifier response is not a JSON object")
    return parsed


def _semantic_object_from_text(text: str) -> dict:
    match = re.search(r"<semantic\b[^>]*>.*?</semantic>", text, flags=re.DOTALL | re.IGNORECASE)
    if not match:
        raise ValueError("semantic XML root not found")
    root = ET.fromstring(match.group(0))
    if root.tag.lower() != "semantic":
        raise ValueError("semantic XML root is invalid")
    fields = {
        "isOrderTurn": "isOrderTurn",
        "selectedProductIndex": "selectedProductIndex",
        "selectedProductName": "selectedProductName",
        "productCode": "productCode",
        "quantity": "quantity",
        "phone": "phone",
        "address": "address",
        "province": "province",
        "district": "district",
        "commune": "commune",
        "confirmation": "confirmation",
        "wantsChange": "wantsChange",
        "needsHuman": "needsHuman",
        "confidence": "confidence",
        "reason": "reason",
    }
    boolean_fields = {"isOrderTurn", "wantsChange", "needsHuman"}
    integer_fields = {"selectedProductIndex", "quantity"}
    result: dict[str, Any] = {}
    for child in root:
        if child.tag not in fields:
            continue
        value = (child.text or "").strip()
        key = fields[child.tag]
        if key in boolean_fields:
            result[key] = value.lower() == "true"
        elif key in integer_fields:
            result[key] = int(value) if value.isdigit() else None
        elif key == "confidence":
            result[key] = float(value) if value else 0.0
        else:
            result[key] = value
    return result


def _structured_order_object_from_text(text: str) -> dict:
    if re.search(r"<semantic\b", text, flags=re.IGNORECASE):
        return _semantic_object_from_text(text)
    return _json_object_from_text(text)


def _enrich_order_slots(slots: dict, request: ChatRequest) -> dict:
    text = request.message.text
    if slots.get("quantity") is None:
        match = re.search(r"\b(một|mot|hai|ba|bốn|bon|năm|nam|sáu|sau|bảy|bay|tám|tam|chín|chin|mười|muoi|\d{1,2})\s*(?:cái|chiếc|sp|sản phẩm)\b", text, re.IGNORECASE)
        if match:
            words = {"một": 1, "mot": 1, "hai": 2, "ba": 3, "bốn": 4, "bon": 4, "năm": 5, "nam": 5, "sáu": 6, "sau": 6, "bảy": 7, "bay": 7, "tám": 8, "tam": 8, "chín": 9, "chin": 9, "mười": 10, "muoi": 10}
            slots["quantity"] = words.get(match.group(1).lower(), int(match.group(1)) if match.group(1).isdigit() else None)
    if slots.get("phone") is None:
        slots["phone"] = _extract_phone(text)
    if slots.get("address") is None:
        match = re.search(r"\b(?:về|tới|đến|ship\s+về|giao\s+về)\s+(.+?)(?:\s+(?:nhé|nha|ạ|a))?$", text, re.IGNORECASE)
        if match:
            slots["address"] = match.group(1).strip()
    return slots


def _history_for_intent(request: ChatRequest) -> list[dict[str, str]]:
    history: list[dict[str, str]] = []
    for item in request.conversationHistory[-6:]:
        content = item.content.strip()
        if not content:
            continue
        role = "assistant" if item.role == "assistant" else "customer"
        history.append({"role": role, "content": content[:600]})
    return history


def _retrieval_for_intent(hits: list[SearchHit]) -> list[dict[str, Any]]:
    products: list[dict[str, Any]] = []
    for hit in hits[:4]:
        product = hit.product
        products.append(
            {
                "productCode": product.productCode,
                "name": product.name,
                "brand": product.brand,
                "status": product.status,
                "score": round(hit.score, 3),
            }
        )
    return products


def _history_has_order_context(request: ChatRequest) -> bool:
    if request.businessRules.activeOrderWorkflow:
        return True
    recent = "\n".join(item.content for item in request.conversationHistory[-6:]).lower()
    return any(
        marker in recent
        for marker in (
            "chốt mẫu",
            "chot mau",
            "xin số điện thoại",
            "xin so dien thoai",
            "địa chỉ giao",
            "dia chi giao",
            "xác nhận",
            "xac nhan",
            "thông tin đơn",
            "thong tin don",
        )
    )


def _order_history_for_llm(request: ChatRequest) -> list[dict[str, str]]:
    history: list[dict[str, str]] = []
    for item in request.conversationHistory[-10:]:
        content = item.content.strip()
        if not content:
            continue
        role = "assistant" if item.role == "assistant" else "customer"
        history.append({"role": role, "content": content[:1200]})
    return history


def _clean_order_slots(raw: dict) -> dict:
    def text_or_none(value: Any) -> str | None:
        if isinstance(value, str):
            stripped = value.strip()
            return stripped or None
        return None

    def int_or_none(value: Any) -> int | None:
        try:
            parsed = int(value)
        except (TypeError, ValueError):
            return None
        return parsed if 1 <= parsed <= 99 else None

    def bool_value(value: Any) -> bool:
        return bool(value) if isinstance(value, bool) else False

    confirmation = text_or_none(raw.get("confirmation"))
    if confirmation not in {"confirm", "reject"}:
        confirmation = None

    try:
        confidence = float(raw.get("confidence", 0.0))
    except (TypeError, ValueError):
        confidence = 0.0

    return {
        "isOrderTurn": bool_value(raw.get("isOrderTurn")),
        "selectedProductIndex": int_or_none(raw.get("selectedProductIndex")),
        "selectedProductName": text_or_none(raw.get("selectedProductName")),
        "productCode": text_or_none(raw.get("productCode")),
        "quantity": int_or_none(raw.get("quantity")),
        "phone": text_or_none(raw.get("phone")),
        "address": text_or_none(raw.get("address")),
        "province": text_or_none(raw.get("province")),
        "district": text_or_none(raw.get("district")),
        "commune": text_or_none(raw.get("commune")),
        "confirmation": confirmation,
        "wantsChange": bool_value(raw.get("wantsChange")),
        "needsHuman": bool_value(raw.get("needsHuman")),
        "confidence": max(0.0, min(1.0, confidence)),
        "reason": text_or_none(raw.get("reason")),
    }


def _empty_order_slots(reason: str, *, is_order_turn: bool = False) -> dict:
    return {
        "isOrderTurn": is_order_turn,
        "selectedProductIndex": None,
        "selectedProductName": None,
        "productCode": None,
        "quantity": None,
        "phone": None,
        "address": None,
        "province": None,
        "district": None,
        "commune": None,
        "confirmation": None,
        "wantsChange": False,
        "needsHuman": False,
        "confidence": 0.0,
        "reason": reason,
    }


def _interpret_order_turn_with_llm(request: ChatRequest, hits: list[SearchHit]) -> dict:
    if not request.businessRules.allowCreateOrder:
        return _empty_order_slots("Order workflow is disabled.")
    if not _has_real_openai_key():
        return _empty_order_slots("OPENAI_API_KEY is not configured.", is_order_turn=False)

    system_prompt = (
        "You extract structured order-progress information for a Vietnamese sales checkout flow. "
        "Return exactly one <semantic> XML document and no prose outside it. Do not write a customer reply. "
        "The API, not you, will validate address and persist the order. "
        "Infer from the current customer message plus recent history. Customers may choose a product by ordinal "
        "('1', '1 nhé', 'mẫu 2', 'cái đầu'), by product code, or by copying a product name. "
        "When the customer says 'chốt', 'lấy', 'mua', or equivalent after the assistant recommended exactly one product, "
        "set selectedProductName to that previously recommended product name from recentHistory. "
        "Do not select a different product from matchingProducts just because it appears in fresh retrieval. "
        "Do not invent missing slots. If a slot is not clearly present, use null. "
        "address must contain only delivery address text explicitly provided by the customer. Extract province, district, "
        "and commune separately; never copy them from an assistant suggestion or infer them from a map result. The checkout "
        "requires arbitrary customer-typed delivery detail + commune/ward (phường/xã) + city/province (tỉnh/thành phố); district is optional. Copy the delivery detail before those administrative fields verbatim without validating or rewriting it. "
        "If the current message only supplies missing address fields, combine them with earlier CUSTOMER address text. "
        "Never put a phone number, product code, "
        "quantity, or ordinal into the address field. "
        "Fields: isOrderTurn boolean, selectedProductIndex integer 1-based or null, selectedProductName string or null, "
        "productCode string or null, quantity integer or null, phone string or null, address string or null, "
        "province string or null, district string or null, commune string or null, "
        "confirmation 'confirm'|'reject'|null, wantsChange boolean, needsHuman boolean, confidence 0..1, reason string. "
        "Set isOrderTurn=true ONLY when the customer is actively progressing the current checkout: choosing a product for the order, giving a phone/address/quantity, confirming or cancelling the order, or answering a question the shop just asked during checkout. "
        "Set isOrderTurn=false when the customer asks a NEW product question that is not about proceeding the current order — e.g. 'shop có quạt không', 'mẫu nào rẻ nhất', 'so sánh cái 1 và 2', 'nồi cơm điện giá bao nhiêu'. These are product browsing, not order turns; leave all slots null. "
        "Even if there is an active order in history, a fresh product inquiry is isOrderTurn=false. "
        "For final confirmation, set confirmation=confirm only for a clear approval of the summarized order; "
        "set confirmation=reject or wantsChange=true when the customer says it is wrong, wants to change/cancel, or provides corrections.\n\n"
        "<order_fulfillment_skill>\n"
        f"{ORDER_FULFILLMENT_SKILL}\n"
        "</order_fulfillment_skill>\n"
        "<semantic_extraction_skill>\n"
        f"{SEMANTIC_EXTRACTION_SKILL}\n"
        "</semantic_extraction_skill>"
    )
    user_payload = {
        "currentMessage": request.message.text.strip(),
        "recentHistory": _order_history_for_llm(request),
        "businessRules": request.businessRules.model_dump(),
        "matchingProducts": _retrieval_for_intent(hits),
    }
    reasoning = _is_reasoning_model(OPENAI_MODEL_NAME)
    max_tokens_param = "max_completion_tokens" if reasoning else "max_tokens"
    # Reasoning models consume tokens for internal reasoning. Give them a large budget
    # so the final JSON output is not truncated to empty by thinking tokens.
    max_tokens_value = 2048 if reasoning else 320
    payload: dict[str, Any] = {
        "model": OPENAI_MODEL_NAME,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": json.dumps(user_payload, ensure_ascii=False)},
        ],
        max_tokens_param: max_tokens_value,
    }
    if not reasoning:
        payload["temperature"] = 0
    headers = {
        "Authorization": f"Bearer {os.getenv('OPENAI_API_KEY')}",
        "Content-Type": "application/json",
    }

    try:
        response = requests.post(
            f"{OPENAI_BASE_URL.rstrip('/')}/chat/completions",
            json=payload,
            headers=headers,
            timeout=_intent_llm_timeout(),
        )
        response.raise_for_status()
        content = response.json()["choices"][0]["message"]["content"].strip()
        return _enrich_order_slots(_clean_order_slots(_structured_order_object_from_text(content)), request)
    except Exception as exc:
        return _empty_order_slots(
            f"Order slot extraction failed: {type(exc).__name__}: {exc}",
            is_order_turn=False,
        )


def _classify_intent_with_llm(request: ChatRequest, hits: list[SearchHit]) -> IntentClassification:
    if _is_small_talk(request.message.text) and not _has_real_openai_key():
        return IntentClassification(
            intent="GENERAL_CHAT",
            confidence=0.92,
            reason="Local small-talk detector matched a greeting/acknowledgement.",
            search_query="",
        )

    if not _has_real_openai_key():
        if hits:
            return IntentClassification(
                intent="PRODUCT_SEARCH",
                confidence=0.72,
                reason="LLM classifier unavailable; using retrieved product match only.",
                error="OPENAI_API_KEY is not configured",
            )
        return IntentClassification(
            intent="GENERAL_CHAT",
            confidence=0.5,
            reason="LLM classifier unavailable and no product was retrieved.",
            error="OPENAI_API_KEY is not configured",
        )

    system_prompt = (
        "You classify ONE customer message for a Vietnamese home-appliance sales chatbot. "
        "Return ONLY compact JSON with keys: intent, confidence, reason, searchQuery, sortBy. "
        f"Allowed intents: {', '.join(sorted(INTENT_VALUES))}. "
        "Vietnamese customers write informally: no diacritics, teencode, abbreviations, slang "
        "(k/ko/kh/hem=không, dc/đc/duoc=được, sp=sản phẩm, re/rẻ=rẻ, bn=bao nhiêu, ship=giao hàng, "
        "m/mn=minh, ncd/ncđ=nồi cơm điện, lvs=lò vi sóng, quat=quạt, may xay=máy xay, bep tu=bếp từ, "
        "bh=bảo hành, chot=chốt, dat=đặt, lay=lấy, gia=giá, con hang=còn hàng, het hang=hết hàng). "
        "Infer the true meaning regardless of spelling. "
        "Read recentHistory before classifying short messages ('ok', '1', '38 ...', a phone number) — "
        "if the shop is collecting order info (activeOrderWorkflow true, or the shop just asked for "
        "phone/address/confirmation, or the customer already said chốt/mua/đặt), those short answers are ORDER_INTENT, "
        "not GENERAL_CHAT / CUSTOMER_PHONE / ASK_HUMAN. A standalone short token with no order context is GENERAL_CHAT. "
        "Apply the intent_routing_skill priority rules in order: active order flow > phone entity > explicit human request "
        "> ranking > budget filter > complaint > fallback. "
        "PRODUCT_SEARCH: product info, recommendations, specs, price, warranty, stock, availability, filters, ranking. "
        "ORDER_INTENT: buy / place / confirm / ship / close / cancel / modify an order, and short checkout answers. "
        "PRICE_NEGOTIATION: ask shop to lower/match/discount a listed price — a budget filter is NOT negotiation. "
        "COMPLAINT: defects, returns, refunds, bad experience, wrong/missing delivery — even if a product name appears. "
        "ASK_HUMAN: ONLY explicit request for a real person/staff/consultant/callback/hotline. "
        "Greetings (hello, hi, chao, helo) and messages that simply lack a product question are GENERAL_CHAT, NOT ASK_HUMAN. "
        "Never hand off just because there is no product inquiry. "
        "OUT_OF_KB: asks for product/shop info but matchingProducts is empty/irrelevant and it is not a ranking/budget question. "
        "CUSTOMER_PHONE: ONLY when a phone number appears and there is NO active order flow. "
        "searchQuery: clean Vietnamese WITH diacritics, expanding abbreviations "
        "('co ncd toshiba k' -> 'nồi cơm điện Toshiba'; 'lvs sharp re' -> 'lò vi sóng Sharp rẻ'). "
        "Combine with prior product context for follow-up filters "
        "(history 'nồi cơm điện' + 'dưới 10 triệu' -> 'nồi cơm điện dưới 10 triệu'). "
        "Empty searchQuery for negotiation/complaint/human/standalone-phone/small-talk. "
        "sortBy: cheapest | most_expensive | biggest_discount for ranking; otherwise null. "
        "Do not answer the customer. Do not output anything outside the JSON.\n\n"
        "<intent_routing_skill>\n"
        f"{INTENT_ROUTING_SKILL}\n"
        "</intent_routing_skill>"
    )
    user_payload = {
        "message": request.message.text.strip(),
        "recentHistory": _history_for_intent(request),
        "businessRules": request.businessRules.model_dump(),
        "matchingProducts": _retrieval_for_intent(hits),
    }
    reasoning = _is_reasoning_model(OPENAI_MODEL_NAME)
    max_tokens_param = "max_completion_tokens" if reasoning else "max_tokens"
    # Reasoning models consume tokens for internal reasoning; give them enough budget
    # so the final JSON output is not truncated to empty.
    # Reasoning models consume tokens for internal reasoning. Give them a large budget
    # so the final JSON output is not truncated to empty by thinking tokens.
    max_tokens_value = 2048 if reasoning else 260
    payload: dict[str, Any] = {
        "model": OPENAI_MODEL_NAME,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": json.dumps(user_payload, ensure_ascii=False)},
        ],
        max_tokens_param: max_tokens_value,
    }
    if not reasoning:
        payload["temperature"] = 0
    headers = {
        "Authorization": f"Bearer {os.getenv('OPENAI_API_KEY')}",
        "Content-Type": "application/json",
    }

    try:
        response = requests.post(
            f"{OPENAI_BASE_URL.rstrip('/')}/chat/completions",
            json=payload,
            headers=headers,
            timeout=_intent_llm_timeout(),
        )
        response.raise_for_status()
        content = response.json()["choices"][0]["message"]["content"].strip()
        parsed = _json_object_from_text(content)
        intent = str(parsed.get("intent", "")).strip().upper()
        confidence = max(0.0, min(1.0, float(parsed.get("confidence", 0.0))))
        reason = str(parsed.get("reason") or "").strip()
        search_query = str(parsed.get("searchQuery") or "").strip() or None
        sort_by_raw = str(parsed.get("sortBy") or "").strip()
        sort_by = sort_by_raw if sort_by_raw in SORT_BY_VALUES else None
    except Exception as exc:
        if hits:
            return IntentClassification(
                intent="PRODUCT_SEARCH",
                confidence=0.7,
                reason="LLM classifier failed; using retrieved product match only.",
                error=f"{type(exc).__name__}: {exc}",
            )
        return IntentClassification(
            intent="GENERAL_CHAT",
            confidence=0.5,
            reason="LLM classifier failed and no product was retrieved.",
            error=f"{type(exc).__name__}: {exc}",
        )

    if intent not in INTENT_VALUES:
        return IntentClassification(
            intent="PRODUCT_SEARCH" if hits else "GENERAL_CHAT",
            confidence=0.5,
            reason=f"LLM returned invalid intent: {intent}",
            model=OPENAI_MODEL_NAME,
            error=f"invalid intent: {intent}",
        )
    return IntentClassification(
        intent=intent,
        confidence=confidence,
        reason=reason,
        model=OPENAI_MODEL_NAME,
        search_query=search_query,
        sort_by=sort_by,
    )


def _intent_debug(classification: IntentClassification) -> dict[str, Any]:
    debug: dict[str, Any] = {
        "intent": classification.intent,
        "intentConfidence": classification.confidence,
        "intentModel": classification.model,
    }
    if classification.reason:
        debug["intentReason"] = classification.reason
    if classification.error:
        debug["intentError"] = classification.error
    if classification.sort_by:
        debug["intentSortBy"] = classification.sort_by
    if classification.search_query:
        debug["intentSearchQuery"] = classification.search_query
    return debug


def _meaningful_hits(query: str, hits: list[SearchHit]) -> list[SearchHit]:
    if PRODUCT_CODE_RE.search(query):
        return hits
    return [hit for hit in hits if hit.score >= MIN_PRODUCT_HIT_SCORE]


def _is_small_talk(text: str) -> bool:
    normalized = normalize_text(text)
    return bool(normalized) and any(re.fullmatch(pattern, normalized) for pattern in SMALL_TALK_PATTERNS)


def _is_product_change_request(text: str) -> bool:
    return bool(_PRODUCT_CHANGE_RE.search(normalize_text(text)))


def _is_bare_order_rejection(text: str) -> bool:
    return bool(_BARE_ORDER_REJECTION_RE.fullmatch(normalize_text(text)))


def _is_ordinal_selection(text: str) -> bool:
    """'1', 'mẫu 2', 'cái đầu', 'thứ 3' — customer is picking from a numbered list."""
    return bool(_ORDINAL_SELECTION_RE.match(text.strip()))


def _assistant_just_listed_products(request: ChatRequest) -> bool:
    """The bot's last reply contained a numbered product list."""
    for item in reversed(request.conversationHistory):
        if item.role == "assistant":
            return bool(_ASSISTANT_LIST_RE.search(item.content))
    return False


def _small_talk_reply(text: str) -> str:
    normalized = normalize_text(text)
    if re.fullmatch(r"(cam on|thanks|thank you|tks)", normalized):
        return "Dạ em cảm ơn mình ạ. Mình cần tìm món gia dụng nào thì nhắn em hỗ trợ ngay nha."
    if re.fullmatch(r"(bye|tam biet)", normalized):
        return "Dạ em chào mình ạ. Khi nào cần xem sản phẩm gia dụng thì mình nhắn em nhé."
    return (
        "Dạ em chào mình ạ. Shop có nồi cơm, lò vi sóng, máy xay/ép, máy hút bụi, quạt... "
        "Mình đang cần món nào để em gợi ý nhanh nhé?"
    )


def _is_budget_filter_text(text: str, price_min: int | None, price_max: int | None) -> bool:
    """A short price-only follow-up should refine the prior product search, not trigger handoff."""
    if price_min is None and price_max is None:
        return False
    return not _has_product_tokens(text)


def _handoff_message(reason: str) -> tuple[str, list[str]]:
    if reason == "CUSTOMER_PHONE":
        return "Dạ em đã ghi nhận số điện thoại của mình và chuyển tư vấn viên hỗ trợ chốt đơn ạ.", ["Cần chốt đơn"]
    if reason == "ORDER_INTENT":
        return "Dạ em đã ghi nhận nhu cầu đặt hàng và chuyển tư vấn viên hỗ trợ chốt đơn cho mình ạ.", ["Cần chốt đơn"]
    if reason == "COMPLAINT":
        return "Dạ em xin lỗi vì trải nghiệm chưa tốt. Em sẽ chuyển tư vấn viên kiểm tra và hỗ trợ mình ngay ạ.", ["Khiếu nại"]
    if reason == "ASK_HUMAN":
        return "Dạ em sẽ chuyển tư vấn viên hỗ trợ trực tiếp cho mình ạ.", ["Yêu cầu gặp NV"]
    if reason == "PRICE_NEGOTIATION":
        return "Dạ giá em tư vấn theo giá đang có trong hệ thống. Phần ưu đãi thêm em chuyển tư vấn viên kiểm tra giúp mình ạ.", ["Thương lượng giá"]
    return "Dạ hiện em chưa tìm thấy sản phẩm phù hợp trong dữ liệu của shop. Em sẽ chuyển tư vấn viên kiểm tra thêm giúp mình ạ.", ["Ngoài dữ liệu"]


def _extract_phone(text: str) -> str | None:
    """Tách số điện thoại khách gửi, bỏ qua dấu cách / . / - / ngoặc khu vực."""
    # Chuẩn hóa mã vùng dạng (028), (0234)... thành 028..., 0234... để regex dễ bắt.
    normalized = re.sub(r"\((0\d{1,2})\)", r"\1", text)
    match = PHONE_RE.search(normalized)
    if not match:
        return None
    # Trả về dạng sạch, giữ +84/84/0 để nhân viên đọc được.
    return re.sub(r"[\s.\-]", "", match.group(0))


def _handoff_data(
    reason: str,
    request: ChatRequest,
    hits: list[SearchHit],
    classification: IntentClassification,
    started: float,
    model: str = LOCAL_MODEL_NAME,
    extracted_phone: str | None = None,
) -> dict:
    reply, tags = _handoff_message(reason)
    debug = _intent_debug(classification)
    debug["classifiedIntent"] = classification.intent
    debug.update(
        {
            "intent": reason,
            "retrievalQuery": request.message.text.strip(),
            "model": model,
            "latencyMs": int((perf_counter() - started) * 1000),
            "phoneDetected": reason == "CUSTOMER_PHONE",
        }
    )
    if extracted_phone:
        debug["extractedPhone"] = extracted_phone
    return {
        "reply": reply,
        "confidence": max(classification.confidence, 0.66),
        "handoff": True,
        "handoffReason": reason,
        "tags": tags,
        "retrievedProducts": [hit.product.to_retrieved_product() for hit in hits[:3]],
        "debug": debug,
    }


def _order_intent_data(
    request: ChatRequest,
    hits: list[SearchHit],
    classification: IntentClassification,
    started: float,
    order_slots: dict | None = None,
    model: str = LOCAL_MODEL_NAME,
) -> dict:
    if hits:
        reply = (
            "Dạ em hỗ trợ mình lên đơn được ạ. "
            "Em sẽ kiểm tra đủ sản phẩm, số điện thoại và địa chỉ giao hàng trước khi xác nhận đơn cho mình nhé."
        )
    else:
        reply = (
            "Dạ mình muốn đặt mẫu nào ạ? "
            "Mình gửi giúp em tên/mã sản phẩm hoặc chọn lại mẫu trong danh sách em vừa tư vấn nhé."
        )
    debug = _intent_debug(classification)
    debug.update(
        {
            "intent": "ORDER_INTENT",
            "orderWorkflow": "collect_slots",
            "orderSkillLoaded": bool(ORDER_FULFILLMENT_SKILL),
            "orderSlots": order_slots or _empty_order_slots("Order slots were not requested."),
            "retrievalQuery": request.message.text.strip(),
            "model": model,
            "latencyMs": int((perf_counter() - started) * 1000),
        }
    )
    return {
        "reply": reply,
        "confidence": max(classification.confidence, 0.86),
        "handoff": False,
        "handoffReason": None,
        "tags": ["Cần chốt đơn"],
        "retrievedProducts": [hit.product.to_retrieved_product() for hit in hits[:3]],
        "debug": debug,
    }


def _product_change_data(request: ChatRequest, started: float, reason: str, model: str = LOCAL_MODEL_NAME) -> dict:
    debug = {
        "intent": "PRODUCT_CHANGE",
        "classifiedIntent": "GENERAL_CHAT",
        "intentConfidence": 0.9,
        "intentReason": reason,
        "retrievalQuery": request.message.text.strip(),
        "model": model,
        "latencyMs": int((perf_counter() - started) * 1000),
    }
    return {
        "reply": "Dạ được ạ. Mình muốn xem sang món nào, hay cho em xin tầm giá để em gợi ý lại cho đúng nhu cầu nhé?",
        "confidence": 0.9,
        "handoff": False,
        "handoffReason": None,
        "tags": [],
        "retrievedProducts": [],
        "debug": debug,
    }


def _discount_pct(product) -> int:
    if product.price and product.finalPrice and product.price > 0 and product.finalPrice < product.price:
        return round((product.price - product.finalPrice) / product.price * 100)
    return 0


def _discount_amount(product) -> int:
    if product.price and product.finalPrice and product.price > product.finalPrice:
        return int(product.price - product.finalPrice)
    return 0


def _sorted_hits(hits: list[SearchHit], sort_intent: str | None) -> list[SearchHit]:
    if sort_intent == "biggest_discount":
        return sorted(hits, key=lambda h: (_discount_pct(h.product), _discount_amount(h.product)), reverse=True)
    if sort_intent == "cheapest":
        return sorted(hits, key=lambda h: (h.product.finalPrice or h.product.price or 10**18))
    if sort_intent == "most_expensive":
        return sorted(hits, key=lambda h: (h.product.finalPrice or h.product.price or 0), reverse=True)
    return hits


def _catalog_ranked_hits(
    kb: ProductKB,
    sort_intent: str | None,
    limit: int = 8,
    min_price: int | None = None,
    max_price: int | None = None,
) -> list[SearchHit]:
    if not sort_intent:
        return []

    hits: list[SearchHit] = []
    for product in kb.products:
        effective_price = product.finalPrice or product.price
        if not effective_price:
            continue
        if max_price is not None and effective_price > max_price:
            continue
        if min_price is not None and effective_price < min_price:
            continue

        score = 8.0
        if product.status == IN_STOCK_STATUS:
            score += 0.25
        hits.append(SearchHit(product=product, score=score))

    return _sorted_hits(hits, sort_intent)[: max(1, min(limit, 8))]


def _format_product_line(hit: SearchHit) -> str:
    product = hit.product
    price = format_vnd(product.finalPrice or product.price)
    pct = _discount_pct(product)
    deal = f", đang giảm {pct}%" if pct else ""
    stock = "còn hàng" if product.status == IN_STOCK_STATUS else f"trạng thái {product.status or 'chưa rõ'}"
    brand = f", {product.brand}" if product.brand else ""
    return f"{product.name} ({price}{deal}, {stock}{brand})"


def _reply_for_hits(hits: list[SearchHit], sort_intent: str | None = None) -> str:
    if not hits:
        return (
            "Dạ mẫu mình đang hỏi thì hiện em chưa thấy trong kho ạ. Mình mô tả thêm chút "
            "(loại, tầm giá, hay thương hiệu mình thích) để em tìm mẫu hợp hơn nhé?"
        )

    top = hits[0].product
    top_price = format_vnd(top.finalPrice or top.price)

    if sort_intent == "biggest_discount":
        pct = _discount_pct(top)
        head = (
            f"Dạ giảm sâu nhất hiện tại là {top.name} — giảm {pct}%, còn {top_price} "
            f"(giá gốc {format_vnd(top.price)}) ạ."
            if pct else f"Dạ em gợi ý {top.name}, giá {top_price} ạ."
        )
        extras = [f"{h.product.name} (giảm {_discount_pct(h.product)}%)" for h in hits[1:3] if _discount_pct(h.product)]
        tail = f" Ngoài ra còn {', '.join(extras)} cũng đang ưu đãi tốt." if extras else ""
        return head + tail + " Mình ưng mẫu nào để em gửi thêm chi tiết nha?"

    if sort_intent == "cheapest":
        stock = "còn hàng" if top.status == IN_STOCK_STATUS else (top.status or "chưa rõ")
        return (
            f"Dạ rẻ nhất là {top.name} — chỉ {top_price} ({stock}) ạ. "
            "Mình cần thêm tiêu chí gì (thương hiệu, dung tích) để em lọc tiếp không?"
        )

    if sort_intent == "most_expensive":
        return (
            f"Dạ cao cấp nhất nhóm này là {top.name}, giá {top_price} ạ. "
            "Mình thiên về dòng xịn hay chỉ cần đủ dùng để em tư vấn cho hợp túi tiền nhỉ?"
        )

    if len(hits) == 1:
        availability = "còn hàng" if top.status == IN_STOCK_STATUS else f"đang {top.status or 'chưa rõ'}"
        warranty = f" Bảo hành {top.warranty}." if top.warranty else ""
        pct = _discount_pct(top)
        deal = f" (đang giảm {pct}%)" if pct else ""
        return (
            f"Dạ shop có {top.name} nha, giá {top_price}{deal}, sản phẩm {availability}.{warranty} "
            "Mình muốn em nói thêm về dung tích/công suất hay so vài mẫu cho dễ chọn ạ?"
        )

    items = "\n".join(f"{index}. {_format_product_line(hit)}" for index, hit in enumerate(hits[:3], 1))
    # Dòng trống ngăn 3 tin: mở đầu / danh sách sản phẩm (gom 1 tin) / câu hỏi chốt.
    return (
        "Dạ có vài mẫu hợp với mình nè 👇\n\n"
        + items
        + "\n\nMình thích mẫu nào hay tầm giá bao nhiêu để em chọn giúp mẫu ưng nhất nha?"
    )


def _general_reply() -> str:
    return (
        "Dạ shop mình có nồi cơm, lò vi sóng, máy xay/ép, máy hút bụi, quạt... đủ cả ạ. "
        "Mình đang cần món nào, hay cho em xin tầm giá để em gợi ý nhanh nhé?"
    )


_GEMINI_SYSTEM = (
    "Bạn là nhân viên tư vấn bán đồ gia dụng, nhắn tin tự nhiên như người thật trên Messenger: "
    "ấm áp, có 'dạ/mình/em', đôi khi 1 emoji nhẹ, không máy móc, KHÔNG markdown (** hay #).\n"
    "NHỚ toàn bộ hội thoại: gộp thông tin khách đã nói (loại, giá, nhu cầu, mẫu đang quan tâm), không hỏi lại cái đã biết.\n"
    "SLOT: trước khi liệt kê mẫu cụ thể, cần đủ (1) LOẠI sản phẩm cụ thể và (2) TẦM GIÁ. "
    "Nếu khách nói chung chung (vd chỉ 'quạt') thì HỎI rõ loại kèm ví dụ (quạt cầm tay/cây/trần/để bàn...) và ĐỪNG liệt kê mẫu vội. "
    "Chưa biết ngân sách thì hỏi tầm giá. Đủ 2 thông tin mới gợi ý 2-3 mẫu.\n"
    "FOCUS: nếu khách đang dồn quan tâm vào MỘT mẫu (hỏi sâu, 'lấy cái này', 'cái Toshiba thế nào') thì TẬP TRUNG chốt đúng mẫu đó: "
    "nêu điểm mạnh + tạo cảm giác nên quyết sớm một cách TRUNG THỰC (đang giảm %, còn hàng có hạn, bán chạy), mời lên đơn; KHÔNG giới thiệu mẫu khác.\n"
    "CHỈ dùng sản phẩm trong danh sách được cung cấp, không bịa. Báo 'giá sau giảm' là chính. "
    "Hỏi rẻ nhất/giảm sâu nhất/đắt nhất thì nêu thẳng mẫu đúng trước. Chỉ nói 'còn hàng' khi trạng thái là 'Còn hàng'.\n"
    "CÁCH NHẮN (quan trọng): tách các TIN bằng MỘT DÒNG TRỐNG (xuống dòng 2 lần). "
    "Câu mở đầu để riêng 1 tin. TOÀN BỘ danh sách sản phẩm gom vào MỘT tin duy nhất — trong tin đó mỗi sản phẩm "
    "và mỗi dòng thông tin (tên / thông số / giá / bảo hành) xuống dòng ĐƠN cho dễ đọc; KHÔNG tách từng sản phẩm "
    "hay từng dòng thành tin riêng, KHÔNG nhồi cả sản phẩm vào một dòng dài. Câu hỏi chốt để riêng 1 tin. "
    "Đừng để dòng trống sau mỗi câu lẻ. Kết thúc bằng 1 câu hỏi bán hàng tự nhiên."
)


def _gemini_reply(request: ChatRequest, hits: list[SearchHit], sort_intent: str | None) -> str | None:
    """Khi OpenAI lỗi/timeout: dùng Gemini (đang chạy được) viết câu trả lời tự nhiên từ sản phẩm đã tìm."""
    if not _has_real_gemini_key() or not hits:
        return None
    try:
        from google import genai

        client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))
        catalog = "\n".join(
            f"- {h.product.name} | mã {h.product.productCode} | giá gốc {format_vnd(h.product.price)} | "
            f"giá sau giảm {format_vnd(h.product.finalPrice or h.product.price)} | giảm {_discount_pct(h.product)}% | "
            f"{h.product.status or 'chưa rõ'}"
            + (f" | bảo hành {h.product.warranty}" if h.product.warranty else "")
            for h in hits[:5]
        )
        history = "\n".join(
            f"{'Khách' if item.role == 'customer' else 'Tư vấn'}: {item.content.strip()}"
            for item in request.conversationHistory[-12:]
            if item.content.strip()
        )
        sort_note = {
            "biggest_discount": "Khách muốn mẫu GIẢM GIÁ SÂU NHẤT — nêu mẫu có % giảm cao nhất trước.",
            "cheapest": "Khách muốn mẫu RẺ NHẤT — nêu mẫu giá thấp nhất trước.",
            "most_expensive": "Khách muốn mẫu CAO CẤP/ĐẮT NHẤT — nêu mẫu giá cao nhất trước.",
        }.get(sort_intent or "", "")
        prompt = (
            f"{_GEMINI_SYSTEM}\n\nLịch sử gần đây:\n{history}\n\n"
            f"Sản phẩm tìm được (CHỈ dùng các mẫu này):\n{catalog}\n\n"
            f"{sort_note}\n\nKhách vừa nhắn: \"{request.message.text.strip()}\"\n\n"
            "Viết câu trả lời tư vấn tự nhiên (2-5 câu):"
        )
        model = os.getenv("GEMINI_TEXT_MODEL", os.getenv("GEMINI_VISION_MODEL", "gemini-2.5-flash"))
        response = client.models.generate_content(
            model=model,
            contents=[prompt],
            config={"temperature": 0.6, "max_output_tokens": 500},
        )
        reply = (getattr(response, "text", "") or "").strip()
        return reply or None
    except Exception as exc:  # noqa: BLE001
        print(f"[WARN] Gemini reply fallback error: {type(exc).__name__}: {exc}")
        return None


AGENT_INVOKE_TIMEOUT_SECONDS = float(os.getenv("AGENT_INVOKE_TIMEOUT_SECONDS", "30"))

def _invoke_agent_reply(request: ChatRequest) -> tuple[str | None, str | None]:
    if os.getenv("AI_DISABLE_AGENT", "").lower() in {"1", "true", "yes"}:
        return None, "agent disabled by AI_DISABLE_AGENT"
    if not _has_real_openai_key():
        return None, "OPENAI_API_KEY is not configured"

    graph = _get_agent_graph()
    if graph is None:
        return None, _agent_graph_error or "agent graph unavailable"

    messages = _history_messages(request)
    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=1) as executor:
            future = executor.submit(graph.invoke, {"messages": messages})
            result = future.result(timeout=AGENT_INVOKE_TIMEOUT_SECONDS)
        final = result["messages"][-1]
        reply = str(getattr(final, "content", final) or "").strip()
    except concurrent.futures.TimeoutError:
        return None, f"agent invoke exceeded {AGENT_INVOKE_TIMEOUT_SECONDS:.0f}s timeout"
    except Exception as exc:
        return None, f"{type(exc).__name__}: {exc}"

    return reply or None, None


def _with_low_confidence_handoff(data: dict, request: ChatRequest) -> dict:
    rules = request.businessRules
    debug_intent = data.get("debug", {}).get("intent")
    if (
        not data.get("handoff")
        and debug_intent not in {"GENERAL_CHAT", "EMPTY_MESSAGE"}
        and not data.get("retrievedProducts")  # đã có sản phẩm gợi ý thì cứ tư vấn, không handoff vì "thiếu tự tin"
        and rules.handoffWhenLowConfidence
        and float(data.get("confidence", 0.0)) < rules.minConfidence
    ):
        data["handoff"] = True
        data["handoffReason"] = "LOW_CONFIDENCE"
        data["tags"] = ["Cần kiểm tra"]
        data["reply"] = "Dạ em chưa đủ tự tin để tư vấn chính xác. Em sẽ chuyển tư vấn viên kiểm tra thêm giúp mình ạ."
        debug = data.setdefault("debug", {})
        debug["lowConfidenceThreshold"] = rules.minConfidence
    return data


_MODEL_TOKEN_RE = re.compile(r"[A-Za-z0-9][A-Za-z0-9\-]{3,}")


def _distinctive_tokens(name: str) -> list[str]:
    """Lấy các 'mã model' đặc trưng từ tên sản phẩm (vd F-LSA10VN, SHD7346, P16R1)."""
    tokens: list[str] = []
    for tok in _MODEL_TOKEN_RE.findall(name or ""):
        has_alpha = any(c.isalpha() for c in tok)
        has_digit = any(c.isdigit() for c in tok)
        if "-" in tok or (len(tok) >= 5 and has_alpha and has_digit):
            tokens.append(tok.upper())
    return tokens


def _products_mentioned_in_reply(reply: str, products: list) -> list:
    """Các sản phẩm trong KB mà câu trả lời THỰC SỰ nhắc tới (theo mã model hoặc mã SP),
    đúng thứ tự xuất hiện — để product cards khớp với nội dung AI nói."""
    if not reply:
        return []
    upper = reply.upper()
    found: list[tuple[int, Any]] = []
    seen: set[str] = set()
    for product in products:
        if not product.productCode or product.productCode in seen:
            continue
        positions = [upper.find(tok) for tok in _distinctive_tokens(product.name) if tok in upper]
        if product.productCode.upper() in upper:
            positions.append(upper.find(product.productCode.upper()))
        if positions:
            found.append((min(positions), product))
            seen.add(product.productCode)
    found.sort(key=lambda item: item[0])
    return [product for _, product in found]


_PRICE_WORDS = {
    "duoi", "tren", "trieu", "tr", "cu", "k", "nghin", "ngan", "tam", "khoang",
    "gia", "co", "ma", "gan", "hon", "re", "mac", "tien", "vnd", "dong", "muc",
    "chi", "qua", "toi", "khong", "tro", "xuong", "tu", "den", "thap", "chua",
    "it", "nhat", "da", "dat", "cao", "cap", "xin",
    "san", "pham", "mau", "hang", "loai", "cai", "nao",
    "product", "products", "item", "items", "which", "what", "most", "least",
    "expensive", "highest", "priced", "price", "premium", "priciest", "cheapest",
    "lowest", "cheap", "affordable", "discount", "deal", "sale", "best", "biggest",
    "dung", "home", "household", "appliance", "appliances", "catalog", "all", "store",
    "giam", "sau", "nhieu", "manh", "soc", "khuyen", "mai", "uu", "dai",
}


def _has_product_tokens(text: str) -> bool:
    return any(
        not tok.isdigit() and tok not in _PRICE_WORDS
        for tok in meaningful_query_tokens(text)
    )


def _fallback_query(request: ChatRequest, text: str) -> str:
    """Khi LLM lỗi: nếu câu hiện tại chỉ là tinh chỉnh giá (không có từ khoá sản phẩm),
    mượn ngữ cảnh từ tin nhắn khách gần nhất có sản phẩm để giữ đúng danh mục."""
    if _has_product_tokens(text):
        return text
    for item in reversed(request.conversationHistory):
        if item.role == "customer" and _has_product_tokens(item.content):
            return f"{item.content} {text}"
    return text


def _recent_customer_text(request: ChatRequest, current: str, turns: int = 8) -> str:
    parts = [
        item.content
        for item in request.conversationHistory[-turns:]
        if item.role == "customer" and item.content.strip() and not item.content.startswith("[")
    ]
    parts.append(current)
    return " ".join(parts)


def _missing_slots(request: ChatRequest, text: str) -> tuple[list[str], str]:
    """(Fallback khi không có LLM) Thiếu slot nào: 'type' / 'price'. Kèm ví dụ loại con."""
    context = _recent_customer_text(request, text)
    price_min, price_max = parse_price_constraint(context)
    has_price = price_min is not None or price_max is not None
    category = detect_category(context)
    type_ok = category is not None and (category not in CATEGORY_SUBTYPES or has_subtype(context, category))
    missing: list[str] = []
    if not type_ok:
        missing.append("type")
    if not has_price:
        missing.append("price")
    examples = CATEGORY_SUBTYPES.get(category or "", {}).get("examples", "")
    return missing, examples


def _clarify_template(missing: list[str], examples: str) -> str:
    if "type" in missing:
        if examples:
            return f"Dạ mình cần loại nào ạ? Ví dụ: {examples}.\nMình cho em xin tầm giá mong muốn nữa để em lọc cho đúng nhé?"
        return (
            "Dạ mình đang cần sản phẩm gì ạ (nồi cơm, quạt, máy hút bụi...)?\n"
            "Và tầm giá khoảng bao nhiêu để em chọn mẫu hợp nhất ạ?"
        )
    return "Dạ mình muốn tầm giá khoảng bao nhiêu ạ?\nEm lọc mẫu hợp túi tiền nhất cho mình nha 😊"


def _split_bubbles(reply: str, max_bubbles: int = 6) -> list[str]:
    """Tách câu trả lời thành 'bong bóng' theo ĐOẠN (ngăn bằng dòng trống). Giữ nguyên xuống
    dòng đơn trong mỗi đoạn -> cả danh sách sản phẩm nằm gọn trong MỘT tin, không vụn từng dòng."""
    text = (reply or "").strip()
    if not text:
        return []
    segs = [s.strip() for s in re.split(r"\n[ \t]*\n+", text) if s.strip()]
    return segs[:max_bubbles] if segs else [text]


def _chat_data(request: ChatRequest, kb: ProductKB) -> dict:
    started = perf_counter()
    text = request.message.text.strip()

    if not text:
        data = {
            "reply": "Dạ mình gửi tin nhắn hoặc hình ảnh sản phẩm để em hỗ trợ nhé.",
            "confidence": 0.7,
            "handoff": False,
            "handoffReason": None,
            "tags": [],
            "retrievedProducts": [],
            "debug": {
                "intent": "EMPTY_MESSAGE",
                "model": LOCAL_MODEL_NAME,
                "latencyMs": int((perf_counter() - started) * 1000),
            },
        }
        return _with_low_confidence_handoff(data, request)

    extracted_phone = _extract_phone(text)
    order_context = request.businessRules.allowCreateOrder and _history_has_order_context(request)

    # Số điện thoại là THỰC THỂ (regex), không phải keyword ý định — giữ lại.
    if request.businessRules.handoffWhenPhoneDetected and extracted_phone and not order_context:
        classification = IntentClassification(
            intent="CUSTOMER_PHONE",
            confidence=0.98,
            reason="Phone number entity detected.",
        )
        phone_hits = _meaningful_hits(text, kb.search(text, limit=4))
        return _handoff_data(
            "CUSTOMER_PHONE", request, phone_hits, classification, started, extracted_phone=extracted_phone
        )

    small_talk = _is_small_talk(text) and not order_context

    # Ràng buộc GIÁ (entity) — áp dụng kể cả khi LLM lỗi (vd khách nói "dưới 1 triệu").
    price_min, price_max = parse_price_constraint(text)
    # Truy hồi thô làm ngữ cảnh cho LLM phân loại.
    raw_hits = _meaningful_hits(text, kb.search(text, limit=8, min_price=price_min, max_price=price_max))
    # FULL-LLM intent: hiểu cả viết tắt / tiếng lóng / không dấu (không còn keyword gate).
    classification = _classify_intent_with_llm(request, raw_hits)
    final_intent = classification.intent
    if classification.model:
        print(f"[INFO] Intent classified by {classification.model}: {final_intent} (confidence {classification.confidence:.2f})")
    elif classification.error:
        print(f"[WARN] Intent classification failed: {classification.error}")

    # Heuristic: short ordinal replies ('1', 'mẫu 2', 'cái đầu') right after the bot
    # listed numbered products are an option selection, not a fresh product search.
    if (
        request.businessRules.allowCreateOrder
        and final_intent in {"PRODUCT_SEARCH", "GENERAL_CHAT", "OUT_OF_KB"}
        and _is_ordinal_selection(text)
        and _assistant_just_listed_products(request)
    ):
        classification = IntentClassification(
            intent="ORDER_INTENT",
            confidence=max(classification.confidence, 0.82),
            reason=f"Ordinal selection after product list overrode classifier intent {final_intent}.",
            model=classification.model,
            error=classification.error,
            search_query=classification.search_query,
            sort_by=classification.sort_by,
        )
        final_intent = classification.intent
        print(f"[INFO] Ordinal selection heuristic upgraded intent to ORDER_INTENT")

    # Câu tìm kiếm: ưu tiên searchQuery LLM; nếu LLM lỗi thì mượn ngữ cảnh tin khách gần nhất.
    sort_intent = classification.sort_by
    if not sort_intent and (classification.error or classification.model == LOCAL_MODEL_NAME):
        sort_intent = parse_sort_intent(text)

    # Guard: budget constraints like "dưới 1 triệu" / "tầm 500k" are not ranking intent.
    # Only keep sort_intent when the user explicitly says rẻ nhất / đắt nhất / giảm sâu nhất.
    if sort_intent and (price_min is not None or price_max is not None) and not parse_sort_intent(text):
        sort_intent = None

    query_for_search = classification.search_query or _fallback_query(request, text)
    broad_catalog_rank = bool(sort_intent and not _has_product_tokens(query_for_search))
    ranked_catalog_hits = (
        _catalog_ranked_hits(kb, sort_intent, min_price=price_min, max_price=price_max)
        if broad_catalog_rank
        else []
    )

    hits = _meaningful_hits(
        query_for_search,
        kb.search(query_for_search, limit=8, min_price=price_min, max_price=price_max),
    )
    if not hits:
        hits = raw_hits
    if sort_intent and not broad_catalog_rank and _has_product_tokens(query_for_search):
        ranked_matching_hits = _meaningful_hits(
            query_for_search,
            kb.search(
                query_for_search,
                limit=max(8, len(kb.products)),
                min_price=price_min,
                max_price=price_max,
            ),
        )
        if ranked_matching_hits:
            hits = ranked_matching_hits
    if sort_intent:
        if broad_catalog_rank:
            hits = ranked_catalog_hits or _catalog_ranked_hits(
                kb,
                sort_intent,
                min_price=price_min,
                max_price=price_max,
            )
            if hits and final_intent in {"PRICE_NEGOTIATION", "OUT_OF_KB", "GENERAL_CHAT"}:
                classification = IntentClassification(
                    intent="PRODUCT_SEARCH",
                    confidence=max(classification.confidence, 0.86),
                    reason=(
                        f"Catalog ranking guard overrode classifier intent {final_intent}; "
                        f"sort_intent={sort_intent}."
                    ),
                    model=classification.model,
                    error=classification.error,
                    search_query=query_for_search,
                    sort_by=sort_intent,
                )
                final_intent = classification.intent
        elif hits:
            hits = _sorted_hits(hits, sort_intent)
            if final_intent in {"PRICE_NEGOTIATION", "OUT_OF_KB", "GENERAL_CHAT"}:
                classification = IntentClassification(
                    intent="PRODUCT_SEARCH",
                    confidence=max(classification.confidence, 0.86),
                    reason=(
                        f"Catalog ranking guard overrode classifier intent {final_intent}; "
                        f"sort_intent={sort_intent}."
                    ),
                    model=classification.model,
                    error=classification.error,
                    search_query=query_for_search,
                    sort_by=sort_intent,
                )
                final_intent = classification.intent
        elif not _has_product_tokens(query_for_search):
            hits = ranked_catalog_hits or _catalog_ranked_hits(
                kb,
                sort_intent,
                min_price=price_min,
                max_price=price_max,
            )
            if hits and final_intent in {"PRICE_NEGOTIATION", "OUT_OF_KB", "GENERAL_CHAT"}:
                classification = IntentClassification(
                    intent="PRODUCT_SEARCH",
                    confidence=max(classification.confidence, 0.86),
                    reason=(
                        f"Catalog ranking guard overrode classifier intent {final_intent}; "
                        f"sort_intent={sort_intent}."
                    ),
                    model=classification.model,
                    error=classification.error,
                    search_query=query_for_search,
                    sort_by=sort_intent,
                )
                final_intent = classification.intent

    if small_talk:
        if final_intent != "GENERAL_CHAT":
            classification = IntentClassification(
                intent="GENERAL_CHAT",
                confidence=max(classification.confidence, 0.92),
                reason=f"Small-talk guard overrode classifier intent {final_intent}. {classification.reason}".strip(),
                model=classification.model,
                error=classification.error,
                search_query="",
            )
            final_intent = classification.intent
        hits = []

    budget_guard_applied = False
    price_budget_only = _is_budget_filter_text(text, price_min, price_max)
    if price_budget_only and final_intent in {"PRICE_NEGOTIATION", "OUT_OF_KB", "GENERAL_CHAT"}:
        has_product_context = bool(hits) or any(
            item.role == "customer" and _has_product_tokens(item.content)
            for item in request.conversationHistory[-8:]
        )
        classification = IntentClassification(
            intent="PRODUCT_SEARCH" if has_product_context else "GENERAL_CHAT",
            confidence=max(classification.confidence, 0.82),
            reason=(
                f"Budget constraint guard overrode classifier intent {final_intent}; "
                "the message is a price-only refinement under the intent routing skill."
            ),
            model=classification.model,
            error=classification.error,
            search_query=query_for_search,
            sort_by=classification.sort_by,
        )
        final_intent = classification.intent
        budget_guard_applied = True

    order_slots: dict | None = None
    if request.businessRules.allowCreateOrder and (order_context or final_intent == "ORDER_INTENT"):
        order_slots = _interpret_order_turn_with_llm(request, hits)
        if final_intent not in {"COMPLAINT", "ASK_HUMAN", "PRICE_NEGOTIATION"} and order_slots.get("isOrderTurn"):
            if final_intent != "ORDER_INTENT":
                classification = IntentClassification(
                    intent="ORDER_INTENT",
                    confidence=max(classification.confidence, float(order_slots.get("confidence") or 0.0), 0.82),
                    reason=f"Active order workflow context. {classification.reason}".strip(),
                    model=classification.model,
                    error=classification.error,
                    search_query=classification.search_query,
                    sort_by=classification.sort_by,
                )
            final_intent = "ORDER_INTENT"

    if final_intent == "CUSTOMER_PHONE" and request.businessRules.handoffWhenPhoneDetected:
        return _handoff_data(
            "CUSTOMER_PHONE", request, hits, classification, started, extracted_phone=extracted_phone
        )
    if final_intent == "ASK_HUMAN" and not _HUMAN_REQUEST_RE.search(normalize_text(text)):
        classification = IntentClassification(
            intent="GENERAL_CHAT",
            confidence=max(classification.confidence, 0.85),
            reason=f"ASK_HUMAN guard: no human-request keyword found; downgraded. {classification.reason}".strip(),
            model=classification.model,
            error=classification.error,
            search_query="",
        )
        final_intent = classification.intent
        print(f"[INFO] ASK_HUMAN guard downgraded to GENERAL_CHAT (no human-request token in message).")
    if final_intent in {"COMPLAINT", "ASK_HUMAN"}:
        return _handoff_data(final_intent, request, hits, classification, started)
    if final_intent == "ORDER_INTENT":
        if request.businessRules.allowCreateOrder:
            return _order_intent_data(request, hits, classification, started, order_slots=order_slots)
        return _handoff_data("ORDER_INTENT", request, hits, classification, started)
    if final_intent == "PRICE_NEGOTIATION":
        return _handoff_data("PRICE_NEGOTIATION", request, hits, classification, started)
    if final_intent == "OUT_OF_KB" or (final_intent == "PRODUCT_SEARCH" and not hits):
        return _handoff_data("OUT_OF_KB", request, [], classification, started)

    product_question = final_intent == "PRODUCT_SEARCH" or bool(hits)

    # Hiểu yêu cầu XẾP HẠNG (rẻ nhất / giảm sâu nhất / đắt nhất) -> sắp lại hits.
    if sort_intent and hits:
        hits = _sorted_hits(hits, sort_intent)

    # OpenAI timeout/không kết nối được -> bỏ qua agent OpenAI, tránh chờ đợi vô ích.
    openai_classify_down = bool(classification.error) and any(
        s in classification.error for s in ("Timeout", "timed out", "Connect", "Max retries", "ConnectionError")
    )

    # Fast path: when intent is already clear and we have good catalog hits, skip the
    # second and third LLM round-trips (agent decides tool + agent writes reply).
    # The tool scan itself is sub-millisecond; these two LLM calls are the 45s bottleneck.
    fast_reply_enabled = os.getenv("AI_FAST_REPLY", "true").lower() in {"1", "true", "yes"}
    fast_reply: str | None = None
    fast_reply_hits: list[SearchHit] | None = None
    reply_source = "local-template"
    if fast_reply_enabled and not openai_classify_down:
        if final_intent == "GENERAL_CHAT":
            fast_reply = _small_talk_reply(text) if small_talk else _general_reply()
            fast_reply_hits = []
            product_question = False
            reply_source = "small-talk-template" if small_talk else "general-template"
        elif final_intent == "PRODUCT_SEARCH" and hits:
            fast_reply = _reply_for_hits(hits, sort_intent)
            fast_reply_hits = hits[:3]
            reply_source = "local-product-template"

    llm_reply: str | None = None
    agent_error: str | None = None
    if fast_reply is None and not openai_classify_down and not sort_intent:
        llm_reply, agent_error = _invoke_agent_reply(request)
        if llm_reply:
            reply_source = "openai-agent"
        elif agent_error:
            print(f"[WARN] OpenAI agent failed: {agent_error}")

    # Gemini text fallback is now OPT-IN (AI_GEMINI_TEXT_FALLBACK). Without it, OpenAI failures
    # surface as handoffs/local templates instead of silently switching to Gemini.
    if not llm_reply and not fast_reply and product_question and GEMINI_TEXT_FALLBACK_ENABLED and not sort_intent:
        llm_reply = _gemini_reply(request, hits, sort_intent)
        if llm_reply:
            reply_source = "gemini-fallback"
            print("[WARN] Falling back to Gemini for text reply (AI_GEMINI_TEXT_FALLBACK is enabled).")
    elif not llm_reply and not fast_reply and product_question and agent_error:
        print("[INFO] Gemini text fallback is disabled; using local template/handoff after OpenAI failure.")

    if llm_reply or fast_reply:
        reply = llm_reply if llm_reply is not None else fast_reply
        if llm_reply:
            # Cards BÁM theo nội dung LLM: hỏi lại / nói chung (không nêu mẫu) -> KHÔNG show card.
            mentioned = _products_mentioned_in_reply(llm_reply, kb.products)
            if mentioned:
                hits = [SearchHit(product=product, score=8.0) for product in mentioned[:3]]
            elif budget_guard_applied or (price_budget_only and product_question):
                hits = hits[:3]
            else:
                hits = []
        else:
            # Fast path: keep the hits we already formatted.
            hits = fast_reply_hits or []
    elif product_question:
        # Không có LLM: cần đủ slot (loại + giá) mới liệt kê; thiếu thì hỏi lại (không show card).
        if sort_intent and hits:
            reply = _reply_for_hits(hits, sort_intent)
        else:
            missing, examples = _missing_slots(request, text)
            if missing:
                reply = _clarify_template(missing, examples)
                reply_source = "slot-clarify"
                hits = []
            else:
                reply = _reply_for_hits(hits, sort_intent)
    else:
        reply = _small_talk_reply(text) if small_talk else _general_reply()
        hits = []

    confidence = max(kb.confidence_for_hits(hits), classification.confidence) if hits else classification.confidence

    debug = _intent_debug(classification)
    debug.update(
        {
            "intent": "PRODUCT_SEARCH" if product_question else "GENERAL_CHAT",
            "retrievalQuery": text,
            "model": reply_source,
            "sortIntent": sort_intent,
            "latencyMs": int((perf_counter() - started) * 1000),
        }
    )
    data = {
        "reply": reply,
        "confidence": confidence,
        "handoff": False,
        "handoffReason": None,
        "tags": [],
        "retrievedProducts": [hit.product.to_retrieved_product() for hit in hits[:3]],
        "debug": debug,
    }
    if agent_error:
        data["debug"]["agentFallbackReason"] = agent_error

    print(f"[INFO] Reply source: {reply_source} (intent: {final_intent}, latency: {debug['latencyMs']}ms)")
    return _with_low_confidence_handoff(data, request)


def _parse_json_form_value(value: str, fallback: dict | list) -> dict | list:
    if not value:
        return fallback
    try:
        parsed = json.loads(value)
    except Exception:
        return fallback
    return parsed if isinstance(parsed, type(fallback)) else fallback


def _chat_request_from_form(
    conversation_id: str,
    customer_json: str,
    channel: str,
    text: str,
    conversation_history_json: str,
    business_rules_json: str,
) -> ChatRequest:
    customer = _parse_json_form_value(customer_json, {})
    history = _parse_json_form_value(conversation_history_json, [])
    business_rules = _parse_json_form_value(business_rules_json, {})
    return ChatRequest(
        conversationId=conversation_id,
        customer=CustomerPayload(**customer),
        channel=channel or "website",
        message=MessagePayload(id="image-message", text=text or "", type="image"),
        conversationHistory=[HistoryItem(**item) for item in history if isinstance(item, dict)],
        businessRules=BusinessRules(**business_rules),
    )


async def _save_upload_to_temp(upload: UploadFile) -> Path:
    content_type = (upload.content_type or "").lower()
    if content_type not in ALLOWED_IMAGE_CONTENT_TYPES:
        raise HTTPException(
            status_code=400,
            detail={"code": "UNSUPPORTED_IMAGE_TYPE", "message": "Only JPG, PNG, WEBP, and GIF images are supported."},
        )
    data = await upload.read()
    if not data:
        raise HTTPException(status_code=400, detail={"code": "EMPTY_IMAGE", "message": "Uploaded image is empty."})
    if len(data) > MAX_IMAGE_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail={"code": "IMAGE_TOO_LARGE", "message": "Uploaded image is too large."})

    suffix = Path(upload.filename or "").suffix.lower()
    if suffix not in {".jpg", ".jpeg", ".png", ".webp", ".gif"}:
        suffix = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/gif": ".gif"}.get(content_type, ".jpg")
    with tempfile.NamedTemporaryFile(prefix="chat_upload_", suffix=suffix, delete=False) as temp_file:
        temp_file.write(data)
        return Path(temp_file.name)


def _image_confidence(tool_text: str) -> tuple[float, str | None]:
    match = IMAGE_CONFIDENCE_RE.search(tool_text)
    label = match.group(1).lower() if match else None
    if label == "high":
        return 0.9, label
    if label == "medium":
        return 0.76, label
    if label == "low":
        return 0.62, label
    return 0.66, label


def _image_score(tool_text: str) -> float | None:
    match = IMAGE_SCORE_RE.search(tool_text)
    if not match:
        return None
    return max(0.0, min(1.0, float(match.group(1)) / 100.0))


def _has_real_gemini_key() -> bool:
    key = (os.getenv("GEMINI_API_KEY") or "").strip()
    if not key:
        return False
    lowered = key.lower()
    return not (
        lowered.startswith("your-")
        or "your-" in lowered
        or "replace-with" in lowered
    )


def _image_tool_error(tool_text: str) -> str | None:
    if tool_text.startswith("Lỗi"):
        return tool_text
    return None


def _image_state(tool_text: str) -> str | None:
    match = IMAGE_STATE_RE.search(tool_text)
    return match.group(1).strip().lower() if match else None


def _image_product_code(tool_text: str) -> str | None:
    match = IMAGE_CODE_RE.search(tool_text)
    if match:
        return match.group(1).upper()
    return None


def _image_suggested_code(tool_text: str) -> str | None:
    match = IMAGE_SUGGESTED_CODE_RE.search(tool_text)
    return match.group(1).upper() if match else None


def _hits_for_image_result(request: ChatRequest, kb: ProductKB, product_code: str | None) -> list[SearchHit]:
    if product_code:
        hits = kb.search(product_code, limit=3)
        if hits:
            return hits
    query = request.message.text.strip()
    return kb.search(query, limit=3) if query else []


def _image_reply(
    tool_text: str,
    hits: list[SearchHit],
    product_code: str | None,
    match_state: str | None,
    score: float | None,
) -> tuple[str, bool, str | None, list[str]]:
    if tool_text.startswith("Lỗi"):
        return (
            "Dạ hiện em chưa nhận diện được ảnh sản phẩm. Em sẽ chuyển tư vấn viên kiểm tra thêm giúp mình ạ.",
            True,
            "OUT_OF_KB",
            ["Ngoài dữ liệu"],
        )

    if match_state == "possible_match" and hits:
        product = hits[0].product
        price = format_vnd(product.finalPrice or product.price)
        availability = "còn hàng" if product.status == IN_STOCK_STATUS else f"đang có trạng thái {product.status or 'chưa rõ'}"
        reason_line = ""
        reason_match = re.search(r"Lý do:\s*(.+)", tool_text)
        if reason_match:
            reason_line = f" Lý do: {reason_match.group(1).strip()}"
        return (
            f"Dạ ảnh này có vẻ gần nhất với {product.name}. Giá hiện tại {price}, sản phẩm {availability}.{reason_line} "
            "Em chưa đủ chắc chắn để xác nhận tuyệt đối, nên em chuyển tư vấn viên kiểm tra thêm giúp mình ạ.",
            True,
            "LOW_CONFIDENCE",
            ["Cần kiểm tra"],
        )

    if not product_code:
        if score is not None and score >= 0.25:
            return (
                "Dạ em thấy ảnh này có vẻ là ảnh sản phẩm, nhưng em chưa xác định chắc được mẫu cụ thể. "
                "Mình có thể chụp cận hơn một góc sản phẩm, phần logo hoặc tem thông số để em kiểm tra lại giúp mình ạ.",
                True,
                "LOW_CONFIDENCE",
                ["Cần kiểm tra"],
            )
        return (
            "Dạ em chưa thấy đủ dấu hiệu để xác định sản phẩm cụ thể trong ảnh này. "
            "Nếu được, mình gửi thêm ảnh cận hơn hoặc có một sản phẩm rõ một góc chụp để em kiểm tra tiếp giúp mình ạ.",
            True,
            "OUT_OF_KB",
            ["Ngoài dữ liệu"],
        )

    if hits:
        return f"Từ ảnh, em nhận diện gần nhất là:\n{_reply_for_hits(hits)}", False, None, []

    return (
        f"Dạ em nhận diện được mã {product_code}, nhưng mã này chưa khớp ProductKB hiện tại. Em sẽ chuyển tư vấn viên kiểm tra thêm giúp mình ạ.",
        True,
        "OUT_OF_KB",
        ["Ngoài dữ liệu"],
    )


def _image_chat_data(request: ChatRequest, kb: ProductKB, image_path: Path) -> dict:
    started = perf_counter()
    requested_method = os.getenv("IMAGE_SEARCH_METHOD", "auto")
    tool_text = agent_tools.identify_product_from_image.invoke(
        {"image_path": str(image_path), "method": requested_method}
    ).strip()
    match_state = _image_state(tool_text)
    product_code = _image_product_code(tool_text)
    suggested_code = _image_suggested_code(tool_text)
    if match_state == "possible_match" and not product_code:
        product_code = suggested_code
    confidence, confidence_label = _image_confidence(tool_text)
    score = _image_score(tool_text)
    tool_error = _image_tool_error(tool_text)
    hits = _hits_for_image_result(request, kb, product_code)
    reply, handoff, handoff_reason, tags = _image_reply(tool_text, hits, product_code, match_state, score)

    data = {
        "reply": reply,
        "confidence": confidence,
        "handoff": handoff,
        "handoffReason": handoff_reason,
        "tags": tags,
        "retrievedProducts": [hit.product.to_retrieved_product() for hit in hits[:3]],
        "debug": {
            "intent": "IMAGE_PRODUCT_SEARCH",
            "model": LOCAL_MODEL_NAME,
            "latencyMs": int((perf_counter() - started) * 1000),
            "imageSearch": {
                "method": "tool",
                "requestedMethod": requested_method,
                "visionEnabled": _has_real_gemini_key(),
                "productId": product_code,
                "matchState": match_state,
                "score": score,
                "confidence": confidence_label,
                "visionError": tool_error,
                "tool": "identify_product_from_image",
            },
        },
    }
    return _with_low_confidence_handoff(data, request)


def _create_product_kb() -> ProductKB:
    # Single source of truth: read products from the SAME Postgres as Express.
    database_url = os.getenv("DATABASE_URL")
    if database_url:
        try:
            from db_kb import DatabaseProductKB

            kb = DatabaseProductKB(
                database_url=database_url,
                express_base_url=os.getenv("EXPRESS_PUBLIC_BASE_URL", "http://localhost:4000"),
                public_base_url=os.getenv("AI_PUBLIC_BASE_URL", "http://127.0.0.1:8000"),
            )
            print(f"[OK] ProductKB using shared Postgres: {len(kb.products)} products.")
            return kb
        except Exception as exc:
            print(f"[WARN] Could not connect to Postgres ({type(exc).__name__}: {exc}); falling back to JSON KB.")

    return ProductKB(
        store_path=_backend_path_from_env("PRODUCT_KB_JSON", BASE_DIR / "data" / "products_kb.json"),
        seed_chunks_path=_backend_path_from_env("PRODUCT_CHUNKS_JSON", BASE_DIR / "data" / "chunks.json"),
        public_base_url=os.getenv("AI_PUBLIC_BASE_URL", "http://127.0.0.1:8000"),
    )


def create_app(kb: ProductKB | None = None) -> FastAPI:
    app = FastAPI(title="SalesBot AI Server", version=SERVICE_VERSION)
    cors_origins = [
        origin.strip()
        for origin in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
        if origin.strip()
    ]
    app.add_middleware(
        CORSMiddleware,
        allow_origins=cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    images_dir = _backend_path_from_env("PRODUCT_IMAGES_DIR", BASE_DIR / "data" / "images")
    if images_dir.exists():
        app.mount("/static/products", StaticFiles(directory=images_dir), name="product-images")

    app.state.kb = kb or _create_product_kb()
    agent_tools._product_kb = app.state.kb
    _log_ai_config()

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
        message = str(exc.errors()[0].get("msg", "Invalid request.")) if exc.errors() else "Invalid request."
        return _error_response(422, "VALIDATION_ERROR", message)

    @app.exception_handler(HTTPException)
    async def http_exception_handler(_: Request, exc: HTTPException) -> JSONResponse:
        detail = exc.detail if isinstance(exc.detail, dict) else {}
        return _error_response(exc.status_code, detail.get("code", "HTTP_ERROR"), detail.get("message", str(exc.detail)))

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(_: Request, exc: Exception) -> JSONResponse:
        return _error_response(500, "INTERNAL_ERROR", f"{type(exc).__name__}: {exc}")

    @app.get("/health")
    async def health() -> dict:
        return {
            "status": "ok",
            "service": SERVICE_NAME,
            "version": SERVICE_VERSION,
            "openaiEnabled": _has_real_openai_key(),
            "geminiEnabled": _has_real_gemini_key(),
            "geminiTextFallbackEnabled": GEMINI_TEXT_FALLBACK_ENABLED,
            "agentDisabled": os.getenv("AI_DISABLE_AGENT", "").lower() in {"1", "true", "yes"},
        }

    @app.post("/v1/kb/products/sync")
    async def sync_products(request: SyncRequest, _: None = Depends(require_auth)) -> dict:
        if request.syncMode != "full":
            raise HTTPException(status_code=400, detail={"code": "UNSUPPORTED_SYNC_MODE", "message": "Only syncMode='full' is supported."})
        result = app.state.kb.sync_full([product.model_dump() for product in request.products], source=request.source)
        return _success(result)

    @app.post("/v1/chat")
    async def chat(request: ChatRequest, _: None = Depends(require_auth)) -> dict:
        data = _chat_data(request, app.state.kb)
        data["replies"] = _split_bubbles(data.get("reply", ""))
        return _success(data)

    @app.post("/v1/chat/image")
    async def chat_image(
        conversationId: str = Form(default=""),
        customer: str = Form(default="{}"),
        channel: str = Form(default="website"),
        text: str = Form(default=""),
        conversationHistory: str = Form(default="[]"),
        businessRules: str = Form(default="{}"),
        image: UploadFile = File(...),
        _: None = Depends(require_auth),
    ) -> dict:
        temp_path: Path | None = None
        try:
            temp_path = await _save_upload_to_temp(image)
            request = _chat_request_from_form(conversationId, customer, channel, text, conversationHistory, businessRules)
            data = _image_chat_data(request, app.state.kb, temp_path)
            data["replies"] = _split_bubbles(data.get("reply", ""))
            return _success(data)
        finally:
            if temp_path and temp_path.exists():
                try:
                    temp_path.unlink()
                except OSError:
                    pass

    return app


app = create_app()
