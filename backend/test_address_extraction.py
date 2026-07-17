from ai_server import _clean_order_slots, _semantic_object_from_text


slots = _clean_order_slots(_semantic_object_from_text("""
<semantic>
  <isOrderTurn>true</isOrderTurn>
  <address>73 Trương Định, Xuân Hòa, Hồ Chí Minh</address>
  <province>Hồ Chí Minh</province>
  <district></district>
  <commune>Xuân Hòa</commune>
  <confidence>1</confidence>
</semantic>
"""))

assert slots["province"] == "Hồ Chí Minh"
assert slots["district"] is None
assert slots["commune"] == "Xuân Hòa"
print("[PASS] explicit Vietnamese address parts survive semantic extraction")
