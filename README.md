# Real-World Farm — Game nông trại bản đồ thật

Người chơi khoanh đúng mảnh vườn thật của mình trên bản đồ vệ tinh, chia lưới ô 2m × 2m, mở khóa 50 ô đầu, gieo trồng theo thời tiết thật (Open-Meteo), chế biến, buôn bán với hàng xóm thật trong bán kính 20km. Không pay-to-win: tiến trình đến từ cày cuốc trong game.

## Chạy thử cục bộ

```bash
npm install
npm run dev
```

Mở http://localhost:3000, đăng ký tài khoản và chơi. Khi chưa có biến môi trường Turso, dữ liệu chạy thử trong bộ nhớ máy chủ cục bộ.

## Đưa lên Vercel + Turso (phần chủ dự án cần bấm)

1. Tạo cơ sở dữ liệu tại https://turso.tech (đăng nhập, Create Database, đặt tên `gamenongtrai`).
2. Trong trang cơ sở dữ liệu, lấy **Database URL** dạng `libsql://...` và tạo **Auth Token**.
3. Vào https://vercel.com, chọn **Add New → Project**, import kho GitHub `GAMENONGTRAI`.
4. Ở bước cấu hình, mở **Environment Variables** và thêm:
   - `TURSO_DATABASE_URL` = Database URL ở bước 2
   - `TURSO_AUTH_TOKEN` = Auth Token ở bước 2
   - `AUTH_SECRET` = một chuỗi bí mật dài tự đặt
5. Bấm **Deploy**. Sau đó mỗi lần đẩy mã lên nhánh `main`, Vercel tự triển khai bản mới.
6. Bảng dữ liệu tự tạo khi có người đăng ký đầu tiên, không cần chạy lệnh SQL tay.

Tuyệt đối không commit `TURSO_AUTH_TOKEN` hay `AUTH_SECRET` lên GitHub.

## Kiến trúc

- Next.js (App Router) trên Vercel: giao diện và API Routes cùng một dự án.
- Turso (libSQL/SQLite): tài khoản, trạng thái vườn, chợ nông sản. Trình duyệt không gọi Turso trực tiếp, mọi đọc/ghi qua API máy chủ.
- Mật khẩu băm bằng scrypt, phiên đăng nhập cookie HTTP-only ký HMAC.
- Giờ trồng cây tính theo timestamp máy chủ.
- Bản đồ vệ tinh Esri World Imagery, tìm địa điểm OpenStreetMap Nominatim, thời tiết Open-Meteo.

## Lộ trình chỉnh sửa dần

- Đồng hồ kép đầy đủ: buff mưa thật, nhà kính, tưới nhỏ giọt, quỹ thời gian.
- Ghé thăm vườn hàng xóm trên bản đồ, phụ tưới từng ô.
- Giới hạn kho Silo/Barn và nâng cấp bằng vật phẩm thu hoạch.
- PWA cài ra màn hình chính, Dockerfile để chuyển về tự host NAS.
