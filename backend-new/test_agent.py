import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from app import llm
from app.agent import Agent
from app.contracts import ChatRequest, RetrievedProductDTO
from app.tools import get_shipping_status


class Response:
    def raise_for_status(self):
        pass

    def json(self):
        return {"data": [{
            "id": "variation-1",
            "display_id": "POS-1",
            "retail_price": 750500,
            "remain_quantity": 4,
            "product": {"name": "Quạt đứng Toshiba"},
        }]}


class NoFanResponse(Response):
    def json(self):
        return {"data": [{
            "id": "variation-2",
            "display_id": "POS-2",
            "retail_price": 1200000,
            "remain_quantity": 2,
            "product": {"name": "Nồi cơm điện Toshiba"},
        }]}


class ShippingResponse(Response):
    def json(self):
        return {"data": {
            "status": 2,
            "status_name": "Đã gửi hàng",
            "partner": {
                "partner_name": "GHN",
                "partner_status": "Đang giao hàng",
                "extend_code": "GHN123",
            },
        }}


class AgentTest(unittest.TestCase):
    def setUp(self):
        root = Path(__file__).parent
        self.agent = Agent(root / "skills", root / "system_prompt.md", provider="fake")
        os.environ.update(PANCAKE_POS_API_KEY="test-key", PANCAKE_POS_SHOP_ID="test-shop")
        llm.active_fake_scenario = {"mock_llm_response": {
            "reply": "Dạ em chưa rõ ý mình ạ.",
            "confidence": 0.4,
            "handoff": False,
            "handoffReason": None,
            "tags": [],
            "retrievedProducts": [],
            "orderSlots": {
                "isOrderTurn": True,
                "address": "38 Núi Thành, phường Tân Bình, quận Tân Bình, TP.HCM",
                "province": "Hồ Chí Minh",
                "district": "Tân Bình",
                "commune": "Tân Bình",
            },
        }}

    def test_openai_compatible_endpoint_comes_from_env(self):
        with patch.dict(os.environ, {
            "OPENAI_BASE_URL": "https://llm.example/v1",
            "OPENAI_MODEL": "gemma-4-31b",
        }):
            client = llm.LLMClient()

        self.assertEqual(client.base_url, "https://llm.example/v1")
        self.assertEqual(client.model, "gemma-4-31b")

    def test_pos_product_ids_survive_response_validation(self):
        product = RetrievedProductDTO.model_validate(Agent._pos_product({
            "id": "variation-1",
            "product_id": "product-1",
            "display_id": "POS-1",
            "retail_price": 750500,
            "remain_quantity": 4,
            "images": ["https://cdn.example.com/variation.png"],
            "product": {"name": "Quạt đứng Toshiba", "manipulation_warehouses": ["warehouse-1"]},
        })).model_dump()

        self.assertEqual(product["posVariationId"], "variation-1")
        self.assertEqual(product["posProductId"], "product-1")
        self.assertEqual(product["posWarehouseId"], "warehouse-1")
        self.assertEqual(product["imageUrl"], "https://cdn.example.com/variation.png")

    @patch("app.tools.requests.get", return_value=ShippingResponse())
    def test_shipping_status_tool_returns_grounded_pos_fields(self, get):
        result = get_shipping_status({"orderId": "order-1"})

        self.assertEqual(result, {
            "ok": True,
            "orderId": "order-1",
            "status": 2,
            "statusName": "Đã gửi hàng",
            "partnerName": "GHN",
            "partnerStatus": "Đang giao hàng",
            "trackingCode": "GHN123",
        })
        self.assertIn("/orders/order-1", get.call_args.args[0])

    @patch("app.agent.get_shipping_status", return_value={"ok": True, "orderId": "order-1"})
    def test_agent_limits_shipping_tool_to_the_active_order(self, lookup):
        self.assertTrue(Agent._run_tool("get_shipping_status", {"orderId": "order-1"}, "order-1")["ok"])
        self.assertEqual(
            Agent._run_tool("get_shipping_status", {"orderId": "other-order"}, "order-1"),
            {"ok": False, "error": "ORDER_NOT_IDENTIFIED"},
        )
        lookup.assert_called_once_with({"orderId": "order-1"})

    def test_gemma_thought_is_removed_before_json_validation(self):
        self.assertEqual(
            llm._response_json('<thought>private reasoning</thought>{"ok":true} trailing text'),
            '{"ok":true}',
        )

    @patch("app.agent.requests.get", return_value=Response())
    def test_one_agent_loads_only_the_needed_sales_skill_and_inventory(self, get):
        response = self.agent.process_chat(ChatRequest.model_validate({
            "message": {"text": "quạt Toshiba còn không"},
        }))

        prompt = llm.last_execution_trace["prompt"]
        self.assertIn("Bạn là agent duy nhất", prompt)
        self.assertIn("OBSERVE → REASON → ACT → OBSERVE", prompt)
        self.assertIn("khách chỉ chào hoặc hỏi chung", prompt)
        self.assertIn("không liệt kê sản phẩm khác", prompt)
        self.assertNotIn("Always Handoff", prompt)
        self.assertIn("Quạt đứng Toshiba", prompt)
        self.assertEqual(response.debug["loaded_skills"], ["sales_consultation"])
        self.assertEqual(response.debug["orderSlots"]["commune"], "Tân Bình")
        self.assertEqual(get.call_args.kwargs["params"]["page_size"], 100)

    @patch("app.agent.requests.get")
    def test_active_checkout_loads_only_order_skill_without_inventory(self, get):
        response = self.agent.process_chat(ChatRequest.model_validate({
            "message": {"text": "phường Tân Bình, TP.HCM"},
            "businessRules": {"activeOrderWorkflow": True},
        }))

        self.assertEqual(response.debug["loaded_skills"], ["order_policy"])
        get.assert_not_called()

    @patch("app.agent.requests.get", return_value=Response())
    def test_code_does_not_override_agent_response(self, _get):
        response = self.agent.process_chat(ChatRequest.model_validate({
            "message": {"text": "không rõ"},
            "businessRules": {"minConfidence": 0.65, "handoffWhenLowConfidence": True},
        }))

        self.assertFalse(response.handoff)
        self.assertEqual(response.confidence, 0.4)

    @patch("app.agent.requests.get", return_value=NoFanResponse())
    def test_prompt_forbids_claiming_broad_category_exists_when_inventory_has_no_match(self, _get):
        self.agent.process_chat(ChatRequest.model_validate({
            "message": {"text": "Tôi cần mua quạt"},
        }))

        prompt = llm.last_execution_trace["prompt"]
        self.assertIn("Nếu inventory không có sản phẩm thuộc loại khách hỏi", prompt)
        self.assertIn("không hỏi loại con hoặc ngân sách", prompt)
        self.assertNotIn("Quạt đứng Toshiba", prompt)

    @patch("app.agent.requests.get", return_value=NoFanResponse())
    def test_no_product_reply_stops_after_saying_none(self, _get):
        scenario = llm.active_fake_scenario
        assert scenario is not None
        scenario["mock_llm_response"]["reply"] = (
            "Dạ quạt bên em hiện chưa hiển thị sản phẩm cụ thể trên hệ thống ạ. "
            "Anh/chị cần quạt đứng hay treo tường để em kiểm tra nhé?"
        )

        response = self.agent.process_chat(ChatRequest.model_validate({
            "message": {"text": "Tôi cần mua quạt"},
        }))

        self.assertEqual(
            response.reply,
            "Dạ quạt bên em hiện chưa hiển thị sản phẩm cụ thể trên hệ thống ạ.",
        )

    @patch("app.agent.requests.get", return_value=Response())
    def test_user_facts_are_saved_and_loaded(self, _get):
        with tempfile.TemporaryDirectory() as facts_dir, patch.dict(os.environ, {"AI_USER_FACTS_DIR": facts_dir}):
            scenario = llm.active_fake_scenario
            assert scenario is not None
            scenario["mock_llm_response"]["orderSlots"].update({
                "name": "Nguyễn Phan Tuấn Anh",
                "phone": "0977190026",
            })
            self.agent.process_chat(ChatRequest.model_validate({
                "conversationId": "conversation-1",
                "customer": {"id": "customer-1"},
                "message": {"text": "Nguyễn Phan Tuấn Anh 0977190026"},
            }))

            files = list(Path(facts_dir).glob("*.txt"))
            self.assertEqual(len(files), 1)
            self.assertEqual(json.loads(files[0].read_text(encoding="utf-8")), {
                "name": "Nguyễn Phan Tuấn Anh",
                "phone": "0977190026",
                "address": "38 Núi Thành, phường Tân Bình, quận Tân Bình, TP.HCM",
            })

            self.agent.process_chat(ChatRequest.model_validate({
                "conversationId": "conversation-2",
                "customer": {"id": "customer-1"},
                "message": {"text": "địa chỉ của tôi là gì"},
            }))
            self.assertIn('"savedUserFacts": {"name": "Nguyễn Phan Tuấn Anh"', llm.last_execution_trace["prompt"])


if __name__ == "__main__":
    unittest.main()
