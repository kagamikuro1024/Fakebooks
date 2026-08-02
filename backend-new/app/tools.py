import os
from typing import Any
from urllib.parse import quote

import requests


SHIPPING_STATUS_TOOL = {
    "type": "function",
    "function": {
        "name": "get_shipping_status",
        "description": "Fetch the current order and shipping status from Pancake POS.",
        "parameters": {
            "type": "object",
            "properties": {
                "orderId": {"type": "string", "description": "Exact Pancake POS order ID from activePosOrderId."},
            },
            "required": ["orderId"],
            "additionalProperties": False,
        },
    },
}


def get_shipping_status(input: dict[str, Any]) -> dict[str, Any]:
    order_id = str(input.get("orderId") or "").strip()
    api_key = os.getenv("PANCAKE_POS_API_KEY", "").strip()
    shop_id = os.getenv("PANCAKE_POS_SHOP_ID", "").strip()
    if not order_id:
        return {"ok": False, "error": "ORDER_ID_REQUIRED"}
    if not api_key or not shop_id:
        return {"ok": False, "error": "POS_NOT_CONFIGURED"}

    try:
        response = requests.get(
            f"https://pos.pages.fm/api/v1/shops/{quote(shop_id, safe='')}/orders/{quote(order_id, safe='')}",
            params={"api_key": api_key},
            timeout=20,
        )
        response.raise_for_status()
        payload = response.json()
        if not isinstance(payload, dict) or payload.get("success") is False:
            return {"ok": False, "error": "POS_LOOKUP_FAILED", "orderId": order_id}
        raw_order = payload.get("data", payload) if isinstance(payload, dict) else {}
        order = raw_order if isinstance(raw_order, dict) else {}
        raw_partner = order.get("partner")
        partner = raw_partner if isinstance(raw_partner, dict) else {}
        return {
            "ok": True,
            "orderId": order_id,
            "status": order.get("status"),
            "statusName": order.get("status_name"),
            "partnerName": partner.get("partner_name"),
            "partnerStatus": partner.get("partner_status"),
            "trackingCode": partner.get("extend_code") or partner.get("order_number_vtp"),
        }
    except (requests.RequestException, ValueError, TypeError):
        return {"ok": False, "error": "POS_LOOKUP_FAILED", "orderId": order_id}
