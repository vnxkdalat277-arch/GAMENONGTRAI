# Real-World Farm Pixel — Nông trại pixel trên vườn thật

Người chơi khoanh đúng mảnh vườn thật của mình trên bản đồ vệ tinh. Hình dáng và vị trí vườn quyết định bố cục nông trại pixel dễ thương vẽ bằng Canvas: ô đất 2m × 2m theo đúng ranh vườn thật, nông dân pixel đội mũ rơm đi dạo quanh nông trại, gà bò pixel, cây trồng lớn dần theo nhịp game. Người chơi quy hoạch nông trại như một thị trấn nhỏ kiểu city-builder: phân vùng khu ruộng, đường mòn, hàng rào, luống hoa, cây ăn quả, ao cá, chuồng gà, nhà nông dân, kho chứa, chuồng bò và các xưởng chế biến (máy xay, bếp, xưởng rang) lên từng ô đất đã mở khóa; mỗi công trình tốn xu, mở theo cấp, cho XP và điểm thu hút, bảng chỉ số hiện cư dân, số công trình, hạnh phúc. Khu ruộng quy hoạch thu hoạch thêm 1 sản phẩm, phá dỡ hoàn 30% vật liệu. Game chạy nhịp riêng: một ngày game dài 6 phút, phần lớn thời gian sáng đẹp, hoàng hôn và đêm ngắn chỉ lướt qua; không đồng bộ giờ hay thời tiết thật, cây lớn theo thời gian game rút ngắn (rau 45 giây, lúa 90 giây, cà chua 4 phút, dâu 7 phút, cà phê 15 phút) tính bằng giờ máy chủ. Toàn bộ sprite pixel (nông dân, gà, bò, cây, nhà, chuồng, xưởng, cây trồng theo giai đoạn) tự vẽ nguyên bản bằng mã với bảng màu pastel riêng. Bản đồ tổng vệ tinh hiện ghim tên mọi người chơi tại vườn thật của họ, cập nhật gần thời gian thực mỗi 15 giây; bấm ghim để xem nông trại pixel của họ và ghé tưới giúp. Có kho, chế biến, chợ nông sản, hàng xóm 20km. Không pay-to-win. Dữ liệu người chơi cũ được giữ nguyên khi nâng cấp (trạng thái cũ tự bổ sung vùng xây dựng trống).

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

## Ghi nguồn cảm hứng và giấy phép (CREDITS / NOTICE)

Bản nâng cấp pixel + xây dựng/phân vùng lấy cảm hứng chung từ hai dự án mã nguồn mở sau, nhưng **không sao chép mã hay asset** của chúng; mọi sprite trong game tự vẽ nguyên bản bằng mã (`components/Farm2D.js`) với bảng màu riêng:

- [perquis/sprout_lands](https://github.com/perquis/sprout_lands): kho mã **không có tệp giấy phép** (no license), và hình ảnh của nó thuộc bộ Sprout Lands của Cup Nooble (itch.io). Vì vậy dự án này chỉ lấy cảm hứng chung về phong cách nông trại pixel pastel dễ thương, không dùng bất kỳ mã hay hình ảnh nào của kho đó.
- [devhitp/FarmSimulator](https://github.com/devhitp/FarmSimulator): mã nguồn theo giấy phép **MIT**. Dự án này chỉ tham khảo ý tưởng kiến trúc chung (vẽ Canvas xếp lớp, sổ đăng ký loại công trình/cây trồng, thanh công cụ hotbar) và ghi nguồn tại đây theo tinh thần MIT; không sao chép tệp asset của kho đó, toàn bộ hình ảnh tự vẽ lại bằng mã.

Tên và thương hiệu của các dự án trên thuộc về chủ sở hữu của chúng; việc ghi nguồn này không hàm ý họ bảo trợ cho Real-World Farm Pixel.
