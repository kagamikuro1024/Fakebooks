# BẢN THI CÔNG — Tích hợp Backend AI Core ↔ Fakebook (FE + Express)

> **Vibecode Kit v6.0** · Vai trò: Chủ thầu (thiết kế) → Thợ thi công (Claude Code).
> Tài liệu này là **Blueprint + Task Graph + TIPs** cho giai đoạn **TÍCH HỢP** lõi AI thật (Python/FastAPI) vào hệ Fakebook đã có (React + Express). Không thay code lõi AI ngoài phần cải tiến nêu rõ ở §8.
> Nguồn sự thật ranh giới AI = `AI_INTEGRATION_CONTRACT.md` (đã có sẵn, backend tuân thủ).

---

## 0. TÓM TẮT ĐIỀU HÀNH

Sau giai đoạn 1, ta đã có **fakebook**: `apps/web` (React Messenger giả) + `apps/api` (Express + Prisma + Postgres) với **AI Gateway 2 chế độ mock|live**. Nay đã kéo về **lõi AI thật** ở `backend/` (FastAPI + LangGraph + DeepSeek + Gemini Vision). Mục tiêu giai đoạn này:

1. **Nối** `apps/api` (live mode) ↔ `backend` qua đúng `AI_INTEGRATION_CONTRACT.md`, giữ lõi AI **độc lập** (chỉ chạm tới phần cải tiến).
2. **1 script chạy chung** toàn hệ thống (db + api + web + ai-core) — `pnpm dev:all`.
3. **README** hướng dẫn cài đặt & chạy từ đầu.
4. **Cải tiến lõi AI** để tư vấn đúng + tư vấn **bằng hình ảnh 2 chiều** (khách gửi ảnh để nhận diện; AI trả card kèm ảnh).
5. **Bỏ hẳn hướng "sinh keyword mẫu" để dò ý định khách.** Dùng **full LLM** hiểu cả tiếng lóng/viết tắt/không dấu.

### Hiện trạng lõi AI (SCAN — sự thật đã kiểm chứng từ code)

| Hạng mục | Sự thật | Hệ quả |
|---|---|---|
| Server | `backend/ai_server.py` FastAPI, cổng **8000**, đúng envelope `{success,data}`, có `/health`, `/v1/kb/products/sync`, `/v1/chat` **và bonus** `/v1/chat/image` (multipart) | Text chat **chạy được ngay** khi `apps/api` đặt `AI_MODE=live` |
| Brain | LangGraph agent (`agent.py`) + DeepSeek; intent classify riêng bằng DeepSeek REST; vision/embeddings bằng **Gemini** | Cần `DEEPSEEK_API_KEY` + `GEMINI_API_KEY` |
| **Vấn đề 1 — keyword gate** | `_classify_rule_first_intent()` chạy **TRƯỚC** LLM bằng các list cứng `ORDER_CONFIRM_PHRASES / ASK_HUMAN_PHRASES / PRICE_NEGOTIATION_PHRASES / COMPLAINT_PHRASES / GENERAL_CHAT_PHRASES`; thêm `canonical_category_query()` dò danh mục bằng cụm từ cứng | **Trái yêu cầu**: không hiểu viết tắt. Phải **gỡ** → full LLM (§8) |
| **Vấn đề 2 — lệch dữ liệu** | KB text + ảnh + embeddings của backend là **GDU0031–0060**; CRM của FE là **GDU0001–0030** | Text & ảnh đang tư vấn **2 bộ khác nhau**. Phải hợp nhất **60 SP** (§7) |
| **Vấn đề 3 — ảnh không tự đồng bộ** | `image_search` đọc `data/chunks.json` + `data/images/` + cache `data/image_embeddings.json` (build offline), **độc lập** với `/v1/kb/products/sync` (chỉ cập nhật text KB) | Sau khi CRM sync, **ảnh không khớp**. Cần pipeline **reindex ảnh** (§7) |
| Bonus tốt | `/v1/chat/image`: scene-gate chặn collage/screenshot → shortlist embeddings → Gemini Vision rerank 3 vùng GREEN/YELLOW/RED | Đã đủ để làm "khách gửi ảnh" — chỉ cần FE + Express proxy (§9 TIP-105) |
| Model lỗi nhỏ | `agent.py`: `ChatDeepSeek(model="deepseek-v4-flash")` (khả năng **không tồn tại**); `ai_server` dùng `deepseek-chat` | Chuẩn hoá 1 model qua env (§8) |

---

## 1. MỤC LỤC
1. Tóm tắt + SCAN · 2. Mục lục · 3. Phạm vi & bất biến · 4. Kiến trúc tích hợp · 5. Quyết định thiết kế (chốt) · 6. Khớp hợp đồng (contract alignment) · 7. Hợp nhất 60 SP + pipeline reindex ảnh · 8. Cải tiến lõi AI (full LLM, bỏ keyword) · 9. Tư vấn bằng ảnh 2 chiều · 10. Script chạy chung · 11. README outline · 12. Biến môi trường · 13. Task Graph · 14. Các TIP (101→108) · 15. Acceptance & Demo · 16. Rủi ro & Exclusions

---

## 3. PHẠM VI & NGUYÊN TẮC BẤT BIẾN

**Trong phạm vi:** nối FE↔Express↔AI-core (live); hợp nhất 60 SP; pipeline reindex ảnh; cải tiến intent sang full-LLM (bỏ keyword gate); tư vấn ảnh 2 chiều; script `dev:all`; README.

**Bất biến — Thợ KHÔNG vi phạm:**
1. **Lõi AI độc lập.** `apps/web` không gọi thẳng AI; mọi call qua `apps/api`. `apps/api` mới gọi `backend` qua `AI_BASE_URL`. (Giữ nguyên kiến trúc giai đoạn 1.)
2. **`AI_API_KEY` chỉ ở backend Express + AI-core.** Không lộ ra `apps/web`.
3. **Một nguồn sự thật ranh giới AI = `AI_INTEGRATION_CONTRACT.md`.** Field/enum lấy từ đó; không tự chế.
4. **KHÔNG dùng list keyword cứng để phân loại ý định khách.** Chỉ được dùng regex cho **thực thể** (số điện thoại) và phân loại bằng **LLM**. (Yêu cầu cốt lõi của chủ nhà.)
5. **Không sửa logic lõi AI ngoài các điểm §8 nêu tên.** Cải tiến phải **có thể tắt/bật bằng env**, không phá luồng contract.
6. **CRM là nguồn sự thật sản phẩm.** AI-core (text + ảnh) phải phản chiếu đúng bộ sản phẩm CRM đã sync.

---

## 4. KIẾN TRÚC TÍCH HỢP

```txt
   Khách (giả lập)                         ĐỘI BẠN (fakebook)                         LÕI AI (độc lập)
        │                                                                
        ▼                       apps/web (React, :5173)                    
  Fake Messenger ───────────────►  axios → VITE_API_BASE_URL                
   • chat text                       │                                     
   • UPLOAD ẢNH (mới) ──────────────►│  apps/api (Express+Prisma, :4000)    
                                      ├─ products (CRM 60 SP + import)      
                                      ├─ chat/send       ──(JSON)──────────►  POST :8000/v1/chat
                                      ├─ chat/send-image ──(multipart)─────►  POST :8000/v1/chat/image
                                      ├─ products/sync-to-ai ─(JSON 60SP)──►  POST :8000/v1/kb/products/sync
                                      ├─ /static/products/*.jpeg (ảnh CRM) ◄── backend tải về để embed
                                      └─ Postgres (:5432, docker)              backend/ ai_server.py (FastAPI)
                                                                               • DeepSeek (intent+agent)
                                      AI_BASE_URL=http://localhost:8000        • Gemini (embed+vision)
                                      AI_MODE=live                             • data/{products_kb,chunks,
                                      AI_API_KEY=<shared>                        image_embeddings}.json
```

**Cổng dịch vụ:** web `5173` · api `4000` · ai-core `8000` · postgres `5432`.
**Chiều dữ liệu ảnh:** ảnh gốc 60 SP do CRM bóc từ Excel → phục vụ tĩnh ở `:4000/static/products/`. AI-core **tải các ảnh đó về** `backend/data/images/` để dựng embeddings (vì Gemini cần file ảnh cục bộ). Card sản phẩm AI trả về dùng `imageUrl` **tuyệt đối** trỏ `:4000` (hiển thị từ CRM).

---

## 5. QUYẾT ĐỊNH THIẾT KẾ (đã chốt với chủ nhà)

| # | Quyết định | Ảnh hưởng |
|---|---|---|
| QĐ-1 | **Tư vấn ảnh 2 chiều**: khách gửi ảnh để AI nhận diện **và** AI trả card kèm ảnh | Cần FE upload + Express proxy `/v1/chat/image` (TIP-105) |
| QĐ-2 | **Hợp nhất 60 SP** trong CRM (import cả 2 file Excel) → backend sync + embed đủ 60 | Cần pipeline reindex ảnh 60 SP (TIP-103); tốn Gemini quota embed 60 ảnh (1 lần) |
| QĐ-3 | **1 script Node** `pnpm dev:all` (concurrently) + **Python venv local** | Không cần Dockerfile Python; có launcher đa nền tảng (TIP-106) |
| QĐ-4 | **Có cả DeepSeek + Gemini key** | Chạy full text agent + nhận diện ảnh; cấu hình mặc định |

---

## 6. KHỚP HỢP ĐỒNG (contract alignment) — kiểm chứng

Backend **đã đúng** envelope + 3 endpoint contract; `apps/api` (live) **đã gửi đúng payload** (kiểm ở `client.ts` + orchestration `chat/send`). Bảng đối soát:

| Mục | Contract | `apps/api` gửi | `backend` nhận | Trạng thái |
|---|---|---|---|---|
| `POST /v1/chat` body | `conversationId, customer{id,name}, channel, message{...}, conversationHistory[], businessRules{}` | đúng (orchestration §10 GĐ1) | `ChatRequest` (extra=ignore) | ✅ khớp |
| `/v1/chat` response | `{success,data:{reply,confidence,handoff,handoffReason,tags,retrievedProducts,debug}}` | `client.ts` đọc `data.data` | trả đúng | ✅ khớp |
| Auth | `Authorization: Bearer <AI_API_KEY>` | `client.ts` gắn Bearer | `require_auth` kiểm nếu set key | ✅ (đặt cùng `AI_API_KEY`) |
| Sync | `POST /v1/kb/products/sync {source,syncMode:'full',products[]}` | `syncKb()` gửi đúng | `sync_full` | ✅ khớp |
| `channel` | `"fake_facebook"` | gửi `fake_facebook` | default `website` nhưng ignore | ✅ (không chặn) |
| **Ảnh** | *(không có trong contract gốc)* | **CHƯA có route** | có `/v1/chat/image` | ⚠️ **TIP-105 bổ sung** |

> **Việc cần làm để text chat live chạy:** chỉ đặt env `AI_MODE=live`, `AI_BASE_URL=http://localhost:8000`, `AI_API_KEY=<shared>` ở `apps/api`, và set cùng `AI_API_KEY` ở `backend/.env`. (TIP-101.) Lưu ý nâng `AI_TIMEOUT_MS` lên **30000** vì agent + LLM chậm hơn mock.

---

## 7. HỢP NHẤT 60 SP + PIPELINE REINDEX ẢNH (trọng tâm dữ liệu)

**Vấn đề:** CRM = 0001–0030; backend = 0031–0060; ảnh/embeddings backend cũng chỉ 0031–0060; `sync` chỉ cập nhật **text KB**, không đụng ảnh.

**Giải pháp (CRM là nguồn sự thật, hợp nhất 60):**
1. **Admin import cả 2 file Excel vào CRM** (`gia_dung_0001_0030_anh_nhung.xlsx` + `backend/raw_data/gia_dung_0031_0060_anh_nhung.xlsx`) → CRM có **60 SP + 60 ảnh** ở `apps/api/storage/products/GDU00XX.jpeg`, phục vụ tại `:4000/static/products/`.
   > ⚠️ **Lưu ý file:** hiện repo **chỉ có sẵn** `backend/raw_data/gia_dung_0031_0060_anh_nhung.xlsx`. File **0001–0030** (mẫu giai đoạn 1) **chưa nằm trong repo** — cần đặt lại vào `backend/raw_data/` (hoặc nơi tiện) trước khi demo đủ 60. Nếu chỉ có 1 file → hệ vẫn chạy với 30 SP tương ứng.
2. **CRM "Đồng bộ sang AI KB"** → `apps/api` gửi **60 SP** (imageUrl tuyệt đối `:4000`) sang `POST /v1/kb/products/sync` → backend ghi `products_kb.json` (text KB = 60 SP). ✅ text consult đủ 60.
3. **Reindex ảnh (mới, TIP-103):** thêm script backend `reindex_images.py` (+ lệnh `pnpm ai:reindex`) thực hiện:
   a. Đọc `products_kb.json` (60 SP đã sync).
   b. Với mỗi SP có `imageUrl`: **tải ảnh** về `backend/data/images/{productCode}.jpeg` nếu chưa có (0031–0060 đã có sẵn → bỏ qua; chỉ tải 0001–0030).
   c. **Ghi lại `data/chunks.json`** từ 60 SP (đúng format `image_search._load_products` đọc: mỗi chunk có `metadata.productCode/name/brand/...` + ảnh theo `{productCode}.jpeg`).
   d. Gọi `ProductImageSearcher(...).build_catalog_embeddings()` → cập nhật `data/image_embeddings.json` cho **đủ 60**.
4. Sau bước 3, **cả text lẫn ảnh** tư vấn trên cùng 60 SP.

**Lưu ý kỹ thuật bắt buộc:**
- `image_search` cần file ảnh **cục bộ** (Gemini embed từ bytes) → bước 3b là bắt buộc, không thể chỉ dựa URL.
- Embeddings 60 ảnh tốn Gemini quota (1 lần). Đặt `IMAGE_EMBED_THROTTLE_SECONDS=15` khi reindex để tránh 429.
- `image_embeddings.json` có `fingerprint` theo nội dung ảnh → đổi ảnh tự nhận biết rebuild. Cache version hiện tại = 3.
- **Thứ tự chạy chuẩn:** `setup` → migrate+seed → start db/api/web/ai → **import 60 SP** → **sync** → **`pnpm ai:reindex`** → demo. (README ghi rõ.)

---

## 8. CẢI TIẾN LÕI AI — FULL LLM, BỎ KEYWORD GATE (yêu cầu cốt lõi)

> Mục tiêu: hiểu đúng ý định kể cả **viết tắt/tiếng lóng/không dấu** ("sp nào re nhat", "co noi com k", "ship cho m cai nay", "fix gia dc ko"). **Không** mở rộng list keyword — **dùng LLM**.

### 8.1 Bỏ keyword intent gate
- Trong `ai_server.py::_chat_data`: **xoá** nhánh `_classify_rule_first_intent(text) or ...`. Giữ lại **duy nhất** regex **số điện thoại** (`PHONE_RE`) như một guard thực thể (đây là entity, không phải keyword ý định).
- **Xoá (deprecate)** các hằng `ORDER_CONFIRM_PHRASES, ASK_HUMAN_PHRASES, PRICE_NEGOTIATION_PHRASES, COMPLAINT_PHRASES, GENERAL_CHAT_PHRASES` và hàm `_classify_rule_first_intent`. (Để lại comment lý do.)
- Ý định **luôn** đến từ `_classify_intent_with_llm()` (DeepSeek, đã có sẵn, `temperature=0`).

### 8.2 LLM hiểu viết tắt + chuẩn hoá truy vấn (điểm mấu chốt)
- Nâng prompt classifier: thêm chỉ dẫn *"Khách hàng Việt thường viết tắt/không dấu/tiếng lóng (k, ko, kh = không; dc/đc = được; sp = sản phẩm; re = rẻ; bn = bao nhiêu; ship = giao; m/mn = mình/mọi người; nồi cơm = ncđ…). Hãy hiểu đúng ý bất kể cách viết."*
- **Thêm field `searchQuery`** vào output JSON của classifier: LLM **diễn giải** câu khách (kể cả viết tắt) thành **truy vấn tìm sản phẩm sạch tiếng Việt có dấu** (vd "co noi com toshiba k" → `searchQuery: "nồi cơm Toshiba"`). Dùng `searchQuery` này cho `kb.search()` thay vì raw text → retrieval không còn phụ thuộc cụm từ cứng.
- Giữ `kb.search()` keyword/token hiện tại (nó **không phải** dò ý định — chỉ là so khớp truy vấn đã được LLM làm sạch). Đây là cách rẻ và đủ tốt; không cần vector text cho MVP.
- Hệ quả: `canonical_category_query()`/`PRODUCT_CATEGORY_PHRASES` trong `product_kb.py` **không còn dùng cho định tuyến ý định**; có thể giữ lại như "gợi ý mở rộng truy vấn" (không bắt buộc) hoặc gỡ. **Không** dùng nó để quyết định handoff.

### 8.3 Hợp nhất "brain" qua agent (khuyến nghị, có thể bật/tắt)
- Để câu trả lời tự nhiên hơn và **đa lượt** hiểu ngữ cảnh, ưu tiên route trả lời sản phẩm qua **LangGraph agent** (`_invoke_agent_reply`) — agent tự gọi `search_products` (LLM tự đặt truy vấn, hiểu viết tắt). Khi agent lỗi/tắt → fallback câu mẫu hiện có.
- **Sửa model:** `agent.py` đổi `ChatDeepSeek(model="deepseek-v4-flash")` → `ChatDeepSeek(model=os.getenv("DEEPSEEK_MODEL","deepseek-chat"))` (đồng bộ với `ai_server`). Kiểm tra model hợp lệ trước khi giao.

### 8.4 Giữ nguyên các bất biến tư vấn đúng (đã có trong `system_prompt.txt`)
- Không bịa SP; chỉ nói "Còn hàng" khi `status=="Còn hàng"`; báo `finalPrice` là giá chính; handoff khi đặt/mặc cả/khiếu nại/gặp người/SĐT.
- Giữ `_with_low_confidence_handoff` (confidence < `minConfidence` → handoff `LOW_CONFIDENCE`).
- **Handoff enum** vẫn đúng contract: `CUSTOMER_PHONE, ORDER_INTENT, COMPLAINT, LOW_CONFIDENCE, OUT_OF_KB, ASK_HUMAN, PRICE_NEGOTIATION, AI_SERVER_ERROR`.

### 8.5 Ràng buộc cải tiến
- Mọi thay đổi §8 phải **giữ schema response contract** y nguyên (FE/Express không phải sửa).
- Có cờ env để fallback an toàn: `AI_DISABLE_AGENT`, key vắng → degrade (đã có sẵn). Không để 5xx; ưu tiên 200 + handoff.

---

## 9. TƯ VẤN BẰNG ẢNH 2 CHIỀU

### 9.1 Chiều A — AI trả card kèm ảnh (gần như xong)
`retrievedProducts[].imageUrl` (tuyệt đối `:4000`) → `ProductCardInChat` đã render (đã sửa ở GĐ1 để suy giảm giá từ `price` vs `finalPrice`). Chỉ cần dữ liệu 60 SP sync đúng (TIP-102). **Không thêm việc FE.**

### 9.2 Chiều B — Khách gửi ảnh để AI nhận diện (mới)
- **FE (`Composer`/`ChatWindow`):** thêm nút **đính kèm ảnh** (icon kẹp giấy) → chọn ảnh → hiện preview → gửi. Tạo **message KHÁCH dạng ảnh** (bubble ảnh) trong lịch sử.
- **Express (mới) `POST /api/chat/send-image`** (Multer memory): nhận `conversationId`, `message?` (text kèm theo), `image`. Lưu message khách (ảnh — lưu file vào `storage/uploads/` và set `messageType` hoặc metadata `imageUrl`). Nếu status≠BOT → bot im (như text). Nếu BOT/PAUSED → **proxy multipart** sang `POST {AI_BASE_URL}/v1/chat/image` (gửi kèm `customer/channel/conversationHistory/businessRules` dạng form, đúng `_chat_request_from_form`). Lưu `AiLog` + message AI + product cards như luồng text. Timeout ảnh cao hơn (`AI_IMAGE_TIMEOUT_MS=60000`).
- **Render:** AI trả `retrievedProducts` → card ảnh; nếu YELLOW/RED → handoff + câu xin ảnh rõ hơn (backend đã sinh sẵn câu này).
- **Shared types:** thêm `messageType: 'image'` cho `MessageDTO` + payload gửi ảnh (cập nhật `packages/shared`).

### 9.3 Ràng buộc
- Chỉ nhận `image/jpeg|png|webp|gif`, ≤ 8MB (đúng `MAX_IMAGE_UPLOAD_BYTES` backend). FE validate trước.
- FE **không** gọi thẳng `:8000`; mọi thứ qua `:4000`.

---

## 10. SCRIPT CHẠY CHUNG (`pnpm dev:all`)

**Một launcher Node** `scripts/dev-all.mjs` (đa nền tảng, tự dò Windows/Unix để chọn path Python venv) + scripts ở `package.json` gốc.

```jsonc
// package.json (root) — scripts đề xuất
{
  "setup":        "node scripts/setup.mjs",          // 1 lần: pnpm i, prisma generate+migrate+seed, tạo venv + pip install
  "dev:all":      "node scripts/dev-all.mjs",        // db(docker) + api + web + ai-core song song
  "ai:dev":       "node scripts/run-ai.mjs",         // chỉ uvicorn ai-core (dò venv)
  "ai:reindex":   "node scripts/run-ai.mjs --reindex", // chạy backend/reindex_images.py
  "db:up":        "docker compose up -d db"
}
```

`scripts/dev-all.mjs` hành vi:
1. `docker compose up -d db` → chờ Postgres healthy.
2. Dùng **concurrently** (programmatic) chạy đồng thời, gắn nhãn màu:
   - `API ` → `pnpm --filter api dev` (:4000)
   - `WEB ` → `pnpm --filter web dev` (:5173)
   - `AI  ` → `<venv python> -m uvicorn ai_server:app --port 8000 --app-dir backend`
3. In bảng URL khi sẵn sàng; Ctrl-C dừng tất cả.

`scripts/run-ai.mjs`: dò `backend/.venv/Scripts/python.exe` (Windows) hoặc `backend/.venv/bin/python` (Unix); nếu thiếu → báo chạy `pnpm setup`. Cờ `--reindex` → chạy `python reindex_images.py` (cwd=backend, load `.env`).

`scripts/setup.mjs`: `pnpm i` → `pnpm --filter @fakebook/shared build` → `prisma generate && migrate dev && seed` (apps/api) → tạo `backend/.venv` (`python -m venv`) → `pip install -r backend/requirements.txt` → copy `.env.example`→`.env` (3 nơi) nếu chưa có + nhắc điền key.

> Lý do không docker-compose Python: tránh viết Dockerfile + build chậm; chủ nhà chọn QĐ-3. (Có thể bổ sung compose sau như Exclusion.)

---

## 11. README — HỆ THỐNG (outline cho TIP-107)

File `README.md` (gốc repo) gồm:
1. **Giới thiệu** + sơ đồ kiến trúc (§4) + 4 dịch vụ/cổng.
2. **Yêu cầu**: Node ≥18, pnpm, Python ≥3.11, Docker Desktop, key DeepSeek + Gemini.
3. **Cài đặt**: `pnpm setup` (giải thích từng bước nó làm) + điền `.env` (liệt kê key bắt buộc §12).
4. **Chạy**: `pnpm dev:all` → bảng URL. (Hoặc chạy lẻ: `db:up`, `--filter api dev`, `--filter web dev`, `ai:dev`.)
5. **Nạp dữ liệu (bắt buộc trước demo):** mở CRM `:5173/products` → Upload 2 file Excel → "Đồng bộ sang AI KB" → `pnpm ai:reindex` (giải thích vì sao cần).
6. **Demo script** (§15) text + ảnh + handoff.
7. **Cấu trúc thư mục** (apps/web, apps/api, backend, packages/shared, scripts).
8. **Troubleshooting**: port bận; `AI_MODE=mock` để chạy không cần AI-core; thiếu Gemini → ảnh tắt; 429 embeddings → tăng throttle; lệch ảnh → chạy lại reindex; CORS (`CORS_ORIGINS` backend phải gồm `:5173`); timeout → tăng `AI_TIMEOUT_MS`.
9. **An toàn key**: `.env` trong `.gitignore`; không commit key.

---

## 12. BIẾN MÔI TRƯỜNG (toàn hệ thống)

```env
# ── apps/api/.env (hoặc .env gốc dùng chung) ──
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/fakebook_ai?schema=public
PORT=4000
PUBLIC_BASE_URL=http://localhost:4000          # ảnh tuyệt đối + sync KB
AI_MODE=live                                   # CHỐT: live
AI_BASE_URL=http://localhost:8000              # trỏ AI-core
AI_API_KEY=dev-shared-key                      # PHẢI trùng backend
AI_TIMEOUT_MS=30000                            # nâng cho agent+LLM
AI_IMAGE_TIMEOUT_MS=60000                      # (mới) cho /chat/image
AI_MIN_CONFIDENCE=0.65
AI_HISTORY_LIMIT=10

# ── apps/web/.env ──
VITE_API_BASE_URL=http://localhost:4000/api

# ── backend/.env ──
DEEPSEEK_API_KEY=<của bạn>
DEEPSEEK_MODEL=deepseek-chat                    # dùng chung cho agent + classifier
GEMINI_API_KEY=<của bạn>
GEMINI_VISION_MODEL=gemini-2.5-flash
GEMINI_EMBED_MODEL=gemini-embedding-2
GEMINI_EMBED_DIM=768
AI_API_KEY=dev-shared-key                       # PHẢI trùng apps/api
AI_PUBLIC_BASE_URL=http://localhost:8000
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
IMAGE_SEARCH_METHOD=vision
IMAGE_EMBED_THROTTLE_SECONDS=15                 # khi reindex 60 ảnh
```

---

## 13. TASK GRAPH

```
PHASE A — Nối dây (live)
  TIP-101 Wire live FE↔Express↔AI-core (env, health badge, verify text chat)

PHASE B — Dữ liệu 60 SP + ảnh
  TIP-101 ─► TIP-102 Hợp nhất 60 SP vào CRM + sync gửi đủ 60
            └► TIP-103 ★ reindex_images.py (tải ảnh + chunks.json + build embeddings) + pnpm ai:reindex

PHASE C — Cải tiến lõi AI
  TIP-101 ─► TIP-104 ★ Bỏ keyword gate → full-LLM intent + searchQuery hiểu viết tắt + fix model

PHASE D — Tư vấn ảnh 2 chiều
  TIP-102,103,104 ─► TIP-105 FE upload ảnh + Express proxy /v1/chat/image + render

PHASE E — Vận hành & tài liệu
  TIP-101..105 ─► TIP-106 scripts (setup, dev:all, run-ai, reindex)
                └► TIP-107 README
                          └► TIP-108 VERIFY (demo đầu-cuối)
```
Thứ tự phát lệnh: 101 → 102 → 103 → 104 → 105 → 106 → 107 → 108.

---

## 14. CÁC TIP

> Mỗi TIP kết thúc bằng **COMPLETION REPORT** chuẩn Vibecode (STATUS/FILES/TESTS/ISSUES/DEVIATIONS/SUGGESTIONS).

### TIP-101 — Nối live FE↔Express↔AI-core
- **Depends:** none · **P0** · **Module:** integration/env
- **Task:** Đặt `AI_MODE=live`, `AI_BASE_URL=http://localhost:8000`, `AI_API_KEY=dev-shared-key`, `AI_TIMEOUT_MS=30000` ở `apps/api`. Set cùng `AI_API_KEY` + `CORS_ORIGINS` ở `backend/.env`. Thêm **badge "AI online/offline"** ở FE gọi `apps/api` → proxy `GET {AI_BASE_URL}/health` (thêm route `GET /api/ai/health` ở Express; **không** lộ URL/key ra FE).
- **Acceptance:**
  - Given AI-core chạy `:8000`, When mở chat gửi "shop có nồi cơm Toshiba không", Then nhận reply thật từ DeepSeek + (nếu có) product cards; `AiLog` lưu `rawResponse`.
  - Given tắt AI-core, Then chat → handoff `AI_SERVER_ERROR`, conversation `PAUSED`, FE hiện banner; badge AI = offline.
  - Given sai `AI_API_KEY`, Then backend trả 401 → Express coi là lỗi → handoff (không crash).
- **Constraints:** không sửa schema; không lộ key ra `apps/web`.

### TIP-102 — Hợp nhất 60 SP vào CRM + sync đủ 60
- **Depends:** 101 · **P0** · **Module:** products
- **Task:** Đảm bảo CRM import được **cả 2** file Excel (0001–0030 và `backend/raw_data/gia_dung_0031_0060_anh_nhung.xlsx`) → 60 SP + 60 ảnh ở `storage/products`. `sync-to-ai` gửi đủ 60 (imageUrl tuyệt đối). Xác nhận backend `products_kb.json` = 60.
- **Acceptance:** Given import 2 file, Then CRM hiện 60 SP có thumbnail; When Sync, Then backend trả `{received:60,indexed:60,failed:0}` và `products_kb.json` có GDU0001…GDU0060.
- **Constraints:** idempotent (import lại không nhân đôi); giữ pipeline bóc ảnh nhúng GĐ1.

### TIP-103 — ★ Pipeline reindex ảnh (đồng bộ ảnh 60 SP)
- **Depends:** 102 · **P0** · **Module:** backend/images
- **Task:** Viết `backend/reindex_images.py`: đọc `products_kb.json` → tải ảnh thiếu về `data/images/{code}.jpeg` (HTTP từ `imageUrl`) → ghi `data/chunks.json` đúng format `image_search._load_products` (metadata.productCode/name/brand/description/finalPrice + ảnh theo code) → `ProductImageSearcher(...).build_catalog_embeddings()` (throttle 15s). Thêm `pnpm ai:reindex`.
- **Acceptance:**
  - Given đã sync 60 SP, When `pnpm ai:reindex`, Then `data/images/` có đủ 60 file, `image_embeddings.json` `entries` = 60, fingerprint khớp.
  - Given gửi ảnh GDU0007 (nồi chiên Philips, thuộc 0001–0030), When `/v1/chat/image`, Then nhận diện đúng/đưa GDU0007 vào `retrievedProducts` (trước đây 0001–0030 không có trong catalog ảnh).
- **Constraints:** không phá cache 0031–0060 đã có (chỉ bổ sung); nếu thiếu `GEMINI_API_KEY` → REPORT, không bịa.

### TIP-104 — ★ Bỏ keyword gate → full-LLM intent + hiểu viết tắt
- **Depends:** 101 · **P0** · **Module:** backend/ai_server
- **Task:** (1) Gỡ `_classify_rule_first_intent` + 5 list `*_PHRASES`; giữ `PHONE_RE`. (2) Intent **chỉ** từ `_classify_intent_with_llm`. (3) Thêm field `searchQuery` vào output classifier + prompt hiểu viết tắt/không dấu/tiếng lóng; dùng `searchQuery` cho `kb.search`. (4) `agent.py` model → `os.getenv("DEEPSEEK_MODEL","deepseek-chat")`. (5) Giữ low-confidence + enum handoff.
- **Acceptance:**
  - Given "co noi com toshiba k" (viết tắt, không dấu), Then intent=`PRODUCT_SEARCH`, `searchQuery≈"nồi cơm Toshiba"`, trả đúng SP Toshiba — **không** rơi vào nhánh keyword.
  - Given "fix gia dc ko shop", Then intent=`PRICE_NEGOTIATION` (LLM hiểu), handoff đúng.
  - Given "cho m gap nv tu van", Then `ASK_HUMAN`.
  - Given không còn bất kỳ list `*_PHRASES` nào điều khiển ý định (grep sạch).
- **Constraints:** giữ nguyên schema response; không để 5xx (key vắng → degrade như cũ); regex chỉ cho SĐT.

### TIP-105 — Tư vấn ảnh chiều B (khách gửi ảnh)
- **Depends:** 102,103,104 · **P0** · **Module:** web/chat + api/chat
- **Task:** FE: nút đính kèm ảnh ở `Composer`, preview, bubble ảnh khách. Shared: `messageType:'image'` + metadata `imageUrl`. Express: `POST /api/chat/send-image` (Multer) → lưu ảnh khách `storage/uploads/`, proxy multipart sang `/v1/chat/image` (form: customer/channel/conversationHistory/businessRules), lưu `AiLog`+message AI+cards; `AI_IMAGE_TIMEOUT_MS=60000`; tôn trọng status≠BOT (bot im).
- **Acceptance:**
  - Given khách gửi ảnh 1 SP thuộc catalog, Then chat hiện bubble ảnh khách → AI nhận diện → card SP + giá; `AiLog.debug.imageSearch` có `matchState`.
  - Given ảnh collage/screenshot, Then AI trả câu xin ảnh rõ hơn + handoff (YELLOW/RED), không nhận bừa.
  - Given conversation HUMAN, Then gửi ảnh không gọi AI (bot im).
- **Constraints:** chỉ jpeg/png/webp/gif ≤8MB; FE không gọi thẳng `:8000`.

### TIP-106 — Script chạy chung
- **Depends:** 101–105 · **P1** · **Module:** scripts
- **Task:** `scripts/setup.mjs`, `scripts/dev-all.mjs`, `scripts/run-ai.mjs` (+`--reindex`) như §10; thêm scripts vào `package.json` gốc; thêm `concurrently` (đã có) ; `docker compose up -d db`.
- **Acceptance:** Given máy sạch, When `pnpm setup && pnpm dev:all`, Then 4 dịch vụ lên đúng cổng, `:4000/api/health` & `:8000/health` OK; Ctrl-C dừng sạch. `pnpm ai:reindex` chạy được.
- **Constraints:** đa nền tảng (Windows/macOS/Linux) — dò path venv theo OS; không hardcode đường dẫn tuyệt đối.

### TIP-107 — README hệ thống
- **Depends:** 106 · **P1** · **Module:** docs
- **Task:** Viết `README.md` theo outline §11 (kiến trúc, yêu cầu, setup, run, nạp dữ liệu + reindex, demo, troubleshooting, an toàn key).
- **Acceptance:** Người mới theo README chạy được từ 0 tới demo text + ảnh; có mục xử lý lỗi thường gặp.

### TIP-108 — VERIFY (QA đầu-cuối)
- **Depends:** tất cả · **P0** · **Module:** verify
- **Task:** Chạy Demo Script §15; đối chiếu Acceptance từng TIP; grep xác nhận **không còn list keyword điều khiển ý định**; kiểm 60 SP có cả text & ảnh; build/lint pass. Xuất **VERIFY REPORT**.
- **Acceptance:** 100% P0 đạt; demo viết tắt + ảnh + handoff chạy với key thật.

---

## 15. ACCEPTANCE & DEMO SCRIPT (đầu-cuối, `AI_MODE=live`)

1. **Setup:** `pnpm setup` → điền key → `pnpm dev:all`.
2. **Nạp dữ liệu:** CRM → upload 2 file Excel (60 SP) → "Đồng bộ sang AI KB" → `pnpm ai:reindex`.
3. **Tư vấn (viết tắt):** Chat → *"shop co noi com toshiba k, loai nao re"* → AI hiểu (không dấu/viết tắt) → gợi ý nồi cơm Toshiba + **card kèm ảnh**, ưu tiên Còn hàng, báo giá sau giảm.
4. **Tư vấn bằng ảnh (khách gửi ảnh):** đính kèm ảnh 1 nồi chiên → AI nhận diện → card đúng SP; gửi ảnh collage → AI xin ảnh rõ hơn + handoff.
5. **Handoff:** *"fix gia dc ko"* → `PRICE_NEGOTIATION` → HUMAN; *"sđt mình 0987654321"* → `CUSTOMER_PHONE`; bấm **Resume AI** mở lại.
6. **Lỗi AI:** tắt `:8000` → chat → banner "AI chưa phản hồi" + `PAUSED`; badge AI offline.

**Definition of Done:** text chat live hiểu viết tắt; ảnh 2 chiều chạy trên đủ 60 SP; handoff đúng enum; 1 lệnh `pnpm dev:all`; README đầy đủ; **không còn keyword gate** cho ý định.

---

## 16. RỦI RO & EXCLUSIONS

**Rủi ro:** Gemini quota khi embed 60 ảnh (giảm: throttle + cache fingerprint, chạy 1 lần); DeepSeek latency → set `AI_TIMEOUT_MS=30000`; `deepseek-v4-flash` có thể không tồn tại → chuẩn hoá `deepseek-chat`; lệch ảnh nếu quên `ai:reindex` sau khi đổi SP (README cảnh báo + có thể tự gọi reindex sau sync ở roadmap).

**Không trong phạm vi:** Dockerfile/compose cho Python (chọn chạy local — có thể thêm sau); auth/role admin; vector DB cho text KB (keyword + LLM query-rewrite đủ cho MVP); gửi ảnh từ phía nhân viên; đa kênh thật (Messenger/Zalo).

**Roadmap:** tự động `reindex` sau mỗi sync (job nền); vector text search; cost dashboard token DeepSeek/Gemini; docker hoá AI-core.

---

## 17. CÁCH PHÁT LỆNH CHO THỢ

Phát theo thứ tự §13 (101→108). Mỗi TIP: dán **TIP Handover Wrapper** + nội dung TIP → nhận **COMPLETION REPORT** → Chủ thầu QC → "APPROVED" → TIP kế. Ranh giới AI tra `AI_INTEGRATION_CONTRACT.md`. Phần cải tiến lõi (§8) **chỉ** đụng các điểm có tên; không refactor rộng.

> **Nhắc lại bất biến quan trọng nhất:** KHÔNG sinh list keyword để dò ý định khách — **full LLM** (hiểu viết tắt/không dấu/tiếng lóng). Regex chỉ dành cho số điện thoại.
