# VERIFY REPORT — Fakebook AI Sales

> Vai trò: **Chủ thầu** nghiệm thu code do bên thi công bàn giao (Vibecode Kit · Step 7 VERIFY).
> Phạm vi soát: toàn bộ `apps/api`, `apps/web`, `packages/shared`, prisma, config, đối chiếu với `BAN_THI_CONG_Fakebook_AI_Sales.md` + `AI_INTEGRATION_CONTRACT.md`.
> Ngày: 2026-06-25.

---

## 0. KẾT LUẬN NHANH

**Tổng đánh giá: TỐT — MVP gần như hoàn chỉnh, chạy được demo ở `AI_MODE=mock`.** Bên thi công đã làm đúng kiến trúc, đúng envelope, đúng pipeline bóc ảnh nhúng (30/30 ảnh đã có trong `storage/products`), UI bám sát design system, và còn **chủ động thêm fallback** cho việc bóc ảnh + endpoint `/last-log` cho debug panel. Đây là điểm cộng.

**KHÔNG có lỗi P0 chặn demo** (với input có dấu). Nhưng có **3 lỗi P1** nên sửa trước khi nghiệm thu chính thức, **4 lỗi P2** và một số điểm P3.

| Mức | Số lượng | Ảnh hưởng |
|---|---|---|
| P0 (chặn) | 0 | — |
| P1 (nên sửa ngay) | 3 | Sai logic ưu tiên hàng / sai màu badge / build fresh-clone fail |
| P2 (nên sửa) | 4 | Robustness chat / script build / live-mode card / trạng thái PAUSED |
| P3 (polish) | 6 | Dead code, breakpoint, label, vị trí type… |

> **Lưu ý kiểm thử:** Không chạy được `pnpm build`/`tsc` **trong sandbox này** vì cây `node_modules` (pnpm symlink) được tạo trên Windows nên symlink lỗi I/O khi mount sang Linux — **đây là giới hạn môi trường, KHÔNG phải lỗi dự án**. Bằng chứng dự án từng build thành công: đã có sẵn `apps/api/dist`, `apps/web/dist`, `packages/shared/dist`. Đã typecheck riêng `packages/shared` bằng compiler trong store → **sạch (exit 0)**. Phần `api`/`web` cần build trên máy Windows của bạn để xác nhận type cuối cùng (đọc tĩnh không thấy lỗi type rõ ràng).

---

## 1. LỖI P1 — NÊN SỬA TRƯỚC KHI NGHIỆM THU

### P1-1 · Mock xếp hàng **HẾT HÀNG lên trước** (ngược yêu cầu "ưu tiên Còn hàng")
- **File:** `apps/api/src/modules/ai-gateway/mock.ts` (dòng ~88).
- **Hiện trạng:**
  ```ts
  orderBy: [{ status: 'desc' }, { createdAt: 'desc' }]
  ```
  Sắp theo chuỗi `status` giảm dần: `"Hết hàng"` (H) > `"Còn hàng"` (C) → sản phẩm **Hết hàng đứng trước**, rồi `.slice(0,3)` lấy nhầm hàng hết trước. Trái với Blueprint §10.5, Contract §8.10 và REQ ("ưu tiên `status='Còn hàng'`").
- **Tác động:** Khi khách hỏi tư vấn, bot có thể đẩy lên đúng các sản phẩm đang **hết hàng** (vd lò vi sóng LG GDU0013 trong seed) thay vì hàng còn.
- **Cách sửa (sắp xếp ở JS sau khi lọc — mock đã load hết vào RAM):**
  ```ts
  const inStock = (p: { status: string | null }) => (p.status === 'Còn hàng' ? 0 : 1);
  matchedProducts.sort((a, b) => inStock(a) - inStock(b)); // Còn hàng lên đầu
  const finalProducts = matchedProducts.slice(0, 3).map(/* ... */);
  ```
  (Có thể bỏ `{ status: 'desc' }` trong `orderBy`.)

### P1-2 · Badge trạng thái hội thoại **không đúng màu** (BOT/HUMAN/PAUSED đều xám)
- **File:** `apps/web/src/components/common/StatusBadge.tsx` — dùng chung cho **cả** trạng thái sản phẩm ("Còn hàng") **và** trạng thái hội thoại (BOT/HUMAN/PAUSED). Component chỉ xử lý `status === 'Còn hàng'`; mọi giá trị khác → pill **xám** hiện chữ thô `"BOT"/"HUMAN"/"PAUSED"`.
- **Nơi bị ảnh hưởng:** `ConversationList.tsx`, `ChatWindow.tsx` (header), `CustomerInfoPanel.tsx`.
- **Tác động:** Sai Design System §6.4 (BOT=xanh, HUMAN=đỏ kèm "Cần hỗ trợ", PAUSED=vàng). Các token `--fb-bot/--fb-human/--fb-paused` đã khai báo trong `tokens.css` + map Tailwind nhưng **không được dùng**. Mất nhận diện trực quan — chính là điểm "trông giống Messenger" mà demo cần.
- **Cách sửa:** Tách riêng `ConversationStatusBadge` (hoặc thêm nhánh xử lý enum hội thoại trong `StatusBadge`):
  ```tsx
  const MAP = {
    BOT:    { bg: '#E7F3FF', color: 'var(--fb-bot)',    label: 'BOT' },
    HUMAN:  { bg: '#FFEBE9', color: 'var(--fb-human)',  label: 'Cần hỗ trợ' },
    PAUSED: { bg: '#FFF4D6', color: 'var(--fb-paused)', label: 'Tạm dừng' },
  } as const;
  ```
  rồi dùng badge này cho 3 nơi trên; giữ `StatusBadge` cũ cho sản phẩm.

### P1-3 · Script build API **sai thứ tự** → fresh clone build FAIL
- **File:** `apps/api/package.json`
  ```json
  "build": "tsc && prisma generate"
  ```
- **Vấn đề:** `tsc` cần type của Prisma Client (`@prisma/client`) **đã generate**. Trên máy mới (chưa từng generate), `tsc` chạy trước sẽ lỗi `Cannot find module '@prisma/client'`/thiếu type. (Đã tái hiện: trong workspace này Prisma Client chưa generate.)
- **Cách sửa:** đảo thứ tự:
  ```json
  "build": "prisma generate && tsc"
  ```

---

## 2. LỖI P2 — NÊN SỬA

### P2-1 · Mock nhận diện ý định bằng **substring không dấu** → dễ false handoff
- **File:** `apps/api/src/modules/ai-gateway/mock.ts` (khối Complaint, dòng ~64).
- **Vấn đề:** so khớp `textLower.includes('hong')`, `includes('te')`, `includes('lua')`… trên chuỗi đã `toLowerCase` nhưng **không bỏ dấu**, nên match nhầm khi khách gõ **không dấu** (rất phổ biến ở VN):
  - `"khong"` (không) **chứa** `"hong"` → bị gắn **COMPLAINT** và handoff. Vd: *"shop co quat dung khong"* → bot báo khiếu nại & chuyển người. ❌
  - `"ten"` (tên) chứa `"te"`; `"mua"` ở order-intent cũng quét rộng.
- **Tác động:** Demo có dấu thì chạy đúng (kịch bản scripted ok), nhưng test thực tế gõ không dấu sẽ sai. Là **mock-only**, không ảnh hưởng live.
- **Cách sửa:** chuẩn hoá bỏ dấu rồi match theo **từ** (regex word-boundary) thay vì substring:
  ```ts
  const norm = (s:string)=>s.normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/g,'d').toLowerCase();
  const has = (kw:string)=> new RegExp(`(^|\\s)${kw}(\\s|$)`).test(norm(text));
  // complaint: has('khieu nai')||has('lua dao')||has('hong')||has('te')||has('buc')
  ```

### P2-2 · Root scripts dùng `--filter shared` nhưng package tên `@fakebook/shared`
- **File:** `package.json` (root): `"build": "pnpm --filter shared build && ..."`.
- **Vấn đề:** pnpm `--filter` khớp theo **`name`** (`@fakebook/shared`) hoặc path, **không** khớp segment thư mục `shared`. Nhiều khả năng bước build shared **bị bỏ qua** ⇒ `pnpm build` sạch sẽ không build `packages/shared` (api/web sẽ thiếu `dist/index.d.ts`). Bạn chưa gặp vì `dist` đã tồn tại sẵn.
- **Cách sửa:** `pnpm --filter @fakebook/shared build` (hoặc `--filter "./packages/shared"`).

### P2-3 · Live-mode: `retrievedProducts` của Contract là **tập con**, gắn type `ProductDTO[]`
- **File:** `apps/api/src/modules/ai-gateway/types.ts` (`ChatResponseData.retrievedProducts: ProductDTO[]`) + `client.ts` (`return response.data.data`).
- **Vấn đề:** Contract §6.2 trả product **rút gọn** (`productCode,name,price,finalPrice,imageUrl,status,productUrl`) — **không có** `discountPercent`, `imageSource`… Khi `AI_MODE=live`, `ProductCardInChat` tính `hasDiscount = discountPercent>0` → luôn `false` → **không hiện giá gốc gạch ngang** ở chế độ live (mock thì đủ field nên vẫn đúng).
- **Cách sửa:** định nghĩa `RetrievedProduct` đúng tập con của Contract cho `ChatResponseData`, và trong `ProductCardInChat` suy ra giảm giá từ `price` vs `finalPrice` (`finalPrice < price`) thay vì dựa `discountPercent`.

### P2-4 · Trạng thái **PAUSED** không nhất quán giữa orchestration & UI
- **Files:** `conversations.routes.ts` (orchestration) + `apps/web/src/components/chat/Composer.tsx`.
- **Vấn đề:**
  1. Orchestration §10 coi `PAUSED ∈ {BOT,PAUSED}` → **vẫn gọi AI lại** ở tin kế. Nhưng `Composer` lại **khoá input** cho cả `PAUSED` (`isPaused = HUMAN || PAUSED`) → người dùng không thể gửi để bot tự thử lại, buộc bấm Resume AI.
  2. Khi một hội thoại `PAUSED` được gọi AI lại và **thành công** (`handoff=false`), code chỉ cập nhật `lastMessage`, **không** reset `status` về `BOT` → hội thoại kẹt `PAUSED` trong DB.
- **Khuyến nghị:** Chọn 1 hướng và làm nhất quán: hoặc (a) coi PAUSED như HUMAN (chỉ resume thủ công) — thì sửa orchestration để PAUSED cũng im; hoặc (b) cho phép auto-retry — thì mở khoá Composer cho PAUSED và reset `status='BOT'` khi AI trả lời thành công.

---

## 3. ĐIỂM P3 — POLISH / DỌN DẸP

1. **Dead import:** `uuidv4` import trong `conversations.routes.ts` nhưng **không dùng** (fakeUserId tạo bằng `Math.random`). Xoá import.
2. **Dependency thừa:** `pino` khai trong `apps/api/package.json` nhưng **không dùng** ở `src` (đang log bằng `console.*`). Hoặc dùng pino thật (Blueprint §5), hoặc gỡ dep.
3. **`.gitkeep` thiếu:** `.gitignore` có ngoại lệ `!apps/api/storage/products/.gitkeep` nhưng file không tồn tại → thư mục rỗng không được git theo dõi (runtime vẫn tự `mkdir` nên không lỗi chạy). Tạo file `.gitkeep` rỗng.
4. **Responsive lệch mốc:** Blueprint §6.3 yêu cầu ẩn Right Panel `<1024px (lg)`, code dùng `md (768px)` và `showRightPanel` mặc định `true` → trên mobile panel info **đè** khi vừa chọn hội thoại. Đổi sang `lg:` + mặc định ẩn ở mobile.
5. **No-op call:** `handleBackToConversations` gọi `selectConversation('')` ⇒ phát `GET /api/conversations//messages` (lỗi vô hại). Nên thêm action `clearActiveConversation()` ở store thay vì truyền chuỗi rỗng.
6. **Label thống kê:** `logs/stats` trả `totalMessages` nhưng thực chất **đếm số dòng `AiLog`** (số lượt AI xử lý), chưa tách "tổng message" vs "message AI xử lý" như §12. Đổi tên field hoặc bổ sung 2 chỉ số.

**Ghi chú nhỏ (không cần sửa):** Type Contract AI (`ChatRequestPayload`/`ChatResponseData`) đặt ở `apps/api/src/modules/ai-gateway/types.ts` thay vì `packages/shared` (REQ-023 gợi ý shared) — chấp nhận được vì chỉ backend dùng. `animate-slide-in`/`scrollbar-thin` dùng trong JSX nhưng chưa định nghĩa (Tailwind bỏ qua, không lỗi).

---

## 4. ĐỐI CHIẾU REQ P0 (traceability)

| REQ | Trạng thái | Ghi chú |
|---|---|---|
| REQ-001 Upload+parse 14 cột tolerant | ✅ | `normalizeHeader` bỏ dấu, map ổn |
| REQ-002 Bóc ảnh nhúng → imageUrl | ✅ | 30/30 ảnh trong `storage/products`; có fallback |
| REQ-003 finalPrice | ✅ | `Math.round(price*(1-d/100))` đúng (GDU0001=3.863.200) |
| REQ-004 Idempotent upsert | ✅ | upsert theo `productCode`, ghi đè ảnh |
| REQ-006 Bảng SP (thumb/giá VN/badge) | ✅ | `ProductTable` đủ |
| REQ-009 Sync URL ảnh tuyệt đối | ✅ | `sync-to-ai` ghép `PUBLIC_BASE_URL` |
| REQ-010 Hội thoại BOT/HUMAN/PAUSED | ✅ | seed 3 trạng thái |
| REQ-011 Chat 2 chiều + lưu | ✅ | orchestration §10 đúng |
| REQ-012 Render product cards | ✅ | `MessageBubble`+`ProductCardInChat` |
| REQ-013 Handoff AI→HUMAN, bot im | ✅ | đúng; AI_SERVER_ERROR→PAUSED |
| REQ-015 UI Fakebook 3 cột, bubble | ⚠️ | **badge status hội thoại sai màu (P1-2)**; responsive lệch mốc (P3-4) |
| REQ-017 Mock chạy đủ luồng | ⚠️ | chạy được, nhưng **ưu tiên hàng sai (P1-1)** + match không dấu (P2-1) |
| REQ-018 Live key chỉ ở backend | ✅ | key chỉ trong `client.ts`/env |
| REQ-019 Lỗi AI→PAUSED+thông báo | ✅ | synthetic AI_SERVER_ERROR + SYSTEM msg |
| REQ-021 FE không gọi thẳng AI | ✅ | mọi call qua `/api` |
| REQ-022 Envelope nhất quán | ✅ | `ok/fail` dùng khắp nơi |

**Tỷ lệ P0 đạt: ~88% sạch, ~12% (REQ-015/017) cần chỉnh nhỏ theo P1.**

---

## 5. ĐỀ XUẤT THỨ TỰ SỬA

1. P1-1 (mock ưu tiên Còn hàng) · P1-2 (badge màu) · P1-3 (build order) — nhanh, tác động rõ.
2. P2-1 (match không dấu) · P2-2 (filter shared) · P2-3 (card live) · P2-4 (PAUSED).
3. P3 dọn dẹp.
4. Chạy `pnpm build` trên Windows để xác nhận type `api`/`web` (sandbox không chạy được — xem §0).

---

---

## 6. PHỤ LỤC — ĐÃ VÁ (cập nhật sau review)

Toàn bộ P1 + P2 + P3 đã được vá trực tiếp vào `D:\FakeFb`. Danh sách thay đổi:

| Lỗi | File chạm | Tóm tắt fix |
|---|---|---|
| P1-1 | `apps/api/src/modules/ai-gateway/mock.ts` | Bỏ `orderBy status desc`; thêm `sort` đưa **"Còn hàng" lên đầu** trước khi `slice(0,3)` |
| P1-2 | + `apps/web/src/components/common/ConversationStatusBadge.tsx` (mới); sửa `ConversationList`, `ChatWindow`, `CustomerInfoPanel` | Badge hội thoại **đúng màu** BOT(xanh)/HUMAN(đỏ "Cần hỗ trợ")/PAUSED(vàng) |
| P1-3 | `apps/api/package.json` | `build` → `prisma generate && tsc` |
| P2-1 | `apps/api/src/modules/ai-gateway/mock.ts` | Thêm `norm()` bỏ dấu + `hasWord()` match theo biên từ → hết false handoff "khong"→COMPLAINT (đã test 6 case PASS) |
| P2-2 | `package.json` (root) | `--filter @fakebook/shared` |
| P2-3 | `apps/web/src/components/chat/ProductCardInChat.tsx` | `hasDiscount` suy từ `price` vs `finalPrice` (chạy đúng cả live mode) |
| P2-4 | `apps/api/src/modules/conversations/conversations.routes.ts` | Guard `status !== 'BOT'` → bot im khi cả HUMAN lẫn PAUSED (nhất quán với Composer) |
| P3-1 | `conversations.routes.ts` | Xoá import `uuidv4` thừa |
| P3-2 | `apps/api/package.json` | Gỡ dependency `pino` (không dùng) |
| P3-3 | `apps/api/storage/products/.gitkeep` (mới) | Thêm file để git theo dõi thư mục |
| P3-4 | `apps/web/src/pages/ChatDemoPage.tsx` | Right panel đổi mốc `md→lg` (ẩn <1024px), mặc định mở theo bề rộng màn hình |
| P3-5 | `chatStore.ts` + `ChatDemoPage.tsx` | Thêm `clearActiveConversation()` thay cho `selectConversation('')` |
| P3-6 | `logs.routes.ts` + `LogsPage.tsx` | Tách `totalMessages` (tổng tin) vs `aiHandled` (lượt AI xử lý); thêm thẻ thống kê |

**Còn lại cần bạn làm trên máy Windows:**
1. `pnpm install` một lần (để lockfile khớp `package.json` sau khi gỡ `pino`).
2. `pnpm build` để xác nhận type `api`/`web` (không chạy được trong sandbox review — xem §0).
3. (Tuỳ chọn) `uuid` + `@types/uuid` trong `apps/api/package.json` giờ cũng không còn được dùng — có thể gỡ nốt khi tiện.

*Hết báo cáo.*
