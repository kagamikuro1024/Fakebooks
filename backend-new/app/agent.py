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
        self.llm = llm.LLMClient(provider=provider)

    def process_chat(self, request: ChatRequest) -> ChatResponseData:
        started = perf_counter()
        selected_skills = self._skill_ids(request)
        selected_at = perf_counter()
        needs_inventory = bool(set(selected_skills) & {
            "sales_consultation", "small_talk", "price_negotiation", "image_handling",
        })
        inventory, inventory_error = self._inventory(request, needs_inventory)
        inventory_at = perf_counter()
        facts_path = _facts_path(request)
        saved_user_facts = _read_facts(facts_path) or {}
        prompt = "\n\n".join((
            self.system_prompt,
            "<skills>\n" + self.skills.render(selected_skills) + "\n</skills>",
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
            "inventory_count": len(inventory),
            "inventory_error": inventory_error,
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
        if request.message.type == "image":
            return ["image_handling"]
        if rules.activeOrderWorkflow:
            return ["order_policy"]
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
            return [Agent._pos_product(row) for row in rows if isinstance(row, dict)], None
        except Exception as exc:
            return [], f"{type(exc).__name__}: {exc}"

    @staticmethod
    def _pos_product(row: dict[str, Any]) -> dict[str, Any]:
        product = row.get("product") or {}
        quantity = int(row.get("remain_quantity") or 0)
        price = int(float(row.get("retail_price") or 0))
        return {
            "productCode": str(row.get("display_id") or row.get("id") or ""),
            "name": str(product.get("name") or row.get("name") or ""),
            "price": price,
            "finalPrice": price,
            "imageUrl": product.get("image") or (row.get("images") or [None])[0],
            "status": "Còn hàng" if quantity > 0 else "Hết hàng",
            "quantity": quantity,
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
