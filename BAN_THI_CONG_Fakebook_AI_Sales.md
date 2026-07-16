# BẢN THI CÔNG — Fakebook AI Sales (Product CRM + Fake Messenger + AI Gateway)

> **Vibecode Kit v6.0** · Vai trò: Chủ thầu (thiết kế) → Thợ thi công (Claude Code).
> Tài liệu này là **Blueprint + Task Graph + TIPs**. Ranh giới AI Server nằm ở file riêng:
> **`AI_INTEGRATION_CONTRACT.md`** (đưa thẳng cho bạn làm AI).

---

## 0. TÓM TẮT ĐIỀU HÀNH

Xây MVP mô phỏng một shop bán **đồ gia dụng** trên Facebook Messenger giả lập, **không phụ thuộc Meta API**. Hệ thống gồm 2 phần do **đội của bạn** làm, cộng 1 phần do **bạn làm AI** làm riêng:

1. **Product CRM / Knowledge Base** — upload file Excel (mẫu `gia_dung_0001_0030_anh_nhung.xlsx`) → bóc tách 30 sản phẩm **kèm ảnh** → lưu CRM → xem/tìm/lọc → đẩy sang AI làm KB.
2. **Fake Facebook Chat** — UI giống Messenger → khách nhắn → Backend gọi AI Server qua `AI_BASE_URL` → AI tư vấn / handoff.
3. **AI Server** (người khác làm) — tuân theo `AI_INTEGRATION_CONTRACT.md`.

### Điều chỉnh quan trọng so với bản nháp ban đầu

| # | Bản nháp nói | Thực tế / Quyết định mới | Ảnh hưởng |
|---|---|---|---|
| 1 | `imageUrl: null`, ảnh là URL text | File Excel chứa **30 ảnh nhúng (embedded JPEG)** neo vào **cột C**, 1 ảnh/1 dòng (GDU0001→GDU0030). | Import **bắt buộc** bóc ảnh nhúng → lưu file → sinh URL. Đây là **TIP-003**, phần khó nhất. |
| 2 | Chỉ gọi AI Server thật | Thêm **AI_MODE = `mock` \| `live`**. Mock chạy ngay không cần server của bạn AI. | Đội bạn build & demo song song, không bị chặn chờ AI. |
| 3 | Backend "Express hoặc NestJS" | Chốt **Express + TypeScript** (gọn, nhanh cho MVP). | Bớt ceremony. |
| 4 | DB PostgreSQL tay | **Prisma + PostgreSQL qua docker-compose** (1 lệnh lên DB). | Khỏi cài Postgres thủ công. |

---

## 1. MỤC LỤC

1. Tóm tắt điều hành
2. Mục lục
3. Phạm vi & Nguyên tắc bất biến
4. Kiến trúc tổng quan (ranh giới 2 đội)
5. Tech Stack & Cấu trúc repo
6. Design System — Fakebook UI
7. Mô hình dữ liệu (Prisma)
8. Pipeline Import Excel (bóc ảnh nhúng) — **trọng tâm**
9. API nội bộ (web ⇄ api)
10. AI Gateway & Mock Mode
11. Quy tắc Handoff
12. Dashboard Logging
13. Biến môi trường
14. RRI — Requirements Matrix (REQ-IDs)
15. Task Graph (sơ đồ phụ thuộc)
16. Các TIP (TIP-001 → TIP-012)
17. Acceptance Criteria & Demo Script
18. Không bao gồm (Exclusions) & Roadmap
19. Cách phát lệnh cho Thợ

---

## 3. PHẠM VI & NGUYÊN TẮC BẤT BIẾN

**Trong phạm vi (MVP):** CRM upload + extract + view/search/filter + sync KB; Fake Messenger 3 cột; AI Gateway (mock + live); handoff; dashboard log cơ bản; seed dữ liệu demo.

**Nguyên tắc bất biến — Thợ KHÔNG được vi phạm:**

1. **Frontend KHÔNG gọi thẳng AI Server.** Web chỉ gọi `api`. `api` mới gọi AI qua `AI_BASE_URL`.
2. **AI key chỉ nằm ở backend.** Không bao giờ lộ `AI_API_KEY`/`AI_BASE_URL` ra frontend.
3. **Một nguồn sự thật cho ranh giới AI** = `AI_INTEGRATION_CONTRACT.md`. Mọi field/endpoint AI lấy từ đó, không tự chế.
4. **Envelope thống nhất** cho mọi API nội bộ: `{ "success": boolean, "data"?: ..., "error"?: { "code", "message" } }`.
5. **Idempotent import**: upload lại cùng file → upsert theo `productCode`, không nhân bản.
6. **Không bịa**: AI rule "không nói còn hàng nếu `status != 'Còn hàng'`" — backend phải gửi `status` nguyên văn cho AI.
7. **Type-safe xuyên suốt**: dùng `packages/shared` cho type dùng chung (request/response chat, product DTO).

---

## 4. KIẾN TRÚC TỔNG QUAN

```txt
                          ┌──────────── ĐỘI CỦA BẠN ────────────┐
  Khách (giả lập)         │                                     │
        │                 │   apps/web (React)                  │
        ▼                 │      │  axios → VITE_API_BASE_URL    │
  Fake Messenger U  ──────┼──►   ▼                              │
                          │   apps/api (Express + Prisma)       │
                          │      ├── products  (CRM + Import)    │
                          │      ├── conversations / chat        │
                          │      ├── ai-gateway  (mock | live) ──┼──► AI_BASE_URL
                          │      ├── logs                        │        │
                          │      └── /static/products/*.jpeg     │        │
                          │            (ảnh bóc từ Excel)        │   ┌────┴──────────────┐
                          │   PostgreSQL (docker)                │   │  BẠN LÀM AI       │
                          └──────────────────────────────────────┘   │  Agent + RAG +    │
                                                                      │  Guardrails +     │
                                                                      │  Handoff decision │
                                                                      │  (xem CONTRACT)   │
                                                                      └───────────────────┘
```

**Ranh giới rõ ràng:** đội bạn sở hữu mọi thứ bên trái + hợp đồng. Bạn AI chỉ cần dựng 3 endpoint trong `AI_INTEGRATION_CONTRACT.md`. Trong lúc bạn AI chưa xong, đặt `AI_MODE=mock` để chạy đủ luồng.

---

## 5. TECH STACK & CẤU TRÚC REPO

### Stack
- **Web**: React + Vite + TypeScript + TailwindCSS + Zustand (UI state) + TanStack Query (server state) + Axios.
- **API**: Node.js + Express + TypeScript + Prisma ORM + PostgreSQL. **Multer** (upload) + **ExcelJS** (parse Excel + **bóc ảnh nhúng**) + **Zod** (validate) + **pino** (log).
- **Shared**: `packages/shared` — TypeScript types dùng chung.
- **Hạ tầng dev**: `docker-compose.yml` chạy Postgres; pnpm workspace.

> Lý do **ExcelJS** thay vì `xlsx`/SheetJS: SheetJS bản free **không** đọc ảnh nhúng. ExcelJS có `worksheet.getImages()` + `workbook.getImage(id)` trả buffer ảnh — bắt buộc cho TIP-003.

### Cấu trúc repo (pnpm workspace)
```txt
fakebook-ai-sales/
├── package.json                # root scripts (dev/build)
├── pnpm-workspace.yaml
├── docker-compose.yml          # postgres:16
├── .env.example
├── packages/
│   └── shared/
│       └── src/index.ts        # ProductDTO, ChatRequest, ChatResponse, Enums…
└── apps/
    ├── api/
    │   ├── prisma/
    │   │   ├── schema.prisma
    │   │   └── seed.ts          # seed sản phẩm mẫu + 3 hội thoại demo
    │   ├── storage/products/    # ảnh bóc ra (gitignore)
    │   └── src/
    │       ├── index.ts         # bootstrap express, static, routes
    │       ├── config/env.ts    # đọc + validate env (zod)
    │       ├── lib/prisma.ts
    │       ├── lib/response.ts  # ok()/fail() envelope
    │       └── modules/
    │           ├── products/    # routes, controller, service, excel-importer.ts
    │           ├── conversations/
    │           ├── chat/        # send-message orchestration
    │           ├── ai-gateway/  # client.ts, mock.ts, index.ts (chọn theo AI_MODE)
    │           └── logs/
    └── web/
        └── src/
            ├── main.tsx, App.tsx, router.tsx
            ├── lib/api.ts       # axios instance + typed calls
            ├── store/           # zustand: chatStore, crmStore
            ├── styles/tokens.css
            ├── pages/  ProductsPage.tsx · ChatDemoPage.tsx · LogsPage.tsx
            └── components/
                ├── common/  AppShell, StatusBadge, EmptyState, Spinner
                ├── crm/     UploadButton, ProductTable, ProductRow, FilterBar, ProductDrawer, SyncButton
                └── chat/    ConversationList, ConversationItem, ChatWindow, MessageBubble,
                             ProductCardInChat, Composer, CustomerInfoPanel, AiDebugPanel, TypingDots
```

---

## 6. DESIGN SYSTEM — FAKEBOOK UI

Mục tiêu thẩm mỹ: **trông giống Facebook Messenger** để demo cho dễ nhận. (Đây là trường hợp hiếm khi ta CỐ Ý làm giống một sản phẩm có sẵn — không cần "sáng tạo phong cách riêng".)

### 6.1 Design tokens → `styles/tokens.css` (CSS variables) + map vào Tailwind theme

```css
:root{
  /* Brand & messaging */
  --fb-blue:        #1877F2;   /* nút chính, link, brand                */
  --fb-blue-msg:    #0084FF;   /* bong bóng tin của KHÁCH (gửi đi)      */
  --fb-bubble-ai:   #E4E6EB;   /* bong bóng AI/người (nhận về)          */
  /* Surfaces */
  --fb-bg:          #F0F2F5;   /* nền app                                */
  --fb-card:        #FFFFFF;
  --fb-hover:       #F2F2F2;
  --fb-border:      #CED0D4;
  /* Text */
  --fb-text:        #050505;
  --fb-text-muted:  #65676B;
  --fb-text-onblue: #FFFFFF;
  /* Status */
  --fb-online:      #31A24C;   /* online / Còn hàng                      */
  --fb-bot:         #1877F2;   /* badge BOT                              */
  --fb-human:       #FA383E;   /* badge HUMAN / cần hỗ trợ               */
  --fb-paused:      #F7B928;   /* badge PAUSED                           */
  /* Radius / shadow */
  --r-bubble: 18px;  --r-card: 8px;  --r-pill: 999px;
  --shadow-card: 0 1px 2px rgba(0,0,0,.1);
}
```

### 6.2 Typography
- Font stack (giống FB): `-apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`.
- Kích thước: tin nhắn **15px**, meta/thời gian **13px** muted, tiêu đề panel **17px/600**, tên khách trong list **15px/600**.
- Trọng số: 400 (body), 500/600 (tên, nút, tiêu đề).

### 6.3 Layout 3 cột — trang `/chat-demo`
```txt
┌── Sidebar (360px) ──┬──────── Chat Window (fluid) ────────┬── Right Panel (320px) ──┐
│ "Đoàn chat" + search│ Header: tên Page + avatar           │ Tab: [Thông tin][AI]    │
│ ─────────────────── │ ─────────────────────────────────── │ ─────────────────────── │
│ ConversationItem ×N │ Message bubbles (scroll)            │ Customer Info:          │
│  • avatar           │  • KHÁCH: phải, nền --fb-blue-msg    │   tên, fake FB ID,      │
│  • tên (600)        │  • AI:    trái, nền --fb-bubble-ai   │   status badge, tags,   │
│  • last message     │  • SYSTEM: giữa, 13px muted          │   handoff reason        │
│  • status badge     │  • ProductCardInChat (nếu có)        │ AI Debug:               │
│  • time             │ ─────────────────────────────────── │   confidence, latency,  │
│                     │ Composer: input + nút gửi           │   retrieved products,   │
│                     │ (disabled khi status=HUMAN, có hint) │   tokens, intent        │
└─────────────────────┴─────────────────────────────────────┴─────────────────────────┘
```
**Responsive:** `<1024px` ẩn Right Panel (mở bằng nút "ⓘ"); `<768px` chỉ hiện 1 cột, có nút back từ Chat về Sidebar.

### 6.4 Component spec (chốt hành vi)
- **ConversationItem**: avatar tròn 48px; tên đậm; last message 1 dòng truncate; **StatusBadge** góc phải; thời gian 13px muted; nền hover `--fb-hover`; item đang chọn nền `#E7F3FF`.
- **MessageBubble**: bo `--r-bubble`; KHÁCH nền `--fb-blue-msg` chữ trắng, canh phải; AI nền `--fb-bubble-ai` chữ `--fb-text`, canh trái; SYSTEM canh giữa 13px muted (vd: *"Cuộc trò chuyện đã chuyển cho tư vấn viên"*). Nhóm bubble liền nhau bo góc mềm.
- **ProductCardInChat** (khi AI trả `retrievedProducts`): ảnh (dùng `imageUrl` đã bóc) + tên 2 dòng + giá gốc gạch ngang nếu có giảm + **finalPrice** đậm + chip trạng thái màu `--fb-online` nếu "Còn hàng" + nút "Xem chi tiết" (mở drawer CRM theo `productCode`).
- **Composer**: textarea auto-grow; Enter gửi, Shift+Enter xuống dòng; khi `conversation.status === 'HUMAN'` → disable + dòng hint *"Bot đã tạm dừng. Bấm 'Resume AI' để bật lại."* + nút **Resume AI**.
- **TypingDots**: 3 chấm nhấp nháy khi đang chờ AI phản hồi.
- **StatusBadge**: `BOT`=xanh `--fb-bot`, `HUMAN`=đỏ `--fb-human` (kèm chữ "Cần hỗ trợ"), `PAUSED`=vàng `--fb-paused`.

### 6.5 Trang CRM `/products` (công cụ admin, vẫn theo tông Fakebook)
```txt
┌───────────────────────────────────────────────────────────────────┐
│ Product CRM            [ Upload Excel ]  [ Đồng bộ sang AI KB ]    │
├───────────────────────────────────────────────────────────────────┤
│ 🔎 Tìm tên/mã…   Lọc: Thương hiệu ▾  Trạng thái ▾  Nguồn ▾   Sort ▾│
├───────────────────────────────────────────────────────────────────┤
│ Ảnh | Mã | Tên | Giá gốc | Giảm | Giá sau | SL | Trạng thái | TH   │  ← bảng
│ 🖼  GDU0001  Nồi cơm Cuckoo…  4.390.000  -12%  3.863.200  23  Còn… │
│ …                                                                 │
└───────────────────────────────────────────────────────────────────┘
   click dòng → ProductDrawer (phải): ảnh lớn, tên, giá, mô tả, thông số,
   tồn kho, bảo hành, URL nguồn, và khối "Nội dung sẽ đưa vào AI KB" (preview).
```
- **ProductTable**: thumbnail 40px (ảnh đã bóc), giá format `vi-VN` (`4.390.000đ`), giảm % chip, giá-sau-giảm đậm, badge trạng thái màu `--fb-online`.
- **UploadButton**: chọn `.xlsx` → progress → toast kết quả `{imported, updated, failed}` + nếu `failed>0` mở panel lỗi theo dòng.
- **ProductDrawer**: hiển thị **đúng định dạng document AI** (xem §8.4) trong khối "Nội dung sẽ đưa vào AI KB" để bạn xem trước cái AI sẽ nhận.

---

## 7. MÔ HÌNH DỮ LIỆU (Prisma)

`apps/api/prisma/schema.prisma`:

```prisma
datasource db { provider = "postgresql"; url = env("DATABASE_URL") }
generator client { provider = "prisma-client-js" }

model Product {
  id              String   @id @default(uuid())
  productCode     String   @unique @map("product_code")
  name            String
  imageUrl        String?  @map("image_url")      // /static/products/GDU0001.jpeg
  imageSource     String?  @map("image_source")   // EMBEDDED | URL | NONE
  quantity        Int      @default(0)
  status          String?                          // giữ nguyên văn "Còn hàng"
  description     String?
  price           Decimal? @db.Decimal(15,2)
  discountPercent Decimal? @map("discount_percent") @db.Decimal(5,2)
  finalPrice      Decimal? @map("final_price")     @db.Decimal(15,2)
  brand           String?
  warranty        String?
  dimensions      String?
  color           String?
  source          String?
  productUrl      String?  @map("product_url")
  rawData         Json?    @map("raw_data")        // toàn bộ cell gốc, để debug
  createdAt       DateTime @default(now()) @map("created_at")
  updatedAt       DateTime @updatedAt   @map("updated_at")
  @@map("products")
}

model Conversation {
  id           String    @id @default(uuid())
  fakeUserId   String?   @map("fake_user_id")
  customerName String?   @map("customer_name")
  status       String    @default("BOT")          // BOT | HUMAN | PAUSED
  lastMessage  String?   @map("last_message")
  handoffReason String?  @map("handoff_reason")
  messages     Message[]
  aiLogs       AiLog[]
  createdAt    DateTime  @default(now()) @map("created_at")
  updatedAt    DateTime  @updatedAt      @map("updated_at")
  @@map("conversations")
}

model Message {
  id             String   @id @default(uuid())
  conversationId String   @map("conversation_id")
  conversation   Conversation @relation(fields: [conversationId], references: [id])
  senderType     String   @map("sender_type")     // CUSTOMER | AI | HUMAN | SYSTEM
  content        String
  messageType    String   @default("text") @map("message_type") // text | product_cards
  metadata       Json?                              // { products: [...] } cho product_cards
  createdAt      DateTime @default(now()) @map("created_at")
  @@map("messages")
}

model AiLog {
  id              String   @id @default(uuid())
  conversationId  String   @map("conversation_id")
  conversation    Conversation @relation(fields: [conversationId], references: [id])
  userMessage     String?  @map("user_message")
  aiResponse      String?  @map("ai_response")
  confidence      Decimal? @db.Decimal(5,2)
  handoff         Boolean  @default(false)
  handoffReason   String?  @map("handoff_reason")
  retrievedProducts Json?  @map("retrieved_products")
  rawRequest      Json?    @map("raw_request")
  rawResponse     Json?    @map("raw_response")
  latencyMs       Int?     @map("latency_ms")
  errorCode       String?  @map("error_code")      // null nếu ok; AI_SERVER_ERROR…
  createdAt       DateTime @default(now()) @map("created_at")
  @@map("ai_logs")
}
```

---

## 8. PIPELINE IMPORT EXCEL — **TRỌNG TÂM** (`excel-importer.ts`)

### 8.1 Mapping cột (header tiếng Việt → field DB)
Match **tolerant**: chuẩn hoá header bằng `lowercase + bỏ dấu + trim + gộp khoảng trắng` rồi tra bảng. Nhờ vậy "Giảm giá (%)", "giam gia (%)", "Giảm  giá(%)" đều khớp.

| Header gốc (Excel) | Khoá chuẩn hoá | Field DB | Kiểu | Ghi chú |
|---|---|---|---|---|
| Mã sản phẩm | `ma san pham` | `productCode` | string | **bắt buộc**, unique |
| Tên sản phẩm | `ten san pham` | `name` | string | **bắt buộc** |
| Hình ảnh | `hinh anh` | (ảnh nhúng) | — | **KHÔNG** đọc text cell; lấy từ drawing (§8.3) |
| Số lượng | `so luong` | `quantity` | int | default 0 |
| Trạng thái | `trang thai` | `status` | string | giữ nguyên văn |
| Mô tả | `mo ta` | `description` | string | |
| Giá | `gia` | `price` | decimal | parse số, bỏ ký tự `.,đ ` |
| Giảm giá (%) | `giam gia` | `discountPercent` | decimal | default 0, kẹp 0–100 |
| Thương hiệu | `thuong hieu` | `brand` | string | |
| Hạn bảo hành | `han bao hanh` | `warranty` | string | |
| Kích thước | `kich thuoc` | `dimensions` | string | |
| Màu sắc | `mau sac` | `color` | string | |
| Nguồn | `nguon` | `source` | string | |
| URL sản phẩm | `url san pham` | `productUrl` | string | |

### 8.2 Tính `finalPrice`
```
finalPrice = round( price * (1 - discountPercent/100) )   // làm tròn về đồng (số nguyên VND)
ví dụ: 4.390.000 * (1 - 0.12) = 3.863.200
nếu price null → finalPrice null
```

### 8.3 Bóc ảnh nhúng (phần dễ sai nhất — đọc kỹ)
**Sự thật về file mẫu** (đã kiểm chứng): 30 ảnh JPEG nhúng, **neo vào cột C (index 2)**, dòng (0-indexed) 1→30 ⇒ sheet row 2→31 ⇒ GDU0001→GDU0030. 1 ảnh / 1 dòng.

Thuật toán (ExcelJS):
```
1. workbook.xlsx.load(buffer)
2. ws.getImages() → mảng { imageId, range:{ tl:{ nativeRow, nativeCol }, br:{...} } }
   - nativeRow là 0-based; nativeRow=1 nghĩa là dòng sheet thứ 2 = dòng dữ liệu đầu = GDU0001.
3. Với mỗi image:
     a. img = workbook.getImage(imageId) → { buffer, extension }  (extension: 'jpeg'|'png')
     b. rowSheet  = range.tl.nativeRow + 1        // về 1-based sheet row
     c. productCode = giá trị cell (rowSheet, cột A) đã đọc ở bước map dữ liệu
     d. (tuỳ chọn) chỉ nhận ảnh có range.tl.nativeCol == 2 (cột C) để chắc chắn đúng cột Hình ảnh
     e. lưu buffer → storage/products/{productCode}.{extension}
     f. set product.imageUrl   = `/static/products/${productCode}.${extension}`
        set product.imageSource = 'EMBEDDED'
4. Dòng không có ảnh nhúng:
     - nếu cell "Hình ảnh" là URL hợp lệ → imageUrl = URL đó, imageSource='URL'
     - ngược lại imageUrl=null, imageSource='NONE'
```
**Lưu ý triển khai bắt buộc:**
- `storage/products/` phải nằm trong `.gitignore`. Tạo thư mục nếu chưa có.
- Express serve tĩnh: `app.use('/static', express.static(path.join(__dirname,'../storage')))`.
- URL gửi sang AI là **tuyệt đối**: `PUBLIC_BASE_URL + imageUrl` (xem §10 sync).
- **Idempotent**: ghi đè file ảnh khi re-import cùng `productCode`.

### 8.4 Định dạng "AI document" cho 1 sản phẩm (preview ở Drawer + dùng khi sync)
```txt
Mã sản phẩm: GDU0001
Tên sản phẩm: Nồi cơm điện Cuckoo 6.3 lít CR-3521S/CR-3521/BKSTVNCV
Thương hiệu: Cuckoo
Giá gốc: 4.390.000đ
Giảm giá: 12%
Giá sau giảm: 3.863.200đ
Tình trạng: Còn hàng
Số lượng: 23
Mô tả: Nồi cơm điện Cuckoo 6.3 lít … nấu đủ cơm cho tối đa 15 người…
Bảo hành: 24 tháng theo chính sách Hãng
Kích thước: 47cm x 40cm x 32cm (Dài x Rộng x Cao)
Màu sắc: Không công bố
Nguồn: META.vn
URL: https://meta.vn/noi-com-dien-cuckoo-cr-3521s-6-3-lit-p31075
```

### 8.5 Validate + kết quả import
- Bỏ qua dòng thiếu `productCode` hoặc `name` → cho vào `errors[]`.
- `upsert` theo `productCode` (có → `updated`, chưa có → `imported`).
- Lưu toàn bộ cell gốc vào `rawData` để debug.
- Response:
```json
{ "success": true, "data": {
  "totalRows": 30, "imported": 30, "updated": 0, "failed": 0,
  "imagesExtracted": 30, "errors": []
}}
```

---

## 9. API NỘI BỘ (web ⇄ api) — envelope `{success,data,error}`

### Products
| Method | Path | Mô tả |
|---|---|---|
| POST | `/api/products/import` | multipart `file=.xlsx` → import + bóc ảnh. Trả §8.5 |
| GET | `/api/products` | query: `page,limit,search,brand,status,source,sort` (sort: `price_asc\|price_desc\|qty_asc\|qty_desc`). Trả list + `pagination` |
| GET | `/api/products/:id` | chi tiết 1 sản phẩm |
| DELETE | `/api/products/:id` | xoá |
| POST | `/api/products/sync-to-ai` | gom sản phẩm → gọi AI `/v1/kb/products/sync`. Trả số `received/indexed/failed` |

Ví dụ item trả về (`GET /api/products`):
```json
{ "id":"…","productCode":"GDU0001","name":"Nồi cơm điện Cuckoo 6.3 lít CR-3521S",
  "imageUrl":"/static/products/GDU0001.jpeg","imageSource":"EMBEDDED",
  "quantity":23,"status":"Còn hàng","price":4390000,"discountPercent":12,
  "finalPrice":3863200,"brand":"Cuckoo","warranty":"24 tháng theo chính sách Hãng",
  "dimensions":"47cm x 40cm x 32cm","color":"Không công bố","source":"META.vn",
  "productUrl":"https://meta.vn/…" }
```

### Conversations & Chat
| Method | Path | Mô tả |
|---|---|---|
| POST | `/api/conversations` | body `{customerName}` → tạo, status `BOT` |
| GET | `/api/conversations` | list (kèm last message, status) |
| GET | `/api/conversations/:id/messages` | lịch sử tin |
| POST | `/api/chat/send` | body `{conversationId, message}` → orchestration (xem §10). Trả `customerMessage`, `aiMessage`, `products`, `ai{confidence,handoff,handoffReason,latencyMs}` |
| POST | `/api/conversations/:id/handoff` | body `{reason}` → status `HUMAN` |
| POST | `/api/conversations/:id/resume-ai` | status về `BOT` |

### Logs
| Method | Path | Mô tả |
|---|---|---|
| GET | `/api/logs/stats` | tổng hợp hôm nay (§12) |
| GET | `/api/logs` | bảng log có phân trang |

---

## 10. AI GATEWAY & MOCK MODE (`modules/ai-gateway`)

Gateway expose **1 hàm** `chat(payload): Promise<ChatResponseData>` và `syncKb(products)`; chọn implementation theo `AI_MODE`.

### Orchestration của `POST /api/chat/send`
```
1. Lưu message KHÁCH (senderType=CUSTOMER).
2. Nạp conversation. NẾU status === 'HUMAN' → KHÔNG gọi AI, trả tin SYSTEM
   "Tư vấn viên đang hỗ trợ cuộc trò chuyện này." (bot im lặng).
3. NẾU status ∈ {BOT, PAUSED}:
   a. Dựng payload theo AI_INTEGRATION_CONTRACT (conversationHistory = N tin gần nhất, businessRules từ env).
   b. result = aiGateway.chat(payload)   // mock hoặc live
   c. Lưu AiLog (request/response/latency/confidence/handoff/error).
   d. Lưu message AI (senderType=AI, content=result.reply).
      NẾU result.retrievedProducts.length>0 → kèm message_type='product_cards', metadata.products.
   e. NẾU result.handoff === true:
        - conversation.status = 'HUMAN' (hoặc 'PAUSED' nếu handoffReason='AI_SERVER_ERROR')
        - conversation.handoffReason = result.handoffReason
        - thêm message SYSTEM mô tả handoff.
4. Trả envelope cho frontend.
```

### `live` client (`client.ts`)
- `POST {AI_BASE_URL}/v1/chat` header `Authorization: Bearer {AI_API_KEY}`, `Content-Type: application/json`.
- Timeout = `AI_TIMEOUT_MS` (default 15000).
- **Lỗi** (timeout / 5xx / network) → trả synthetic:
```json
{ "reply":"Dạ hệ thống tư vấn đang bận, em đã chuyển cuộc trò chuyện cho nhân viên hỗ trợ ạ.",
  "confidence":0,"handoff":true,"handoffReason":"AI_SERVER_ERROR","retrievedProducts":[] }
```
  và log `errorCode='AI_SERVER_ERROR'`; conversation → `PAUSED`.

### `mock.ts` (chạy không cần server bạn AI — đủ để demo)
Quy tắc mock (deterministic), khớp đúng schema response của CONTRACT:
1. **Phone**: nếu regex `/\b0\d{9}\b/` khớp → `handoff:true, handoffReason:'CUSTOMER_PHONE'`, reply lịch sự, `tags:['Cần chốt đơn']`.
2. **Order intent**: chứa từ khoá `đặt|mua|chốt đơn|lấy hàng|order` → `handoff:true, handoffReason:'ORDER_INTENT'`.
3. **Complaint**: chứa `khiếu nại|lừa|hỏng|tệ|bực` → `handoff:true, handoffReason:'COMPLAINT'`.
4. **Ask human**: chứa `gặp người|nhân viên|tư vấn viên thật` → `handoff:true, handoffReason:'ASK_HUMAN'`.
5. **Product search** (mặc định): tìm DB theo brand/keyword (so khớp `name/brand/description`), lấy tối đa 3 sản phẩm **ưu tiên `status='Còn hàng'`** → reply template liệt kê tên + giá sau giảm, `confidence≈0.9`, `retrievedProducts=[…]`, `handoff:false`.
6. **Không match**: `handoff:true, handoffReason:'OUT_OF_KB', confidence:0.4`, reply xin thêm thông tin.

> Mock đặt trong gateway để khi bật `AI_MODE=live` chỉ đổi 1 biến môi trường, không sửa code orchestration.

---

## 11. QUY TẮC HANDOFF (backend tôn trọng quyết định của AI/CONTRACT)

AI quyết định handoff; **backend chỉ thực thi**. Khi `handoff=true`:
1. Lưu message AI (câu lịch sự).
2. `conversation.status = 'HUMAN'` (riêng `AI_SERVER_ERROR` → `'PAUSED'`).
3. Lưu `handoffReason`; thêm message SYSTEM + tag UI ("Cần sales hỗ trợ").
4. Các tin sau trong hội thoại này **không gọi AI** cho tới khi bấm **Resume AI**.

Enum `handoffReason` (đầy đủ, đồng bộ với CONTRACT): `CUSTOMER_PHONE`, `ORDER_INTENT`, `COMPLAINT`, `LOW_CONFIDENCE`, `OUT_OF_KB`, `ASK_HUMAN`, `PRICE_NEGOTIATION`, `AI_SERVER_ERROR`.

---

## 12. DASHBOARD LOGGING — trang `/logs`

**Stats hôm nay** (`GET /api/logs/stats`): tổng message, message AI xử lý, số handoff, confidence trung bình, latency trung bình, (tokens nếu AI trả debug), số lỗi AI server.

**Bảng log** (`GET /api/logs`): `Time | Customer | Message | AI Reply | Confidence | Handoff | Latency | Error`.

---

## 13. BIẾN MÔI TRƯỜNG (`.env.example`)

```env
# ── apps/api ──
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/fakebook_ai
PORT=4000
PUBLIC_BASE_URL=http://localhost:4000     # build URL tuyệt đối cho ảnh & sync KB
AI_MODE=mock                              # mock | live
AI_BASE_URL=https://your-ai-server.com    # chỉ dùng khi AI_MODE=live
AI_API_KEY=optional_secret_key
AI_TIMEOUT_MS=15000
AI_MIN_CONFIDENCE=0.65
AI_HISTORY_LIMIT=10                        # số tin gửi kèm conversationHistory

# ── apps/web ──
VITE_API_BASE_URL=http://localhost:4000/api
```

---

## 14. RRI — REQUIREMENTS MATRIX

| REQ-ID | Yêu cầu | Ưu tiên | Persona |
|---|---|---|---|
| REQ-001 | Upload `.xlsx`, parse sheet đầu, map 14 cột tolerant | P0 | End User |
| REQ-002 | **Bóc ảnh nhúng theo dòng, lưu file, sinh imageUrl** | P0 | End User |
| REQ-003 | Tính `finalPrice` từ giá & % giảm | P0 | BA |
| REQ-004 | Import idempotent (upsert theo productCode) | P0 | Developer |
| REQ-005 | Báo cáo import: imported/updated/failed/errors theo dòng | P1 | QA |
| REQ-006 | Bảng sản phẩm: thumbnail, giá format VN, badge trạng thái | P0 | End User |
| REQ-007 | Search (tên/mã) + filter (brand/status/source) + sort (giá/SL) | P1 | End User |
| REQ-008 | Drawer chi tiết + preview "AI document" | P1 | End User |
| REQ-009 | Sync sản phẩm sang AI KB (gửi URL ảnh tuyệt đối) | P0 | Operator |
| REQ-010 | Tạo/list hội thoại giả lập; status BOT/HUMAN/PAUSED | P0 | End User |
| REQ-011 | Gửi tin → backend gọi AI gateway; lưu tin 2 chiều | P0 | End User |
| REQ-012 | Render product cards trong chat khi AI trả sản phẩm | P0 | End User |
| REQ-013 | Handoff: AI quyết định → backend đổi status HUMAN, bot im | P0 | BA |
| REQ-014 | Manual handoff + Resume AI | P1 | Operator |
| REQ-015 | UI Fakebook 3 cột, message bubble đúng style, responsive | P0 | End User |
| REQ-016 | Right panel: customer info + AI debug | P1 | Operator |
| REQ-017 | **AI_MODE mock** chạy đủ luồng không cần AI server | P0 | Developer |
| REQ-018 | **AI_MODE live** gọi CONTRACT; key chỉ ở backend | P0 | Developer |
| REQ-019 | Lỗi AI server → handoff AI_SERVER_ERROR, status PAUSED, thông báo UI | P0 | QA |
| REQ-020 | Dashboard log: stats + bảng log | P1 | Operator |
| REQ-021 | Frontend KHÔNG gọi thẳng AI; mọi call qua /api | P0 | Developer |
| REQ-022 | Envelope `{success,data,error}` nhất quán | P1 | Developer |
| REQ-023 | Type dùng chung qua packages/shared | P2 | Developer |
| REQ-024 | Seed: sản phẩm mẫu + 3 hội thoại demo (BOT/HUMAN/PAUSED) | P1 | QA |
| REQ-025 | docker-compose lên Postgres 1 lệnh | P2 | Operator |

---

## 15. TASK GRAPH

```
PHASE 0 — Nền móng
  TIP-001 Scaffold monorepo + AppShell + env

PHASE 1 — Dữ liệu
  TIP-001 ─► TIP-002 Prisma schema + migrate + seed sản phẩm/hội thoại
            └► TIP-003 ★ Excel Importer (bóc ảnh nhúng) + endpoint import

PHASE 2 — Product CRM
  TIP-002 ─► TIP-004 Products API (list/filter/sort/detail/delete)
            └► TIP-005 CRM UI (upload/table/filter/drawer)
  TIP-004 ─► TIP-006 Sync-to-AI endpoint + nút Sync

PHASE 3 — Fake Messenger + AI
  TIP-002 ─► TIP-007 Conversations/Chat API (send/handoff/resume)
            └► TIP-008 AI Gateway (mock + live + error→handoff)
  TIP-007,008 ─► TIP-009 Fakebook Chat UI (3 cột + product cards + debug panel)

PHASE 4 — Log & Hoàn thiện
  TIP-009 ─► TIP-010 Logs dashboard (stats + bảng)
            └► TIP-011 Demo seed + error/empty states + responsive polish
                     └► TIP-012 VERIFY (QA theo Acceptance Criteria)
```

Thứ tự phát lệnh đề xuất: 001 → 002 → 003 → 004 → 005 → 006 → 007 → 008 → 009 → 010 → 011 → 012.

---

## 16. CÁC TIP

> Mỗi TIP kết thúc bằng **COMPLETION REPORT** theo format chuẩn Vibecode (STATUS / FILES CHANGED / TEST RESULTS / ISSUES / DEVIATIONS / SUGGESTIONS). Không lặp lại format trong từng TIP.

---

### TIP-001 — Scaffold monorepo + AppShell
- **Depends on:** None · **Priority:** P0 · **Module:** foundation
- **Task:** Dựng pnpm workspace `apps/web`, `apps/api`, `packages/shared`. Web: Vite+React+TS+Tailwind+Zustand+TanStack Query+Axios, router 3 trang `/products /chat-demo /logs`, **AppShell** kiểu Fakebook (top bar "Fakebook" + nav). API: Express+TS, `config/env.ts` (zod), `lib/response.ts` (`ok/fail`), `GET /api/health`. `docker-compose.yml` Postgres 16. `.env.example` theo §13. `tokens.css` theo §6.1 + map Tailwind theme.
- **Acceptance:**
  - Given repo mới, When `pnpm i && pnpm dev`, Then web chạy :5173, api chạy :4000, `/api/health` trả `{success:true}`.
  - Given mở `/products`,`/chat-demo`,`/logs`, Then 3 trang render khung, không lỗi console.
  - Given `docker compose up -d`, Then Postgres sẵn sàng theo `DATABASE_URL`.
- **Constraints:** Không cài UI kit nặng; chỉ Tailwind + component tự viết. Không tạo logic nghiệp vụ ở TIP này.

### TIP-002 — Prisma schema + migrate + seed
- **Depends on:** 001 · **Priority:** P0 · **Module:** data
- **Task:** Tạo `schema.prisma` đúng §7 (4 model). `prisma migrate dev`. `seed.ts`: seed **5–8 sản phẩm mẫu** (dùng dữ liệu thật: GDU0001 Cuckoo, GDU0003 Toshiba, GDU0007 Philips, GDU0013 LG, GDU0019 Bosch…) + **3 hội thoại demo**: 1 `BOT`, 1 `HUMAN` (tag "Cần chốt đơn"), 1 `PAUSED`. `lib/prisma.ts` singleton.
- **Acceptance:**
  - Given migrate xong, When mở DB, Then có 4 bảng đúng cột (snake_case).
  - Given `pnpm seed`, Then có ≥5 product + 3 conversation đúng 3 status.
- **Constraints:** Seed không cần ảnh (ảnh đến từ import). Idempotent seed (upsert).

### TIP-003 — ★ Excel Importer (bóc ảnh nhúng) + endpoint import
- **Depends on:** 002 · **Priority:** P0 · **Module:** products · **(TIP khó nhất)**
- **Task:** Viết `excel-importer.ts` dùng **ExcelJS**: (1) map 14 cột tolerant §8.1; (2) **bóc ảnh nhúng** theo §8.3 — `ws.getImages()` + `workbook.getImage(id)`, map `nativeRow→productCode`, lưu `storage/products/{code}.{ext}`, set `imageUrl`/`imageSource`; (3) tính `finalPrice` §8.2; (4) validate + upsert theo `productCode`, lưu `rawData`. Endpoint `POST /api/products/import` (Multer memoryStorage). Serve `/static`. Trả §8.5.
- **Specifications:** Chuẩn hoá header bỏ dấu trước khi map. Parse số: bỏ `.` `,` `đ` khoảng trắng. Kẹp discount 0–100. Idempotent: ghi đè ảnh khi re-import. `storage/` vào `.gitignore`.
- **Acceptance:**
  - Given file mẫu `gia_dung_0001_0030_anh_nhung.xlsx`, When import, Then `imported=30, failed=0, imagesExtracted=30`.
  - Given import xong, When `GET /static/products/GDU0001.jpeg`, Then trả ảnh JPEG hợp lệ (200).
  - Given GDU0001, Then `finalPrice = 3863200` (4.390.000 × 0.88).
  - Given import lần 2 cùng file, Then `updated=30, imported=0`, không nhân bản, ảnh ghi đè.
  - Given dòng thiếu mã/tên, Then dòng đó vào `errors[]`, các dòng khác vẫn import.
- **Constraints:** **Không** dùng SheetJS để đọc ảnh (không hỗ trợ). Không đổi schema. Nếu ExcelJS không lấy được ảnh theo cách trên → **REPORT**, không tự bịa phương án khác mà không báo.

### TIP-004 — Products API (list/filter/sort/detail/delete)
- **Depends on:** 002 · **Priority:** P0 · **Module:** products
- **Task:** `GET /api/products` phân trang + `search`(tên/mã) + filter `brand/status/source` + `sort`(price/qty asc/desc); `GET /api/products/:id`; `DELETE /api/products/:id`. Trả envelope + `pagination{page,limit,total}`.
- **Acceptance:**
  - Given có data, When `?search=Toshiba`, Then chỉ trả sản phẩm Toshiba.
  - Given `?brand=Sharp&sort=price_desc`, Then đúng brand + giảm dần theo giá.
  - Given `?page=2&limit=10`, Then đúng trang + `total` chính xác.
- **Constraints:** Search/filter chạy ở DB (Prisma where), không lọc ở memory.

### TIP-005 — CRM UI (upload/table/filter/drawer)
- **Depends on:** 003,004 · **Priority:** P0 · **Module:** web/crm
- **Task:** `ProductsPage` theo §6.5: **UploadButton** (progress + toast + panel lỗi), **FilterBar** (search + 3 filter + sort), **ProductTable** (thumbnail ảnh đã bóc, giá `vi-VN`, giá-sau-giảm đậm, badge trạng thái), **ProductDrawer** (ảnh lớn + đầy đủ field + khối "Nội dung AI KB" theo §8.4). Dùng TanStack Query.
- **Acceptance:**
  - Given upload file mẫu, When xong, Then bảng hiện 30 dòng **có ảnh thumbnail**, giá định dạng `4.390.000đ`.
  - Given gõ vào ô tìm, Then bảng lọc realtime (debounce).
  - Given click 1 dòng, Then Drawer mở hiện đủ thông tin + preview AI document đúng §8.4.
- **Constraints:** Không gọi thẳng DB; chỉ qua `/api`. Ảnh dùng `VITE_API_BASE_URL` gốc + `imageUrl`.

### TIP-006 — Sync-to-AI endpoint + nút Sync
- **Depends on:** 004 · **Priority:** P0 · **Module:** products + ai-gateway
- **Task:** `POST /api/products/sync-to-ai` gom sản phẩm → gọi `aiGateway.syncKb()` theo CONTRACT `/v1/kb/products/sync` (gửi **URL ảnh tuyệt đối** = `PUBLIC_BASE_URL+imageUrl`). Mock mode trả `{received,indexed,failed}` giả lập. Nút "Đồng bộ sang AI KB" + toast kết quả.
- **Acceptance:**
  - Given có 30 sản phẩm, When bấm Sync (mock), Then nhận `{received:30, indexed:30, failed:0}` + toast.
  - Given live mode, Then request đúng schema CONTRACT, header Bearer, productImageUrl là URL tuyệt đối.
- **Constraints:** Body sync đúng `AI_INTEGRATION_CONTRACT.md` §3.2 — không tự thêm field.

### TIP-007 — Conversations/Chat API
- **Depends on:** 002 · **Priority:** P0 · **Module:** conversations/chat
- **Task:** `POST /api/conversations`, `GET /api/conversations`, `GET /api/conversations/:id/messages`, `POST /api/chat/send` (orchestration §10, gọi `aiGateway.chat`), `POST /:id/handoff`, `POST /:id/resume-ai`. Lưu Message + AiLog đúng §7. Cập nhật `lastMessage`.
- **Acceptance:**
  - Given conversation BOT, When send "có nồi cơm Toshiba không", Then lưu CUSTOMER + AI message, trả `aiMessage` + (mock) `products`.
  - Given status HUMAN, When send, Then KHÔNG gọi AI, trả tin SYSTEM, bot im.
  - Given AI trả handoff, Then status→HUMAN, `handoffReason` lưu, có message SYSTEM.
  - Given resume-ai, Then status→BOT.
- **Constraints:** `conversationHistory` ≤ `AI_HISTORY_LIMIT`. Không gọi AI khi HUMAN.

### TIP-008 — AI Gateway (mock + live + error→handoff)
- **Depends on:** 007 · **Priority:** P0 · **Module:** ai-gateway
- **Task:** `index.ts` chọn impl theo `AI_MODE`. `client.ts` (live) gọi CONTRACT `/v1/chat` + Bearer + timeout `AI_TIMEOUT_MS`; lỗi → synthetic `AI_SERVER_ERROR` handoff + status PAUSED + log. `mock.ts` theo §10 (6 quy tắc). Type request/response trong `packages/shared` đúng CONTRACT.
- **Acceptance:**
  - Given `AI_MODE=mock`, "0987654321 gọi em", Then `handoff:true, reason:CUSTOMER_PHONE`.
  - Given `AI_MODE=mock`, "có quạt đứng không", Then trả ≤3 sản phẩm quạt **ưu tiên Còn hàng**, `handoff:false`.
  - Given `AI_MODE=live` + URL chết, Then trả `AI_SERVER_ERROR` handoff, conversation PAUSED, AiLog.errorCode set.
- **Constraints:** Mock & live cùng **một** interface trả về. Không sửa orchestration khi đổi mode.

### TIP-009 — Fakebook Chat UI (3 cột)
- **Depends on:** 007,008 · **Priority:** P0 · **Module:** web/chat
- **Task:** `ChatDemoPage` 3 cột §6.3–6.4: **ConversationList** + **ConversationItem** (badge status), **ChatWindow** (MessageBubble đúng style KHÁCH/AI/SYSTEM + **ProductCardInChat** + **TypingDots**), **Composer** (Enter gửi, disable khi HUMAN + nút Resume AI), **Right Panel** (CustomerInfo + AiDebugPanel: confidence/latency/retrieved/intent/tokens). Zustand `chatStore`.
- **Acceptance:**
  - Given chọn 1 hội thoại, Then hiện lịch sử tin đúng style 3 loại bubble.
  - Given gửi tin tư vấn, Then thấy TypingDots → bubble AI → product cards (nếu có) với ảnh + giá + nút "Xem chi tiết".
  - Given hội thoại HUMAN, Then Composer disabled + hint + nút Resume AI hoạt động.
  - Given resize <768px, Then chỉ 1 cột + nút back; <1024px ẩn right panel.
- **Constraints:** Mọi call qua `/api`. Không tự gọi AI từ web.

### TIP-010 — Logs dashboard
- **Depends on:** 007 · **Priority:** P1 · **Module:** logs
- **Task:** `GET /api/logs/stats` + `GET /api/logs` (§12). `LogsPage`: thẻ stats + bảng log `Time|Customer|Message|AI Reply|Confidence|Handoff|Latency|Error`.
- **Acceptance:**
  - Given có vài lượt chat, Then stats hiển thị đúng tổng message/handoff/avg confidence/avg latency.
  - Given có lỗi AI, Then cột Error hiện `AI_SERVER_ERROR`.
- **Constraints:** Tính toán ở DB/aggregate, không kéo hết về client.

### TIP-011 — Demo seed + error/empty states + responsive polish
- **Depends on:** 005,009 · **Priority:** P1 · **Module:** polish
- **Task:** Empty states (CRM chưa có sản phẩm → CTA upload; chat chưa chọn → màn hình chờ). Error states (import lỗi, AI lỗi → banner §15 bản nháp gốc: *"AI hiện chưa phản hồi được. Cuộc hội thoại đã chuyển sang trạng thái cần hỗ trợ."*). Toasts. Polish responsive 3 breakpoint.
- **Acceptance:**
  - Given DB rỗng, Then CRM hiện empty state có nút Upload.
  - Given AI lỗi, Then chat hiện banner cảnh báo + conversation PAUSED.
- **Constraints:** Không thêm tính năng ngoài danh sách.

### TIP-012 — VERIFY (QA)
- **Depends on:** tất cả · **Priority:** P0 · **Module:** verify
- **Task:** Chạy QA theo §17. Đối chiếu từng REQ-ID. Báo coverage %, scenario pass/fail, technical health (build/type/lint), issues. Xuất **VERIFY REPORT**.
- **Acceptance:** Build pass; 100% REQ P0 implemented & tested; mọi Demo Script chạy được ở `AI_MODE=mock`.

---

## 17. ACCEPTANCE CRITERIA & DEMO SCRIPT

### Product CRM ✓
- Upload file mẫu → parse **đúng 30 sản phẩm** + **bóc 30 ảnh**.
- Hiển thị đủ thông tin + thumbnail; search/filter/sort chạy; finalPrice đúng; Sync KB OK.

### Chat Demo ✓
- Tạo hội thoại; gửi tin; backend gọi AI gateway; AI trả lời hiển thị; product card render; handoff → HUMAN; bot im; Resume AI bật lại.

### AI Integration ✓
- Có `AI_BASE_URL` + `AI_MODE`; health/sync/chat đúng CONTRACT; có log; timeout → handoff PAUSED.

### Demo Script (chạy được ngay với `AI_MODE=mock`)
1. **Upload**: vào CRM → upload `gia_dung_0001_0030_anh_nhung.xlsx` → 30 sản phẩm + ảnh → bấm Sync KB.
2. **Tư vấn**: vào Chat → "Shop có nồi cơm Toshiba nào không?" → AI gợi ý GDU0003/GDU0004 + product cards.
3. **Handoff**: "Số em là 0987654321, shop gọi tư vấn giúp em." → AI ghi nhận + chuyển **HUMAN — Cần chốt đơn**; Composer khoá; bấm Resume AI để mở lại.

---

## 18. KHÔNG BAO GỒM (Exclusions) & ROADMAP

**Không trong MVP:** đăng nhập/phân quyền admin-sales, gửi ảnh trong chat từ phía người, multi-page inbox, tích hợp Pancake/Facebook/Zalo thật, cost dashboard chi tiết, human-reply mode đầy đủ, image retrieval.

**Roadmap (sau MVP):** Phase 2 — product image trong chat, multi-page inbox, role admin/sales, human reply, AI cost dashboard. Phase 3 — Pancake/Facebook/Zalo/TikTok qua Channel Adapter.

---

## 19. CÁCH PHÁT LỆNH CHO THỢ (Claude Code)

1. Mở Claude Code tại thư mục dự án (rỗng) → dán **TIP Handover Wrapper** + nội dung **TIP-001**.
2. Nhận **COMPLETION REPORT** → Chủ thầu QC → "APPROVED" → phát TIP tiếp theo theo thứ tự §15.
3. Khi tới ranh giới AI: đưa **`AI_INTEGRATION_CONTRACT.md`** cho bạn làm AI; đội bạn cứ chạy `AI_MODE=mock`; khi server bạn AI sẵn sàng, đổi `AI_MODE=live` + điền `AI_BASE_URL`/`AI_API_KEY` là tích hợp.

> **Một nguồn sự thật cho phần AI = `AI_INTEGRATION_CONTRACT.md`.** Mọi field/endpoint AI tra ở đó.
