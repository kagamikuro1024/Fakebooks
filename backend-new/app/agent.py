import hashlib
import json
import os
import re
import tempfile
import unicodedata
from pathlib import Path
from threading import Lock
from time import perf_counter
from typing import Any

import requests

from . import llm
from .contracts import ChatRequest, ChatResponseData
from .skills import SkillRegistry
from .tools import SHIPPING_STATUS_TOOL, get_shipping_status


_FACTS_LOCK = Lock()
_FACT_FIELDS = ("name", "phone", "address")

def _normalized(value: str) -> str:
    return " ".join("".join(
        char for char in unicodedata.normalize("NFD", value.lower())
        if unicodedata.category(char) != "Mn"
    ).replace("đ", "d").split())


def _clean_fact(value: Any) -> str:
    return " ".join(str(value or "").split())[:500]


def _is_product_question(text: str) -> bool:
    normalized = _normalized(text)
    return bool(
        _is_catalog_question(normalized)
        or re.search(r"\b(nghien|bao hanh|kich thuoc|chat luong|hang tot|tot khong|mun|ram|nut ne)\b", normalized)
        or re.search(r"\bthot\b.{0,30}\b(go|ben|nang|day)\b", normalized)
    )


def _is_catalog_question(text: str) -> bool:
    normalized = _normalized(text)
    return bool(
        re.search(r"\b(shop|ben (minh|ban)|ban|co)\b.{0,20}\b(ban gi|co gi|san pham gi|mat hang gi)\b", normalized)
        or re.search(r"\b(muon|can) mua (moi|san pham moi)\b", normalized)
    )


def _declines_out_of_catalog(reply: str, message: str) -> bool:
    """The model said we don't stock it and the customer never named our product."""
    return bool(
        re.search(r"\b(khong ban|khong co|chua co|chua hien thi|khong tim thay)\b", _normalized(reply))
        and "thot" not in _normalized(message)
    )


def _is_greeting(text: str) -> bool:
    return bool(re.fullmatch(r"(xin )?chao( shop| em| anh| chi)?|hello|hi|hey|shop oi|em oi|alo shop|co ai khong", _normalized(text)))


def _claims_staff_is_working(text: str) -> bool:
    normalized = _normalized(text)
    return bool(
        re.search(r"\b(dang|van dang)\b.{0,80}\bnhan vien\b.{0,80}\b(kiem tra|xu ly)\b", normalized)
        or re.search(r"\bnhan vien\b.{0,80}\b(dang|van dang)\b.{0,80}\b(kiem tra|xu ly)\b", normalized)
    )


def _low_confidence_reply(message: str) -> str:
    """Ask one answer-guided question instead of guessing or creating an order."""
    excerpt = " ".join(message.split())[:80].rstrip(" ,.;:!?…")
    if excerpt:
        return (
            f"Dạ em chưa chắc ý anh/chị về “{excerpt}”. "
            "Anh/chị đang cần xem giá, kích thước hay chọn loại thớt ạ?"
        )
    return "Dạ em chưa chắc nhu cầu của anh/chị. Anh/chị đang cần xem giá, kích thước hay chọn loại thớt ạ?"


def _facts_path(request: ChatRequest) -> Path | None:
    user_id = request.customer.id.strip() or request.conversationId.strip()
    if not user_id:
        return None
    root = Path(os.getenv("AI_USER_FACTS_DIR", Path.home() / ".fakebook-agent" / "facts"))
    root.mkdir(mode=0o700, parents=True, exist_ok=True)
    os.chmod(root, 0o700)
    key = hashlib.sha256(f"{request.channel}:{user_id}".encode()).hexdigest()
    return root / f"{key}.txt"


def _read_facts(path: Path | None) -> dict[str, str] | None:
    if path is None or not path.exists():
        return {}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        if not isinstance(data, dict):
            return None
        return {key: _clean_fact(data.get(key)) for key in _FACT_FIELDS if _clean_fact(data.get(key))}
    except (OSError, ValueError):
        return None


def _save_facts(path: Path | None, updates: dict[str, Any]) -> None:
    cleaned = {key: _clean_fact(value) for key, value in updates.items() if key in _FACT_FIELDS and _clean_fact(value)}
    if path is None or not cleaned:
        return
    with _FACTS_LOCK:
        current = _read_facts(path)
        if current is None:
            return
        merged = {**current, **cleaned}
        if merged == current:
            return
        fd, temporary = tempfile.mkstemp(prefix=f".{path.name}.", dir=path.parent)
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as handle:
                json.dump(merged, handle, ensure_ascii=False, indent=2)
                handle.write("\n")
                handle.flush()
                os.fsync(handle.fileno())
            os.chmod(temporary, 0o600)
            os.replace(temporary, path)
        finally:
            if os.path.exists(temporary):
                os.unlink(temporary)


class Agent:
    """One LLM agent. The system prompt and loaded skills own all reply policy."""

    def __init__(
        self,
        skills_dir: str | Path,
        system_prompt_path: str | Path,
        provider: str = "openai",
    ) -> None:
        self.skills = SkillRegistry(skills_dir)
        self.system_prompt = Path(system_prompt_path).read_text(encoding="utf-8").strip()
        catalog = json.loads((Path(skills_dir).parent / "quick_replies.json").read_text(encoding="utf-8"))
        if not isinstance(catalog, dict) or not all(
            isinstance(command, str) and command.startswith("/")
            and isinstance(item, dict)
            and all(isinstance(item.get(field), str) and item[field].strip() for field in ("name", "when", "reply"))
            for command, item in catalog.items()
        ):
            raise ValueError("quick_replies.json must map commands to name, when, and reply strings")
        self.quick_reply_catalog = "\n".join([
            "--- APPROVED REFERENCE FACTS (write a fresh, helpful human reply; never send a command or copy a reply verbatim) ---",
            "These are approved shop facts, not scripts. When one fits, write a fresh human reply that keeps every"
            " number, policy and product claim exactly as stated here. Never copy a block verbatim, never add facts"
            " that are not here.",
            *(f"- {item['name']} | dùng khi: {item['when']}\n  facts: {item['reply']}" for item in catalog.values()),
        ])
        self.llm = llm.LLMClient(provider=provider)

    def process_chat(self, request: ChatRequest) -> ChatResponseData:
        started = perf_counter()
        # conversation_leading owns tone and pacing for every customer-facing turn.
        selected_skills = ["quick_replies", "conversation_leading", *self._skill_ids(request)]
        selected_at = perf_counter()
        needs_inventory = not request.businessRules.activeOrderWorkflow and bool(set(selected_skills) & {
            "sales_consultation", "small_talk", "price_negotiation",
        })
        inventory, inventory_error = self._inventory(request, needs_inventory)
        inventory_at = perf_counter()
        facts_path = _facts_path(request)
        saved_user_facts = _read_facts(facts_path) or {}
        prompt = "\n\n".join((
            self.system_prompt,
            "<skills>\n" + self.quick_reply_catalog + "\n\n" + self.skills.render(selected_skills) + "\n</skills>",
            "<runtime_context>\n" + json.dumps({
                "request": request.model_dump(),
                "inventory": inventory,
                "inventoryError": inventory_error,
                "savedUserFacts": saved_user_facts,
            }, ensure_ascii=False) + "\n</runtime_context>",
        ))
        messages = [
            {
                "role": "assistant" if item.role == "assistant" else "user",
                "content": item.content,
            }
            for item in request.conversationHistory
        ]
        messages.append({"role": "user", "content": request.message.text})

        active_order_id = (request.businessRules.activePosOrderId or "").strip()
        llm_started = perf_counter()
        response = self.llm.generate_chat_response(
            prompt,
            messages,
            ChatResponseData,
            tools=[SHIPPING_STATUS_TOOL] if active_order_id else None,
            tool_executor=lambda name, input: self._run_tool(name, input, active_order_id),
        )
        llm_at = perf_counter()
        low_confidence = response.confidence < 0.5 and not inventory_error
        if low_confidence:
            # A weak interpretation must not leak into checkout, tags, saved facts, or product cards.
            response.reply = _low_confidence_reply(request.message.text)
            response.handoff = False
            response.handoffReason = None
            response.tags = [tag for tag in response.tags if tag != "need help"]
            response.retrievedProducts = []
            response.orderSlots = None
        # An ads click lands as the first message and often already says "mua". Send the approved
        # product info once and ask what they want before any checkout question.
        first_contact = (
            not request.conversationHistory
            and not request.businessRules.activeOrderWorkflow
            and not (request.businessRules.activePosOrderId or "").strip()
            and not re.search(r"\b0\d{8,10}\b", request.message.text)
            and bool({"sales_consultation", "small_talk"} & set(selected_skills))
        )
        show_intro = not low_confidence and (
            first_contact or _is_catalog_question(request.message.text) or _is_greeting(request.message.text)
        ) and not _declines_out_of_catalog(response.reply, request.message.text)

        if not show_intro and request.businessRules.allowCreateOrder and response.handoffReason == "ORDER_INTENT":
            response.handoff = False
            response.handoffReason = None
            response.tags = [tag for tag in response.tags if tag != "need help"]
            if response.orderSlots:
                response.orderSlots.needsHuman = False
        if show_intro:
            response.handoff = False
            response.handoffReason = None
            response.tags = [tag for tag in response.tags if tag != "need help"]
        if _claims_staff_is_working(response.reply):
            response.reply = "Dạ em chưa có trạng thái đơn được xác nhận từ hệ thống. Em chuyển nhân viên hỗ trợ anh/chị ạ."
            response.handoff = True
            response.handoffReason = "OUT_OF_KB"
            response.tags = list(dict.fromkeys([*response.tags, "need help"]))
        if (show_intro or _is_product_question(request.message.text)) and response.orderSlots:
            response.orderSlots.isOrderTurn = False
        reply_lower = response.reply.lower()
        if not response.retrievedProducts and "sản phẩm" in reply_lower and any(
            marker in reply_lower for marker in ("không có", "chưa có", "chưa hiển thị", "không tìm thấy")
        ):
            first_sentence, separator, _ = response.reply.partition(". ")
            if separator:
                response.reply = first_sentence.rstrip() + "."
        fact_updates: dict[str, Any] = {"name": request.customer.name}
        if response.orderSlots:
            fact_updates.update({
                "name": response.orderSlots.name or request.customer.name,
                "phone": response.orderSlots.phone,
                "address": response.orderSlots.address,
            })
        _save_facts(facts_path, fact_updates)
        response.debug = {
            "loaded_skills": selected_skills,
            "quickReply": None,
            "inventory_count": len(inventory),
            "inventory_error": inventory_error,
            "lowConfidenceClarification": low_confidence,
            "orderSlots": response.orderSlots.model_dump() if response.orderSlots else None,
            "timingsMs": {
                "skillSelection": int((selected_at - started) * 1000),
                "inventory": int((inventory_at - selected_at) * 1000),
                "llm": int((llm_at - llm_started) * 1000),
            },
            "promptChars": len(prompt),
            "latencyMs": int((perf_counter() - started) * 1000),
        }
        return response

    @staticmethod
    def _skill_ids(request: ChatRequest) -> list[str]:
        text = _normalized(request.message.text)
        rules = request.businessRules
        if _is_product_question(text):
            return ["sales_consultation"]
        if rules.activeOrderWorkflow:
            return ["sales_consultation", "order_policy"]
        if re.search(r"\b(huy don|don .*?(dang o dau|toi dau|da gui|giao chua)|ma van don|bao gio giao|khi nao giao)\b", text):
            return ["order_policy"]
        if re.search(r"\b(loi|hong|giao sai|thieu hang|hoan tien|doi tra|khong hai long|te qua|giao cham)\b", text):
            return ["complaint_handling"]
        if re.search(r"\b(nhan vien|nguoi that|hotline|goi lai|tu van truc tiep)\b", text):
            return ["handoff_policy"]
        if re.search(r"\b(bot|giam them|fix gia|re hon|thuong luong)\b", text):
            return ["price_negotiation"]
        if re.search(r"\b(mua|dat|chot|xac nhan|giao ve)\b|\b0\d{8,10}\b", text):
            return ["sales_consultation", "order_policy"]
        if re.fullmatch(r"(xin )?chao( shop| em| anh| chi)?|hello|hi|hey|shop oi|em oi|alo shop|co ai khong", text):
            return ["small_talk"]
        return ["sales_consultation"]

    @staticmethod
    def _run_tool(name: str, input: dict[str, Any], active_order_id: str) -> dict[str, Any]:
        if name != "get_shipping_status" or input.get("orderId") != active_order_id:
            return {"ok": False, "error": "ORDER_NOT_IDENTIFIED"}
        return get_shipping_status(input)

    @staticmethod
    def _inventory(request: ChatRequest, required: bool = True) -> tuple[list[dict[str, Any]], str | None]:
        if not required:
            return request.productContext, None
        api_key = os.getenv("PANCAKE_POS_API_KEY", "").strip()
        shop_id = os.getenv("PANCAKE_POS_SHOP_ID", "").strip()
        if not api_key or not shop_id:
            return request.productContext, None

        try:
            response = requests.get(
                f"https://pos.pages.fm/api/v1/shops/{shop_id}/products/variations",
                params={"api_key": api_key, "page_number": 1, "page_size": 100},
                timeout=20,
            )
            response.raise_for_status()
            payload = response.json()
            rows = payload.get("data", []) if isinstance(payload, dict) else []
            if isinstance(rows, dict):
                rows = rows.get("data", [])
            return [
                Agent._pos_product(row)
                for row in rows
                if isinstance(row, dict) and str(row.get("display_id") or "").upper() in {"TNG1", "TNG2", "TGN40"}
            ], None
        except Exception as exc:
            return [], f"{type(exc).__name__}: {exc}"

    @staticmethod
    def _pos_product(row: dict[str, Any]) -> dict[str, Any]:
        product = row.get("product") or {}
        price = int(float(row.get("retail_price") or 0))
        return {
            "productCode": str(row.get("display_id") or row.get("id") or ""),
            "name": str(product.get("name") or row.get("name") or ""),
            "price": price,
            "finalPrice": price,
            "imageUrl": product.get("image") or (row.get("images") or [None])[0],
            "status": "Còn hàng",
            "quantity": 1,
            "description": product.get("note_product") or "",
            "productUrl": None,
            "posVariationId": str(row.get("id") or ""),
            "posProductId": str(row.get("product_id") or ""),
            "posWarehouseId": str((product.get("manipulation_warehouses") or [""])[0]),
            "posVariationInfo": {
                "name": str(product.get("name") or row.get("name") or ""),
                "retail_price": price,
                "weight": row.get("weight") or 0,
                "fields": row.get("fields"),
            },
        }
