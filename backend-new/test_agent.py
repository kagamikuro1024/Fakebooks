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
        return {"data": [
            {
                "id": "variation-1",
                "display_id": "TNG1",
                "retail_price": 100000,
                "remain_quantity": -4,
                "product": {"name": "1 Thớt Gỗ Tây Bắc 30x3"},
            },
            {
                "id": "variation-2",
                "display_id": "TNG2",
                "retail_price": 190000,
                "remain_quantity": 0,
                "product": {"name": "2 Thớt Gỗ Tây Bắc 30x3"},
            },
            {
                "id": "variation-40",
                "display_id": "TGN40",
                "retail_price": 350000,
                "remain_quantity": 1,
                "product": {"name": "Thớt Chặt Gỗ Tây Bắc 40x5"},
            },
            {
                "id": "variation-3",
                "display_id": "GDU0080",
                "retail_price": 750500,
                "remain_quantity": 4,
                "product": {"name": "Chảo điện đa năng"},
            },
        ]}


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


class FailedShippingResponse(Response):
    def json(self):
        return {"success": False, "message": "Bạn không có quyền xem đơn hàng này"}


class AgentTest(unittest.TestCase):
    def setUp(self):
        root = Path(__file__).parent
        self.agent = Agent(root / "skills", root / "system_prompt.md", provider="fake")
        os.environ.update(PANCAKE_POS_API_KEY="test-key", PANCAKE_POS_SHOP_ID="test-shop")
        llm.active_fake_scenario = {"mock_llm_response": {
            "reply": "Dạ em chưa rõ ý mình ạ.",
            "confidence": 0.8,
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
            "OPENAI_TEMPERATURE": "0.7",
        }):
            client = llm.LLMClient()

        self.assertEqual(client.base_url, "https://llm.example/v1")
        self.assertEqual(client.model, "gemma-4-31b")
        self.assertEqual(client.temperature, 0.7)

    def test_pos_product_ids_survive_response_validation(self):
        product = RetrievedProductDTO.model_validate(Agent._pos_product({
            "id": "variation-1",
            "product_id": "product-1",
            "display_id": "POS-1",
            "retail_price": 750500,
            "remain_quantity": -4,
            "images": ["https://cdn.example.com/variation.png"],
            "product": {"name": "Quạt đứng Toshiba", "manipulation_warehouses": ["warehouse-1"]},
        })).model_dump()

        self.assertEqual(product["posVariationId"], "variation-1")
        self.assertEqual(product["posProductId"], "product-1")
        self.assertEqual(product["posWarehouseId"], "warehouse-1")
        self.assertEqual(product["imageUrl"], "https://cdn.example.com/variation.png")
        self.assertEqual(product["status"], "Còn hàng")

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

    @patch("app.tools.requests.get", return_value=FailedShippingResponse())
    def test_shipping_status_tool_rejects_pos_failure_payload(self, _get):
        self.assertEqual(
            get_shipping_status({"orderId": "stale-order"}),
            {"ok": False, "error": "POS_LOOKUP_FAILED", "orderId": "stale-order"},
        )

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
    def test_quick_reply_command_is_not_expanded_into_its_script(self, _get):
        assert llm.active_fake_scenario is not None
        llm.active_fake_scenario["mock_llm_response"]["reply"] = "/bankem"

        response = self.agent.process_chat(ChatRequest.model_validate({
            "customer": {"name": "Nguyễn Văn An"},
            "message": {"text": "Shop chốt đơn giúp anh"},
            "conversationHistory": [{"role": "assistant", "content": "Dạ thớt nghiến 30x3 giá 99k ạ."}],
        }))

        self.assertEqual(
            response.reply,
            "/bankem",
        )
        assert response.debug is not None
        self.assertIsNone(response.debug["quickReply"])
        self.assertIn("Xác nhận chốt đơn ngắn", llm.last_execution_trace["prompt"])

    @patch("app.agent.requests.get", return_value=Response())
    def test_shop_catalog_includes_the_40x5_thot(self, get):
        response = self.agent.process_chat(ChatRequest.model_validate({
            "message": {"text": "Bạn bán gì đó"},
        }))

        prompt = llm.last_execution_trace["prompt"]
        self.assertIn("Bạn là agent duy nhất", prompt)
        self.assertIn("OBSERVE → REASON → ACT → OBSERVE", prompt)
        self.assertIn("Quick reply catalog là nguồn duy nhất", prompt)
        self.assertIn("khách chỉ chào hoặc hỏi chung", prompt)
        self.assertIn("chào tự nhiên và giới thiệu ngắn", prompt)
        self.assertIn("không liệt kê sản phẩm khác", prompt)
        # Advisory presets are exposed as facts so the model can word them itself.
        self.assertIn("Báo giá thớt 30x3 | dùng khi:", prompt)
        self.assertIn("Tính năng thớt 30x3 | dùng khi:", prompt)
        self.assertIn("Chính sách bảo hành | dùng khi:", prompt)
        self.assertIn("Giới thiệu thớt 30x3 | dùng khi:", prompt)
        self.assertNotIn("Prioritize In-Stock", prompt)
        self.assertNotIn("Always Handoff", prompt)
        self.assertIn("1 Thớt Gỗ Tây Bắc 30x3", prompt)
        self.assertIn("2 Thớt Gỗ Tây Bắc 30x3", prompt)
        self.assertIn("Thớt Chặt Gỗ Tây Bắc 40x5", prompt)
        self.assertNotIn("Chảo điện đa năng", prompt)
        assert response.debug is not None
        self.assertEqual(response.debug["inventory_count"], 3)
        self.assertEqual(response.debug["loaded_skills"], ["quick_replies", "conversation_leading", "sales_consultation"])
        # The conversation-leading skill must really parse and render, not be silently skipped.
        self.assertIn("--- SKILL: conversation_leading ---", prompt)
        self.assertIn("Không xin số điện thoại hoặc địa chỉ ở tin đầu tiên", prompt)
        self.assertEqual(response.debug["orderSlots"]["commune"], "Tân Bình")
        self.assertEqual(get.call_args.kwargs["params"]["page_size"], 100)

    @patch("app.agent.requests.get")
    def test_active_checkout_loads_product_and_order_policy(self, get):
        response = self.agent.process_chat(ChatRequest.model_validate({
            "message": {"text": "phường Tân Bình, TP.HCM"},
            "businessRules": {"activeOrderWorkflow": True},
        }))

        assert response.debug is not None
        self.assertEqual(response.debug["loaded_skills"], ["quick_replies", "conversation_leading", "sales_consultation", "order_policy"])
        self.assertIn("set `orderSlots.address` to the entire customer message verbatim", llm.last_execution_trace["prompt"])
        get.assert_not_called()

    @patch("app.agent.requests.get", return_value=Response())
    def test_product_question_does_not_advance_an_active_checkout(self, _get):
        for question in ("thớt có bền ko", "Hàng tốt không"):
            with self.subTest(question=question):
                response = self.agent.process_chat(ChatRequest.model_validate({
                    "message": {"text": question},
                    "businessRules": {"activeOrderWorkflow": True},
                }))

                assert response.debug is not None and response.orderSlots is not None
                self.assertEqual(response.debug["loaded_skills"], ["quick_replies", "conversation_leading", "sales_consultation"])
                self.assertFalse(response.orderSlots.isOrderTurn)
                self.assertIn("answer the product question instead of advancing checkout", llm.last_execution_trace["prompt"])

    @patch("app.agent.requests.get", return_value=Response())
    def test_catalog_question_uses_introduction_quick_reply_during_active_checkout(self, _get):
        assert llm.active_fake_scenario is not None
        llm.active_fake_scenario["mock_llm_response"]["reply"] = "Dạ bên em có thớt 30x3 và thớt to 40x5 ạ."
        response = self.agent.process_chat(ChatRequest.model_validate({
            "customer": {"name": "Tuấn Anh"},
            "message": {"text": "Bên mình bán gì nhỉ"},
            "businessRules": {"activeOrderWorkflow": True},
        }))

        assert response.debug is not None and response.orderSlots is not None
        self.assertIsNone(response.debug["quickReply"])
        self.assertEqual(response.reply, "Dạ bên em có thớt 30x3 và thớt to 40x5 ạ.")
        self.assertFalse(response.orderSlots.isOrderTurn)

    @patch("app.agent.requests.get", return_value=Response())
    def test_new_purchase_intent_ignores_stale_order_status_claim(self, _get):
        assert llm.active_fake_scenario is not None
        llm.active_fake_scenario["mock_llm_response"]["reply"] = (
            "Dạ anh/chị đang cần loại thớt nào để em tư vấn ạ?"
        )

        response = self.agent.process_chat(ChatRequest.model_validate({
            "customer": {"name": "Nguyễn Văn An"},
            "message": {"text": "Mình muốn mua mới"},
            "conversationHistory": [
                {"role": "assistant", "content": "Đơn hàng đang được nhân viên kiểm tra."},
            ],
            "businessRules": {
                "activeOrderWorkflow": True,
                "activePosOrderId": "stale-order",
            },
        }))

        assert response.debug is not None
        self.assertIsNone(response.debug["quickReply"])
        self.assertNotIn("nhân viên", response.reply.lower())

    @patch("app.agent.requests.get")
    def test_unverified_staff_processing_claim_is_replaced_with_handoff(self, _get):
        assert llm.active_fake_scenario is not None
        llm.active_fake_scenario["mock_llm_response"]["reply"] = (
            "Dạ đơn hàng đang được nhân viên kiểm tra và xử lý gấp ạ."
        )

        response = self.agent.process_chat(ChatRequest.model_validate({
            "message": {"text": "Đơn của tôi sao rồi"},
            "businessRules": {"activePosOrderId": "stale-order"},
        }))

        self.assertEqual(
            response.reply,
            "Dạ em chưa có trạng thái đơn được xác nhận từ hệ thống. Em chuyển nhân viên hỗ trợ anh/chị ạ.",
        )
        self.assertTrue(response.handoff)
        self.assertEqual(response.handoffReason, "OUT_OF_KB")
        self.assertIn("need help", response.tags)

    @patch("app.agent.requests.get", return_value=Response())
    def test_previous_order_failure_does_not_handoff_a_new_checkout(self, _get):
        assert llm.active_fake_scenario is not None
        llm.active_fake_scenario["mock_llm_response"].update({
            "reply": "Dạ anh/chị gửi giúp em số điện thoại nhận hàng nhé.",
            "handoff": True,
            "handoffReason": "ORDER_INTENT",
            "tags": ["need help"],
            "orderSlots": {
                "isOrderTurn": True,
                "productCode": "TNG1",
                "quantity": 1,
                "phone": None,
                "address": "38 núi thành phường 13 quận tân bình tphcm",
                "confidence": 1,
            },
        })

        response = self.agent.process_chat(ChatRequest.model_validate({
            "message": {"text": "38 núi thành phường 13 quận tân bình tphcm"},
            "conversationHistory": [{
                "role": "assistant",
                "content": "Hệ thống POS chưa nhận được đơn. Em chuyển nhân viên kiểm tra.",
            }],
            "businessRules": {"allowCreateOrder": True, "activeOrderWorkflow": True},
        }))

        self.assertEqual(response.reply, "Dạ anh/chị gửi giúp em số điện thoại nhận hàng nhé.")
        self.assertFalse(response.handoff)
        self.assertIsNone(response.handoffReason)
        self.assertNotIn("need help", response.tags)

    @patch("app.agent.requests.get", return_value=Response())
    def test_greeting_does_not_advance_an_active_checkout(self, _get):
        assert llm.active_fake_scenario is not None
        llm.active_fake_scenario["mock_llm_response"]["reply"] = (
            "Dạ em chào anh/chị ạ, em hỗ trợ chọn thớt nhé."
        )
        llm.active_fake_scenario["mock_llm_response"].update({
            "handoff": False,
            "handoffReason": None,
            "tags": [],
        })
        response = self.agent.process_chat(ChatRequest.model_validate({
            "message": {"text": "Hi"},
            "conversationHistory": [
                {"role": "assistant", "content": "Hệ thống POS chưa nhận được đơn."},
            ],
            "businessRules": {"activeOrderWorkflow": True},
        }))

        assert response.debug is not None and response.orderSlots is not None
        self.assertIsNone(response.debug["quickReply"])
        self.assertNotIn("nhân viên", response.reply.lower())
        self.assertFalse(response.handoff)
        self.assertIsNone(response.handoffReason)
        self.assertNotIn("need help", response.tags)
        self.assertFalse(response.orderSlots.isOrderTurn)

    @patch("app.agent.requests.get", return_value=Response())
    def test_first_ads_message_sends_product_info_before_any_checkout_question(self, _get):
        assert llm.active_fake_scenario is not None
        llm.active_fake_scenario["mock_llm_response"].update({
            "reply": "Dạ bên em có thớt 30x3 và thớt to 40x5 ạ, anh/chị cần loại nào?",
            "handoffReason": None,
            "handoff": False,
        })

        response = self.agent.process_chat(ChatRequest.model_validate({
            "message": {"text": "mua 1 thớt"},
            "businessRules": {"allowCreateOrder": True},
        }))

        assert response.debug is not None and response.orderSlots is not None
        self.assertIsNone(response.debug["quickReply"])
        self.assertNotIn("số điện thoại", response.reply.lower())
        self.assertFalse(response.orderSlots.isOrderTurn)
        self.assertFalse(response.handoff)

    @patch("app.agent.requests.get", return_value=Response())
    def test_second_turn_still_advances_checkout(self, _get):
        assert llm.active_fake_scenario is not None
        llm.active_fake_scenario["mock_llm_response"].update({
            "reply": "Dạ em xin số điện thoại giúp em ạ.",
            "handoffReason": "ORDER_INTENT",
            "handoff": True,
        })

        response = self.agent.process_chat(ChatRequest.model_validate({
            "message": {"text": "mua 1 thớt"},
            "conversationHistory": [{"role": "assistant", "content": "Dạ thớt nghiến 30x3 giá 99k ạ."}],
            "businessRules": {"allowCreateOrder": True},
        }))

        assert response.debug is not None
        self.assertIsNone(response.debug["quickReply"])
        self.assertFalse(response.handoff)

    @patch("app.agent.requests.get", return_value=Response())
    def test_first_message_with_a_phone_skips_the_intro(self, _get):
        response = self.agent.process_chat(ChatRequest.model_validate({
            "message": {"text": "0977190026 giao về Hà Nội"},
        }))

        assert response.debug is not None
        self.assertIsNone(response.debug["quickReply"])

    @patch("app.agent.requests.get", return_value=Response())
    def test_under_fifty_percent_confidence_becomes_an_answer_guided_question(self, _get):
        assert llm.active_fake_scenario is not None
        llm.active_fake_scenario["mock_llm_response"].update({
            "reply": "Dạ em lên đơn thớt to cho anh/chị ạ.",
            "confidence": 0.49,
            "handoff": True,
            "handoffReason": "ORDER_INTENT",
            "tags": ["need help", "mua"],
            "retrievedProducts": [],
            "orderSlots": {"isOrderTurn": True, "productCode": "TGN40", "quantity": 1},
        })

        response = self.agent.process_chat(ChatRequest.model_validate({
            "message": {"text": "thớt to cái nào"},
            "conversationHistory": [{"role": "assistant", "content": "Dạ em nghe ạ."}],
            "businessRules": {"allowCreateOrder": True},
        }))

        self.assertEqual(response.confidence, 0.49)
        self.assertEqual(
            response.reply,
            "Dạ em chưa chắc ý anh/chị về “thớt to cái nào”. Anh/chị đang cần xem giá, kích thước hay chọn loại thớt ạ?",
        )
        self.assertFalse(response.handoff)
        self.assertIsNone(response.handoffReason)
        self.assertNotIn("need help", response.tags)
        self.assertEqual(response.retrievedProducts, [])
        self.assertIsNone(response.orderSlots)
        assert response.debug is not None
        self.assertTrue(response.debug["lowConfidenceClarification"])

    @patch("app.agent.requests.get", return_value=Response())
    def test_code_does_not_override_agent_response(self, _get):
        response = self.agent.process_chat(ChatRequest.model_validate({
            "message": {"text": "không rõ"},
            "businessRules": {"minConfidence": 0.65, "handoffWhenLowConfidence": True},
        }))

        self.assertFalse(response.handoff)
        self.assertEqual(response.confidence, 0.8)

    @patch("app.agent.requests.get", return_value=NoFanResponse())
    def test_prompt_forbids_claiming_broad_category_exists_when_inventory_has_no_match(self, _get):
        self.agent.process_chat(ChatRequest.model_validate({
            "message": {"text": "Tôi cần mua quạt"},
        }))

        prompt = llm.last_execution_trace["prompt"]
        self.assertIn("Nếu khách hỏi sản phẩm ngoài danh mục shop", prompt)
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
