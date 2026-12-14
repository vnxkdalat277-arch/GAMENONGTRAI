# Real-World Farm 2D — Nông trại trên vườn thật

Người chơi khoanh đúng mảnh vườn thật của mình trên bản đồ vệ tinh. Hình dáng và vị trí vườn quyết định bố cục nông trại 2D đẳng cự vẽ bằng Canvas: mặt đất là ảnh vệ tinh thật của mảnh vườn, ô đất 2m × 2m theo đúng ranh, nhà/chuồng/công trình khối đẳng cự, cây trồng lớn dần theo nhịp game, gà bò đi lại trong sân. Game chạy nhịp riêng: một ngày game dài 6 phút, phần lớn thời gian sáng đẹp, hoàng hôn và đêm ngắn chỉ lướt qua; không đồng bộ giờ hay thời tiết thật, cây lớn theo thời gian game rút ngắn (rau 45 giây, lúa 90 giây, cà chua 4 phút, dâu 7 phút, cà phê 15 phút) tính bằng giờ máy chủ. Cây trồng, nhà/chuồng/công trình, cây quanh vườn, đất luống và ao nước đều vẽ chi tiết bằng Canvas: lá/gân/hoa/quả theo giai đoạn, mái ngói có vân, tường, cửa sổ, hiên, ống khói, tán lá nhiều lớp, ao phản chiếu gợn sóng. Bản đồ tổng vệ tinh hiện ghim tên mọi người chơi tại vườn thật của họ, cập nhật gần thời gian thực mỗi 15 giây; bấm ghim để xem nông trại 2D của họ và ghé tưới giúp. Có kho, chế biến, chợ nông sản, hàng xóm 20km. Không pay-to-win.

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
- Bản đồ vệ tinh Esri World Imagery, tìm địa điểm OpenStreetMap Nominatim. Không gọi API thời tiết; nhịp ngày game tính từ giờ máy chủ.

## Lộ trình chỉnh sửa dần

- Nhà kính, tưới nhỏ giọt, quỹ thời gian.
- Giới hạn kho Silo/Barn và nâng cấp bằng vật phẩm thu hoạch.
- PWA cài ra màn hình chính, Dockerfile để chuyển về tự host NAS.
