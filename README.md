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
- **API keys**: DeepSeek (LLM tư vấn/intent) + Google Gemini (nhận diện ảnh). Điền trong `backend/.env`.

---

## 3. Cài đặt (1 lần)

```bash
pnpm setup
```

Lệnh này tự động: cài JS deps → build `packages/shared` → tạo `.env` từ `.env.example` (nếu thiếu) → bật Postgres (docker) → `prisma generate` + `migrate deploy` + seed → tạo `backend/.venv` + `pip install`.

Sau đó **kiểm tra key** trong `backend/.env`:

```env
DEEPSEEK_API_KEY=...        # bắt buộc cho tư vấn text
GEMINI_API_KEY=...          # bắt buộc cho nhận diện ảnh
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/fakebook_ai?schema=public
AI_API_KEY=dev-shared-key   # PHẢI trùng apps/api/.env
```

> `apps/api/.env` đã đặt `AI_MODE=live`, `AI_BASE_URL=http://localhost:8000`, `AI_API_KEY=dev-shared-key`. Hai giá trị `AI_API_KEY` ở 2 file phải khớp nhau.

---

## 4. Chạy toàn bộ hệ thống

```bash
pnpm dev:all
```

Khởi động cùng lúc: Postgres (docker) + api `:4000` + web `:5173` + ai-core `:8000`. Ctrl-C để dừng tất cả.

Chạy lẻ nếu cần: `pnpm db:up` · `pnpm --filter api dev` · `pnpm --filter web dev` · `pnpm ai:dev`.

---

## 5. Nạp dữ liệu sản phẩm (bắt buộc trước khi demo)

1. Mở **CRM**: <http://localhost:5173/products>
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
│   ├── agent.py            # LangGraph agent (DeepSeek + tools)
│   ├── db_kb.py            # Đọc sản phẩm từ Postgres dùng chung
│   ├── reindex_images.py   # Tải ảnh + build embeddings (pnpm ai:reindex)
│   ├── image_search.py     # Nhận diện ảnh (Gemini embeddings + vision rerank)
│   └── product_kb.py, tools.py, system_prompt.txt ...
├── scripts/        # setup.mjs, dev-all.mjs, run-ai.mjs (đa nền tảng)
└── docker-compose.yml      # Postgres 16
```

---

## 8. Xử lý sự cố (Troubleshooting)

- **Chat không phản hồi / luôn handoff `AI_SERVER_ERROR`**: ai-core `:8000` chưa chạy, hoặc `AI_API_KEY` 2 file không khớp, hoặc `DEEPSEEK_API_KEY` sai. Kiểm tra log `[AI]`.
- **Nhận diện ảnh lỗi**: thiếu/sai `GEMINI_API_KEY`, hoặc chưa chạy `pnpm ai:reindex` sau khi đổi sản phẩm. Nếu gặp `429` khi reindex → tăng `IMAGE_EMBED_THROTTLE_SECONDS` trong `backend/.env`.
- **AI tư vấn nhầm bộ sản phẩm / thiếu ảnh**: chạy lại `pnpm ai:reindex` (text đọc DB tức thời, nhưng embeddings ảnh cần build lại).
- **Postgres không lên**: bật Docker Desktop, rồi `pnpm db:up`.
- **Port bận**: đổi cổng tương ứng (web 5173 / api 4000 / ai 8000 / db 5432).
- **Muốn chạy không cần AI core**: đặt `AI_MODE=mock` trong `apps/api/.env` — luồng chat vẫn chạy bằng mock.
- **CORS**: `CORS_ORIGINS` trong `backend/.env` phải gồm `http://localhost:5173`.
- **Sau khi gỡ/đổi dependency**: chạy lại `pnpm install` (và `pnpm ai:reindex` nếu liên quan ảnh).

---

## 9. An toàn

`.env` (chứa API key, token) đã nằm trong `.gitignore` — **không commit**. `AI_API_KEY` chỉ tồn tại ở `apps/api` và `backend`, không bao giờ lộ ra `apps/web`. Frontend không gọi thẳng AI core; mọi request đi qua Express `:4000`.
