# Deploy lên Hugging Face Spaces (Docker)

Toàn bộ hệ (web + Express + FastAPI + Postgres) được gói trong **1 container**. nginx mở cổng `7860`, route `/api` + `/static` sang Express, còn lại phục vụ giao diện React. Express gọi FastAPI nội bộ ở `:8000`. Postgres chạy trong container và **tự nạp toàn bộ 90 sản phẩm mẫu cùng đầy đủ hình ảnh và embeddings** mỗi lần khởi động.

## 1. Tạo Space
1. Vào https://huggingface.co/new-space
2. Space name: tuỳ ý (vd `fakebook-ai-sales`)
3. **SDK: Docker** → chọn **Blank**
4. Hardware: **CPU basic (free)** là đủ
5. Tạo xong sẽ có 1 git repo dạng `https://huggingface.co/spaces/<user>/<space>`

## 2. Thêm API key vào Secrets
Trong Space → **Settings → Variables and secrets → New secret**, thêm:

| Tên | Giá trị | Bắt buộc |
|---|---|---|
| `DEEPSEEK_API_KEY` | key DeepSeek của bạn | nên có (agent text). Mạng HF thường gọi được DeepSeek (khác mạng VN của bạn) |
| `GEMINI_API_KEY` | key Gemini của bạn | **bắt buộc** cho nhận diện ảnh + fallback trả lời |
| `GEMINI_VISION_MODEL` | vd `gemini-2.5-flash` | tuỳ chọn |

> ĐỪNG đặt `GEMINI_EMBED_MODEL` (để mặc định `gemini-embedding-2`) để khớp bộ embeddings ảnh đóng kèm — nếu đổi sẽ phải build lại embeddings (chậm/tốn quota).

## 3. Push code lên Space
Tại thư mục dự án (`D:\FakeFb`):
```bash
git init                # nếu chưa có
git add .
git commit -m "deploy fakebook-ai-sales"
git remote add space https://huggingface.co/spaces/<user>/<space>
git push space main     # hoặc: git push space HEAD:main
```
(HF sẽ hỏi user + token — tạo token tại https://huggingface.co/settings/tokens, quyền *write*.)

HF tự đọc `README.md` (đã có sẵn front matter `sdk: docker, app_port: 7860`), build `Dockerfile`, rồi chạy `docker/start.sh`.

## 4. Đợi build & mở
- Tab **Logs** xem tiến trình build (~8–15 phút lần đầu) rồi runtime log:
  `==> [1/4] Postgres` … `[4/4] nginx :7860 — sẵn sàng`.
- Xong, mở `https://<user>-<space>.hf.space` → giao diện hiện ra.
- Vào **Fake Messenger** tạo hội thoại, chat thử. Gửi link này cho bạn bè test.

## 5. Lưu ý
- **Dữ liệu tạm thời:** Postgres trong container — khi Space *ngủ* hoặc *restart*, hội thoại sẽ reset và sản phẩm mẫu được nạp lại. (Đúng cho demo.)
- **Cần key thật để AI hoạt động.** Thiếu key → giao diện vẫn chạy nhưng chat sẽ chuyển "cần hỗ trợ" hoặc trả lời hạn chế.
- **Tư vấn ảnh:** dùng bộ embeddings sẵn cho 90 SP mẫu; mỗi ảnh khách gửi tốn 1–2 lượt gọi Gemini.
- **Sleep:** Space free tự ngủ sau ~48h không truy cập; mở lại sẽ khởi động lại (mất ~1 phút + reset dữ liệu).

## 6. Nếu build/khởi động lỗi
Mình **chưa chạy thử Docker build trên môi trường này được**, nên có thể cần chỉnh 1–2 lần theo log thực tế của HF. Khi lỗi:
1. Copy đoạn log lỗi trong tab **Logs** (cả phần build lẫn runtime).
2. Gửi cho mình — mình sửa `Dockerfile` / `start.sh` / `nginx.conf` cho khớp.

Các chỗ hay phải chỉnh: phiên bản Postgres (PATH `/usr/lib/postgresql/<ver>/bin`), quyền ghi của user thường, hoặc lệnh `pnpm exec ts-node`.
