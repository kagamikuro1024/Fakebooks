---
title: Fakebook AI Sales
emoji: 🛍️
colorFrom: blue
colorTo: indigo
sdk: docker
app_port: 7860
pinned: false
---

# Fakebook AI Sales — Hệ thống tư vấn bán hàng gia dụng

Mô phỏng một shop bán đồ gia dụng trên **Facebook Messenger giả lập**, ghép với **lõi AI thật** (FastAPI + LangGraph + DeepSeek + Gemini Vision). Tư vấn đúng theo dữ liệu sản phẩm, hiểu cả tin nhắn **viết tắt/không dấu**, và **tư vấn bằng hình ảnh 2 chiều** (khách gửi ảnh để AI nhận diện; AI trả card kèm ảnh).

---

## 1. Kiến trúc

```txt
  Khách (giả lập)
        │   text  +  ẢNH
        ▼
  apps/web (React/Vite)  :5173
        │  mọi call qua /api (không gọi thẳng AI)
        ▼
  apps/api (Express + Prisma)  :4000 ──► AI core  :8000
        │   • CRM sản phẩm + import Excel             (FastAPI)
        │   • /api/chat/send       → /v1/chat          • DeepSeek (intent + agent, hiểu viết tắt)
        │   • /api/chat/send-image → /v1/chat/image     • Gemini Vision (nhận diện ảnh)
        │   • /static/products, /static/uploads
        ▼
  PostgreSQL  :5432  ◄────────────────────────────────┘
  (1 DB DUY NHẤT — cả Express lẫn AI core cùng đọc bảng `products`)
```

**Nguyên tắc:** chỉ **một** Postgres là nguồn sự thật sản phẩm. Express ghi sản phẩm khi import CRM; AI core đọc trực tiếp cùng DB đó (không còn file KB riêng). Ảnh sản phẩm do Express phục vụ tại `:4000/static/products/`; AI core tải về cục bộ để dựng embeddings nhận diện ảnh.

| Dịch vụ | Cổng | Vai trò |
|---|---|---|
| web | 5173 | UI Messenger giả + CRM sản phẩm |
| api | 4000 | Express + Prisma, orchestration, chủ Postgres |
| ai-core | 8000 | FastAPI: `/health`, `/v1/chat`, `/v1/chat/image`, `/v1/kb/products/sync` |
| postgres | 5432 | DB dùng chung (docker) |

---

## 2. Yêu cầu môi trường

- **Node.js ≥ 18** + **pnpm** (`npm i -g pnpm`)
- **Python ≥ 3.11**
- **Docker Desktop** (chạy Postgres)
- **API keys**: OpenAI (LLM tư vấn/intent) + Google Gemini (nhận diện ảnh). Điền trong **`.env` ở thư mục gốc** (xem mục 3).

---

## 3. Cài đặt (1 lần)

```bash
pnpm setup
```

Lệnh này tự động: cài JS deps → build `packages/shared` → tạo `.env` từ `.env.example` (nếu thiếu) → bật Postgres (docker) → `prisma generate` + `migrate deploy` + seed → tạo `backend/.venv` + `pip install`.

### Một file `.env` duy nhất ở thư mục gốc (source of truth)

Tất cả dịch vụ (Express `apps/api`, Vite `apps/web`, Python AI `backend`) cùng đọc **một file `.env` ở thư mục gốc repo**. Không còn `apps/api/.env` hay `backend/.env` riêng. Mỗi dịch vụ nạp root `.env` với `override=True` để đảm bảo giá trị gốc luôn thắng.

Sau khi `pnpm setup`, mở **`.env`** ở thư mục gốc và điền các key bắt buộc (đánh dấu **bắt buộc** bên dưới). Các trường **tuỳ chọn** đã có default hợp lý và chỉ cần đổi khi cấu hình đặc biệt.

#### Database & orchestration (apps/api)

| Trường | Bắt buộc? | Mô tả |
|---|---|---|
| `DATABASE_URL` | **Bắt buộc** | Chuỗi kết nối Postgres. Phải khớp `docker-compose.yml`. |
| `PORT` | Tuỳ chọn | Cổng Express (default `4000`). |
| `PUBLIC_BASE_URL` | Tuỳ chọn | URL gốc Express, dùng build URL ảnh gửi cho AI (default `http://localhost:4000`). |
| `AI_MODE` | Tuỳ chọn | `live` gọi AI core thật, `mock` chạy không cần AI (default `mock`). |
| `AI_BASE_URL` | Tuỳ chọn | URL AI core FastAPI (default `http://localhost:8000`). |
| `AI_API_KEY` | **Bắt buộc khi `AI_MODE=live`** | Shared secret giữa Express và AI core — **phải trùng** giá trị `AI_API_KEY` phía AI (cùng trường, trong cùng file `.env`). |
| `AI_TIMEOUT_MS` | Tuỳ chọn | Timeout gọi `/v1/chat` (default `45000`; agent có thể qua 2 vòng LLM). |
| `AI_IMAGE_TIMEOUT_MS` | Tuỳ chọn | Timeout gọi `/v1/chat/image` (default `60000`). |
| `AI_MIN_CONFIDENCE` | Tuỳ chọn | Ngưỡng tự tin dưới thì handoff (default `0.65`). |
| `AI_HISTORY_LIMIT` | Tuỳ chọn | Số tin gần nhất gửi cho AI làm ngữ cảnh (default `10`). |

#### Pancake polling (apps/api — tính năng tuỳ chọn)

| Trường | Bắt buộc? | Mô tả |
|---|---|---|
| `PANCAKE_PAGES_JSON` | Khuyến nghị cho production | JSON array nhiều page, vd `[{"pageId":"PAGE_ID","accessToken":"USER_TOKEN","productCode":"GDU0001"}]`. Mỗi page bán 1 sản phẩm; dùng `productCode` từ DB hoặc inline `product`. |
| `PANCAKE_PAGE_ID` | Fallback single-page | Pancake page ID khi không dùng `PANCAKE_PAGES_JSON`. |
| `PANCAKE_ACCESS_TOKEN` | Fallback single-page | User access token từ Pancake UI; app tự sinh page access token. |
| `PANCAKE_PAGE_ACCESS_TOKEN` | Tuỳ chọn | Dùng trực tiếp thay vì tự sinh; để trống cho luồng tự sinh. |
| `PANCAKE_PRODUCT_CODE` | Tuỳ chọn | Single-page product code khi không dùng `PANCAKE_PAGES_JSON`. |
| `PANCAKE_PRODUCT_JSON` | Tuỳ chọn | Inline product JSON cho single-page mode, tránh phụ thuộc product DB cho sản phẩm. |
| `PANCAKE_POLLING_ENABLED` | Tuỳ chọn | `true`/`false` (default `false`). |
| `PANCAKE_POLL_INTERVAL_MS` | Tuỳ chọn | Chu kỳ poll (default `10000`, tối thiểu `3000`). |
| `PANCAKE_CHANNEL_NAME` | Tuỳ chọn | Tên channel gửi AI (default `pancake`). |
| `PANCAKE_REPLY_ENABLED` | Tuỳ chọn | `true` để AI tự trả lời qua Pancake (default `true`). |

#### Frontend (apps/web — Vite)

| Trường | Bắt buộc? | Mô tả |
|---|---|---|
| `VITE_API_BASE_URL` | Tuỳ chọn | Base URL Express mà web gọi. Dùng `http://localhost:4000/api` (IPv4/IPv6 đều ổn). Đổi nếu deploy. |

#### Staff authentication (apps/api)

| Trường | Bắt buộc? | Mô tả |
|---|---|---|
| `ADMIN_EMAIL` | **Bắt buộc lần đầu** | Email admin seed khi DB chưa có user `ADMIN`. |
| `ADMIN_PASSWORD` | **Bắt buộc lần đầu** | Mật khẩu ≥ 12 ký tự. Chỉ dùng khi bootstrap admin. |
| `ADMIN_NAME` | Tuỳ chọn | Tên hiển thị (default `Administrator`). |
| `WEB_ORIGIN` | Tuỳ chọn | Origin frontend cho CORS + cookie credentials (default `http://localhost:5173`). |
| `NODE_ENV` | Tuỳ chọn | `development` / `production` / `test`. Production bật cookie `Secure`. |

Sau khi admin đã tồn tại, thiếu `ADMIN_*` không chặn startup. Đăng nhập tại `/login`; quản lý user tại `/users` (ADMIN only). Session cookie `fakebook_session` HttpOnly, 8 giờ.

#### Lõi AI Python (backend)

| Trường | Bắt buộc? | Mô tả |
|---|---|---|
| `OPENAI_API_KEY` | **Bắt buộc** cho tư vấn text | Key OpenAI (gpt-4.1-nano intent + LangGraph agent). |
| `OPENAI_BASE_URL` | Tuỳ chọn | Endpoint OpenAI (default `https://api.openai.com/v1`). |
| `OPENAI_MODEL` | Tuỳ chọn | Model LLM (default `gpt-4.1-nano`). |
| `OPENAI_TIMEOUT_SECONDS` | Tuỳ chọn | Timeout LLM (default `20`). |
| `OPENAI_MAX_TOKENS` | Tuỳ chọn | Max tokens (default `4096`). |
| `OPENAI_TEMPERATURE` | Tuỳ chọn | Temperature (default `0.3`). |
| `AI_GEMINI_TEXT_FALLBACK` | Tuỳ chọn | `true` để Gemini viết câu trả lời khi OpenAI lỗi (default `false`). |
| `AI_DISABLE_AGENT` | Tuỳ chọn | `true` tắt LangGraph agent, chỉ dùng template (default `false`). |
| `AI_API_KEY` | **Bắt buộc khi `AI_MODE=live`** | Cùng shared secret với `AI_API_KEY` phía Express (trong cùng file `.env`). |
| `AI_PUBLIC_BASE_URL` | Tuỳ chọn | URL gốc AI core (default `http://127.0.0.1:8000`). |
| `PRODUCT_KB_JSON` | Tuỳ chọn | Đường dẫn KB JSON fallback (mặc định `data/products_kb.json`). |
| `PRODUCT_CHUNKS_JSON` | Tuỳ chọn | Đường dẫn chunks JSON (mặc định `data/chunks.json`). |
| `PRODUCT_IMAGES_DIR` | Tuỳ chọn | Thư mục ảnh cục bộ (mặc định `data/images`). |
| `CORS_ORIGINS` | Tuỳ chọn | Danh sách origin cách dấu phẩy (default `http://127.0.0.1:5173,http://localhost:5173`). |

#### Google Gemini (backend — nhận diện ảnh)

| Trường | Bắt buộc? | Mô tả |
|---|---|---|
| `GEMINI_API_KEY` | **Bắt buộc** cho nhận diện ảnh | Key Google AI Studio. |
| `GEMINI_BASE_URL` | Tuỳ chọn | Endpoint Gemini (default `https://generativelanguage.googleapis.com/v1beta/openai`). |
| `GEMINI_VISION_MODEL` | Tuỳ chọn | Model vision (default `gemini-2.5-flash`). |
| `GEMINI_EMBED_MODEL` | Tuỳ chọn | Model embedding (default `gemini-embedding-2`). |
| `GEMINI_EMBED_DIM` | Tuỳ chọn | Chiều vector embedding (default `768`). |
| `GEMINI_VISION_MAX_TOKENS` | Tuỳ chọn | Max tokens vision (default `2048`). |
| `GEMINI_VISION_HTTP_RETRIES` | Tuỳ chọn | Số retry Gemini (default `2`). |

#### Image search tuning (backend — nâng cao, hiếm khi cần đổi)

| Trường | Tuỳ chọn | Default |
|---|---|---|
| `IMAGE_SEARCH_METHOD` | Tuỳ chọn | `vision` |
| `IMAGE_SEARCH_VISION_CANDIDATES` | Tuỳ chọn | `10` |
| `IMAGE_SEARCH_VISION_CATALOG_LIMIT` | Tuỳ chọn | `0` |
| `IMAGE_EMBED_THROTTLE_SECONDS` | Tuỳ chọn | `0` |
| `IMAGE_EMBED_RETRY_SECONDS` | Tuỳ chọn | `65` |
| `IMAGE_EMBED_MAX_RETRIES` | Tuỳ chọn | `1` |
| `IMAGE_SEARCH_VISION_MIN_EXACT_SCORE` | Tuỳ chọn | `0.78` |
| `IMAGE_SEARCH_VISION_ACCEPT_SCORE` | Tuỳ chọn | `0.72` |
| `IMAGE_SEARCH_VISION_POSSIBLE_SCORE` | Tuỳ chọn | `0.45` |
| `IMAGE_SEARCH_VISION_SHORTLIST_RANK_DOWNGRADE` | Tuỳ chọn | `3` |

> `apps/web/vite.config.ts` đã đặt `envDir` trỏ về thư mục gốc nên Vite đọc đúng root `.env`. Express (`apps/api/src/config/env.ts`) và mọi file Python (`backend/*.py`) đều nạp root `.env` với `override=True`.

---

## 4. Chạy toàn bộ hệ thống

```bash
pnpm dev:all
```

Khởi động cùng lúc: Postgres (docker) + api `:4000` + web `:5173` + ai-core `:8000`. Ctrl-C để dừng tất cả.

Chạy lẻ nếu cần: `pnpm db:up` · `pnpm --filter api dev` · `pnpm --filter web dev` · `pnpm ai:dev`.

---

## 5. Nạp dữ liệu sản phẩm (bắt buộc trước khi demo)

1. Mở **CRM**: <http://127.0.0.1:5173/products>
2. **Upload Excel** (`Upload Excel`): nạp file sản phẩm. Để đủ 60 sản phẩm, import cả 2 file:
   - `backend/raw_data/gia_dung_0031_0060_anh_nhung.xlsx` (có sẵn)
   - `gia_dung_0001_0030_anh_nhung.xlsx` (file mẫu giai đoạn 1 — đặt vào nếu muốn đủ 60)
3. Bấm **"Đồng bộ sang AI KB"** — AI core đọc lại sản phẩm từ Postgres.
4. Build embeddings ảnh cho nhận diện hình ảnh:

   ```bash
   pnpm ai:reindex
   ```

   Lệnh này tải ảnh sản phẩm từ Express về `backend/data/images/`, dựng lại `chunks.json`, rồi build embeddings Gemini cho **toàn bộ** catalog. **Chạy lại mỗi khi danh mục sản phẩm thay đổi.**

---

## 6. Demo script

**A. Tư vấn text (hiểu viết tắt/không dấu):**
> `shop co noi com toshiba k, loai nao re` → AI hiểu "nồi cơm điện Toshiba loại rẻ" → gợi ý sản phẩm kèm **card có ảnh**, ưu tiên Còn hàng, báo giá sau giảm.

**B. Tư vấn bằng ảnh (khách gửi ảnh):**
> Bấm nút 📎 trong khung chat → chọn ảnh 1 sản phẩm → AI nhận diện và trả về sản phẩm khớp. Gửi ảnh collage/nhiều sản phẩm → AI lịch sự xin ảnh rõ hơn + chuyển tư vấn viên.

**C. Handoff (chuyển người thật):**
> `fix gia dc ko shop` → `PRICE_NEGOTIATION` → HUMAN. `sđt mình 0987654321` → `CUSTOMER_PHONE`. Composer khoá → bấm **Resume AI** mở lại.

**D. Lỗi AI:** tắt ai-core (`:8000`) → chat báo "AI chưa phản hồi" + hội thoại chuyển `PAUSED`.

---

## 7. Cấu trúc thư mục

```txt
FakeFb/
├── apps/
│   ├── web/        # React/Vite — Messenger giả + CRM
│   └── api/        # Express + Prisma — orchestration, chủ Postgres
├── packages/shared/  # type dùng chung (FE ⇄ API)
├── backend/        # Lõi AI Python (FastAPI + LangGraph)
│   ├── ai_server.py        # REST: /health, /v1/chat, /v1/chat/image, /v1/kb/products/sync
│   ├── agent.py            # LangGraph agent (OpenAI + tools)
│   ├── db_kb.py            # Đọc sản phẩm từ Postgres dùng chung
│   ├── reindex_images.py   # Tải ảnh + build embeddings (pnpm ai:reindex)
│   ├── image_search.py     # Nhận diện ảnh (Gemini embeddings + vision rerank)
│   └── product_kb.py, tools.py, system_prompt.txt ...
├── scripts/        # setup.mjs, dev-all.mjs, run-ai.mjs (đa nền tảng)
└── docker-compose.yml      # Postgres 16
```

---

## 8. Xử lý sự cố (Troubleshooting)

- **Chat không phản hồi / luôn handoff `AI_SERVER_ERROR`**: ai-core `:8000` chưa chạy, hoặc `AI_API_KEY` trong root `.env` không khớp giữa phần Express và AI (cùng trường, cùng file), hoặc `OPENAI_API_KEY` sai/hết hạn. Kiểm tra log `[AI]`.
- **Nhận diện ảnh lỗi**: thiếu/sai `GEMINI_API_KEY` trong root `.env`, hoặc chưa chạy `pnpm ai:reindex` sau khi đổi sản phẩm. Nếu gặp `429` khi reindex → tăng `IMAGE_EMBED_THROTTLE_SECONDS` trong root `.env`.
- **AI tư vấn nhầm bộ sản phẩm / thiếu ảnh**: chạy lại `pnpm ai:reindex` (text đọc DB tức thời, nhưng embeddings ảnh cần build lại).
- **Web gọi API bị lỗi kết nối**: kiểm tra `VITE_API_BASE_URL` trong root `.env` dùng `http://localhost:4000/api` (tránh `127.0.0.1` nếu Express chỉ bind IPv6).
- **Postgres không lên**: bật Docker Desktop, rồi `pnpm db:up`.
- **Port bận**: đổi cổng tương ứng (web 5173 / api 4000 / ai 8000 / db 15432).
- **Muốn chạy không cần AI core**: đặt `AI_MODE=mock` trong root `.env` — luồng chat vẫn chạy bằng mock.
- **CORS**: `CORS_ORIGINS` trong root `.env` phải gồm origin của web (vd `http://localhost:5173`).
- **Sau khi gỡ/đổi dependency**: chạy lại `pnpm install` (và `pnpm ai:reindex` nếu liên quan ảnh).

---

## 9. An toàn

`.env` ở thư mục gốc (chứa API key, token) đã nằm trong `.gitignore` — **không commit**. `AI_API_KEY` chỉ tồn tại trong cùng file `.env` (dùng chung cho cả Express và AI core), không bao giờ lộ ra `apps/web`. Frontend không gọi thẳng AI core; mọi request đi qua Express `:4000`.
