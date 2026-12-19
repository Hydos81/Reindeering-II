# Reindeering II: Giao thời · Đặt nước theo vé

Ứng dụng web phục vụ đêm nhạc **Reindeering II: Giao thời**. Khách dùng mã vé để chọn một món nước, nhân sự check-in tại cửa, quầy pha chế nhận đơn và cập nhật trạng thái giao nước. Mỗi mã vé chỉ được dùng một lần.

Trang khách: `/` · Quản trị: `/admin` · Theo dõi đơn: `/order/[token]` · Nhân sự: `/staff/order/[id]`

## Tính năng chính

- **Khách**: nhập tên, chỗ ngồi và tối đa 10 mã vé; xem menu theo nhóm; mỗi vé chọn đúng một món; theo dõi trạng thái đơn nước.
- **Check-in**: vé phải được nhân sự check-in trước khi đặt nước; mỗi vé một món; sau khi đặt, vé không dùng lại.
- **Nhân sự**: mở liên kết được ký sẵn để xem đơn và cập nhật `Chờ làm → Đã xong món → Đã giao món`.
- **Quản trị**: thống kê, tạo danh sách vé theo số lượng, check-in, CRUD thực đơn kèm ảnh, theo dõi đơn nước, cấu hình kết nối.
- **Thông báo đẩy**: thiết bị quản trị nhận thông báo khi có đơn nước mới, kể cả khi trình duyệt đang đóng; chạm vào thông báo mở thẳng thẻ đơn của nhân sự.
- **Chế độ trước sự kiện**: bật từ trang quản trị để trang chủ chỉ hiển thị thực đơn tham khảo, chưa mở đặt nước.
- **Hai chế độ dữ liệu**: SQLite cục bộ khi phát triển; Supabase Postgres + Storage khi chạy production.

## Công nghệ

- Next.js 16 App Router, React 19, TypeScript
- Tailwind CSS 4
- Supabase Postgres + Storage (production) / `node:sqlite` (local)
- Web Push với VAPID (`web-push` + service worker)

## Cách hoạt động

### 1. Luồng khách đặt nước

**Bước 1 — Xác nhận vé**

Khách mở trang chủ và nhập:

- Tên khách (2–80 ký tự).
- Chỗ ngồi (tối đa 40 ký tự).
- Một hoặc nhiều mã vé. Nút **Đặt nước cho mọi người** cho phép thêm tối đa 10 mã; các mã không được trùng nhau.
- Mã vé nhập theo dạng web (`RDR-103`, `RDR-001`) hoặc theo mã trên vé giấy / sheet check-in (`GIAO THỜI 103`, `GIAO THỜI - 103`, `GIAO THỜI 01`); hệ thống tự đổi về mã web tương ứng (`RDR-103`, `RDR-1`).

Trang có thể tự điền sẵn từ tham số URL: `?code=MA-VE`, `?codes=MA-1,MA-2` và `?seat=Ban-05`.

Khi bấm **Kiểm tra vé & xem menu**, hệ thống gọi `POST /api/guest/validate`. Mỗi mã được kiểm tra:

- Có tồn tại trong danh sách vé hay không.
- Đã được check-in tại cửa chưa.
- Đã được dùng để đặt nước chưa.
- Có đang bị người khác giữ chỗ hay không.

Nếu hợp lệ, hệ thống **giữ chỗ các vé trong 15 phút** và trả về một phiên đặt nước kèm menu. Trong thời gian này vé bị khóa cho người khác.

**Bước 2 — Chọn món**

- Menu chỉ hiển thị các món đang bật **Đang bán**, gom theo nhóm món.
- Khách chạm vào từng vé để chọn vé đang xử lý, sau đó chạm vào món muốn uống.
- Mỗi vé phải có đúng một món. Khách có thể đổi món bất cứ lúc nào trước khi gửi.
- Có thể ghi chú riêng cho từng món (ví dụ “ít đá, ít đường”).
- Đồng hồ đếm ngược 15 phút hiển thị trên đầu trang. Hết hạn thì phiên được giải phóng và khách phải nhập lại mã vé.

Khi bấm **Xác nhận** và **Gửi đơn nước**, hệ thống gọi `POST /api/guest/order`. Đơn được tạo nguyên tử: tất cả vé phải còn hợp lệ, món phải còn bán, mỗi vé một món. Đơn mới có trạng thái `Chờ làm`. Sau khi trả kết quả cho khách, server mới gửi thông báo đẩy tới các thiết bị quản trị.

**Theo dõi đơn**

Trang `/order/[token]` hiển thị tiến độ:

```text
Chờ làm  →  Đã xong món  →  Đã giao món
```

Trang tự làm mới mỗi 8 giây và có nút làm mới thủ công.

Phiên đặt nước được lưu tạm trong `sessionStorage`, nên khách tải lại trang vẫn tiếp tục được. Nút **Đổi vé** giải phóng chỗ giữ và quay về bước nhập mã.

### 2. Quản lý vé & check-in

Trang **Vé & check-in** (`/admin/tickets`) gồm:

- Thống kê tổng vé, đã check-in, đã đặt nước, đơn chờ làm.
- Tìm kiếm theo mã vé.
- Lọc: tất cả, đã check-in, chưa check-in, đã đặt nước, chưa đặt nước.
- Phân trang 50 vé mỗi trang.

**Tạo danh sách vé**

- Bấm **Tạo vé**, nhập số lượng từ 1 đến 1.000 và xem trước dải mã sẽ tạo, ví dụ `RDR-001 → RDR-050`.
- Mỗi lần tạo, hệ thống cấp mã tuần tự **bắt đầu lại từ `RDR-001`**, không nối tiếp danh sách cũ.
- Danh sách vé hiện tại bị thay thế. Chỉ tạo lại được khi chưa có vé nào được check-in hoặc đặt nước; nếu đã có, hệ thống chặn và báo lỗi để tránh mất dữ liệu.
- Vé chỉ gồm mã và trạng thái; không nhập tên khách, số điện thoại, email hay ghi chú.

**Check-in**

- Bấm trực tiếp trên từng vé để bật/tắt check-in.
- Không thể bỏ check-in nếu vé đã đặt nước; phải hoàn tác đơn trước.

**Thao tác hàng loạt**

Chọn nhiều vé trên trang (tối đa 500 vé mỗi lần) rồi chạy:

- **Check-in**: chỉ áp dụng cho vé chưa check-in.
- **Bỏ check-in**: bỏ qua vé đã đặt nước.
- **Hoàn tác**: gỡ món của vé khỏi đơn hiện tại; nếu đơn chỉ còn món đó thì xoá cả đơn.
- **Xoá**: bỏ qua vé đã đặt nước.

Vé không hợp lệ với thao tác sẽ được bỏ qua và báo lại sau khi chạy.

### 3. Quản lý thực đơn

Trang **Thực đơn** (`/admin/menu`) cho phép:

- Tạo, sửa, xoá **nhóm món**; đặt tên và thứ tự hiển thị.
- Tạo, sửa, xoá **món nước**; chọn nhóm, tên, mô tả, thứ tự trong nhóm.
- Bật/tắt **Đang bán**. Món tắt sẽ không hiện trong menu của khách.
- Tải ảnh món từ máy hoặc dán URL ảnh.
- Ảnh hỗ trợ JPG, PNG, WEBP, GIF, AVIF, tối đa 6MB.
- Ảnh được lưu vào Supabase Storage (bucket `menu-images`) khi đã cấu hình, hoặc vào `public/uploads/` khi chạy local.
- Trên Vercel bắt buộc cấu hình Supabase Storage để lưu ảnh.
- Xoá nhóm/món không làm thay đổi tên món trong các đơn nước đã ghi nhận.

Thống kê nhanh: số nhóm món, tổng số món, đang bán, tạm ẩn.

### 4. Quản lý đơn nước

Trang **Đơn nước** (`/admin/orders`):

- Hiển thị đơn mới nhất trước, tự làm mới mỗi 15 giây.
- Thống kê tổng đơn, chờ làm món, đã xong món, đã giao.
- Tìm kiếm theo tên khách, chỗ ngồi, tên món, mã vé hoặc mã đơn.
- Lọc theo trạng thái.
- Mỗi thẻ đơn hiển thị mã đơn, giờ tạo, khách, chỗ ngồi, số vé, từng món kèm ghi chú và mã vé.

Quy trình trạng thái:

```text
Chờ làm  --Xong món-->  Đã xong món  --Giao món-->  Đã giao
```

- Chỉ bấm được **Giao món** sau khi đơn đã **Xong món**.
- Server kiểm tra lại thứ tự chuyển trạng thái, không chỉ dựa vào giao diện.
- Mỗi đơn có link cập nhật dành cho nhân sự (có token ký, hết hạn sau 30 ngày) để sao chép và chia sẻ cho quầy pha chế.

### 5. Trang nhân sự

Nhân sự mở `/staff/order/[id]?t=<token>` từ link được chia sẻ. Trang:

- Kiểm tra token ký trước khi hiển thị.
- Tự làm mới mỗi 6 giây khi tab đang mở.
- Hiển thị món cần làm, ghi chú, mã vé và tiến độ từng mốc thời gian.
- Có nút **Xong món** và **Giao món**.
- Hỗ trợ link dạng `?action=done` hoặc `?action=delivered` để tự chạy một lần, nếu trạng thái hiện tại cho phép. Đây là cách thông báo đẩy mở thẳng thao tác tương ứng.

Token sai hoặc hết hạn sẽ hiện thẻ **Liên kết không hợp lệ**.

### 6. Thông báo đẩy

- Dùng Web Push với khóa VAPID và service worker `/sw.js`.
- Bật thông báo từ trang **Tổng quan** hoặc **Kết nối** trên từng thiết bị quản trị.
- Thiết bị đã cấp quyền sẽ tự đồng bộ lại đăng ký khi mở trang quản trị.
- Đăng xuất sẽ huỷ đăng ký thông báo trên thiết bị đó.
- Mỗi đơn nước mới gửi thông báo tới tất cả thiết bị đã đăng ký; chạm vào thông báo mở thẳng thẻ đơn của nhân sự (`/staff/order/[id]?t=...`).
- Đăng ký hết hạn (404/410) được tự động dọn khỏi cơ sở dữ liệu.
- Trang **Kết nối** có nút gửi thông báo thử.

**Lưu ý iOS/iPadOS**

- Cần iOS/iPadOS 16.4 trở lên.
- Phải **Thêm vào Màn hình chính** và mở từ biểu tượng đó; thông báo không hoạt động trong tab Safari thông thường.
- Web Push yêu cầu kết nối HTTPS (localhost được coi là an toàn khi phát triển).

### 7. Đăng nhập quản trị & bảo mật

- Đăng nhập tại `/admin/login` bằng `ADMIN_PASSWORD`.
- Phiên đăng nhập là cookie HttpOnly, có ký HMAC, kéo dài **12 giờ**.
- Nếu đã đăng nhập, mở `/` sẽ tự chuyển vào `/admin`. Điều này giúp biểu tượng trên màn hình chính mở đúng trang quản trị.
- Muốn xem trang khách khi vẫn đang đăng nhập admin, dùng `/` kèm `?view=homepage` (ví dụ `/?view=homepage`). Các nút **Trang khách** trong khu quản trị đã mở sẵn địa chỉ này.
- Khi phiên hết hạn, biểu tượng mở lại trang khách.
- Đăng nhập bị giới hạn 10 lần/phút mỗi IP.
- Các API quản trị đều yêu cầu cookie hợp lệ.
- Link nhân sự dùng token ký riêng, không cần đăng nhập.
- Các endpoint khách có giới hạn tần suất riêng (kiểm tra vé, tạo đơn, giữ chỗ, giải phóng chỗ).
- Supabase chỉ truy cập từ server bằng service role key; RLS bật và không có policy công khai.

### 8. Chế độ trước sự kiện

Bật/tắt tại **Kết nối → Chế độ trước sự kiện**. Trạng thái được lưu trên máy chủ nên áp dụng cho mọi thiết bị.

Khi bật, trang chủ:

- Hiển thị tiêu đề `Menu sự kiện "Reindeering II: Giao thời"` và toàn bộ món đang bán, chỉ để xem.
- Ẩn biểu mẫu nhập mã vé, thông báo “mỗi vé một món” và đồng hồ đếm ngược 15 phút.
- Không cho đặt nước cho tới khi quản trị viên tắt chế độ.

Việc bật/tắt không ảnh hưởng tới dữ liệu thực đơn hay trang quản trị.

### 9. Hai chế độ lưu trữ

| Chế độ | Khi nào dùng | Dữ liệu | Ảnh menu |
| --- | --- | --- | --- |
| SQLite | Phát triển local, không cấu hình Supabase | `data/app.db` | `public/uploads/` |
| Supabase | Production, đặc biệt trên Vercel | Postgres | Supabase Storage bucket `menu-images` |

Ứng dụng tự chuyển sang Supabase khi có đủ `NEXT_PUBLIC_SUPABASE_URL` và `SUPABASE_SERVICE_ROLE_KEY`.

## Chạy cục bộ

Yêu cầu Node.js **22.13 trở lên** (khuyến nghị 24/26) vì dùng `node:sqlite`.

```bash
npm install
npm run seed
npm run dev
```

Mở:

- Trang khách: http://localhost:3000
- Quản trị: http://localhost:3000/admin

Tạo file môi trường:

```bash
copy .env.example .env.local
```

Đặt `ADMIN_PASSWORD` trong `.env.local` trước khi đăng nhập. Khi phát triển, nếu chưa đặt mật khẩu, hệ thống dùng `admin123` và hiển thị gợi ý trên trang đăng nhập.

`npm run seed`:

- Tạo menu mẫu nếu chưa có dữ liệu.
- Tạo 20 vé demo `RDR-001`…`RDR-020` và check-in 10 vé đầu nếu danh sách vé đang trống.

### Dữ liệu cục bộ

- SQLite: `data/app.db`
- Ảnh menu tải lên: `public/uploads/`
- Sao lưu: dừng server rồi sao chép `data/app.db` (và `public/uploads` nếu dùng ảnh cục bộ).

## Sử dụng nhanh

1. Đăng nhập `/admin` → **Vé & check-in** → **Tạo vé**, nhập số lượng và xác nhận.
2. Khi khách đến, bấm **Check-in** trên vé tương ứng.
3. Khách mở trang chủ, nhập tên, chỗ ngồi, mã vé và chọn món.
4. Đơn mới xuất hiện trong **Đơn nước** và gửi thông báo đẩy tới thiết bị quản trị đã đăng ký.
5. Quầy bấm **Xong món**, sau đó bấm **Giao món**.
6. Khách theo dõi trạng thái tại link được trả về sau khi gửi đơn.

## Biến môi trường

| Biến | Bắt buộc | Mô tả |
| --- | --- | --- |
| `NEXT_PUBLIC_APP_URL` | Production | URL công khai, dùng tạo link nhân sự và thông báo đẩy. |
| `ADMIN_PASSWORD` | Production | Mật khẩu `/admin`. Production không cho đăng nhập nếu thiếu. |
| `ADMIN_SESSION_SECRET` | Production | Chuỗi bí mật ký cookie đăng nhập, tối thiểu 16 ký tự. |
| `STAFF_ACTION_SECRET` | Production | Chuỗi bí mật ký link cập nhật đơn cho nhân sự, tối thiểu 16 ký tự. |
| `NEXT_PUBLIC_SUPABASE_URL` | Production | URL project Supabase. |
| `SUPABASE_SERVICE_ROLE_KEY` | Production | Service role key — chỉ đặt trên server. |
| `SUPABASE_STORAGE_BUCKET` | Không | Mặc định `menu-images`. |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Production | Khoá công khai VAPID cho Web Push. |
| `VAPID_PRIVATE_KEY` | Production | Khoá bí mật VAPID — chỉ đặt trên server. |
| `VAPID_SUBJECT` | Không | `mailto:` liên hệ của ban tổ chức. |
| `SQLITE_PATH` | Không | Mặc định `data/app.db`. |
| `NEXT_PUBLIC_EVENT_NAME` | Không | Tên sự kiện (mặc định `Reindeering II: Giao thời`). |
| `NEXT_PUBLIC_EVENT_VENUE` | Không | Địa điểm (mặc định `MinH+ Coffee`). |

> Đặt biến trên Vercel/dashboard máy chủ, không commit file `.env.local` hoặc service role key.

## Supabase (production)

1. Tạo project tại [supabase.com](https://supabase.com).
2. Mở **SQL Editor**, dán và chạy toàn bộ `supabase/schema.sql`. File này tạo bảng, index, RLS, bucket `menu-images` và các hàm RPC nguyên tử.
3. Với project đã tạo trước bản có ghi chú món, chạy thêm `supabase/migrations/20261203090000_order_item_note.sql` để thêm cột `order_items.note` và cập nhật RPC `place_order`.
4. Thêm vào môi trường:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `SUPABASE_STORAGE_BUCKET=menu-images` (nếu dùng tên khác, sửa cả bucket trong SQL)
5. Khởi động lại ứng dụng. Khi có đủ URL và service role key, ứng dụng tự chuyển từ SQLite sang Supabase.

Toàn bộ truy cập dữ liệu diễn ra ở server bằng service role key. RLS được bật và không tạo policy công khai. Không bao giờ để lộ service role key ra client.

## API chính

| Route | Mục đích |
| --- | --- |
| `POST /api/guest/validate` | Kiểm tra vé và giữ chỗ trong 15 phút. |
| `GET /api/guest/reservation?token=` | Lấy vé đang giữ và menu còn bán. |
| `POST /api/guest/order` | Tạo đơn nước nguyên tử. |
| `GET /api/guest/orders/[token]` | Trạng thái đơn cho khách. |
| `POST /api/guest/release` | Giải phóng chỗ giữ khi khách đổi vé. |
| `/api/admin/*` | Quản trị vé, menu, đơn, kết nối. Yêu cầu cookie admin. |
| `POST /api/admin/tickets/generate` | Tạo danh sách vé theo số lượng, mã bắt đầu lại từ `RDR-001`. |
| `POST /api/admin/tickets/bulk-actions` | Check-in, bỏ check-in, hoàn tác, xoá hàng loạt. |
| `POST /api/admin/upload` | Tải ảnh món lên Supabase Storage hoặc máy chủ. |
| `GET/POST /api/admin/settings` | Đọc và đổi chế độ trước sự kiện. |
| `/api/admin/push/*` | Đăng ký, huỷ đăng ký và gửi thông báo thử. |
| `GET /api/staff/order/[id]` | Thẻ đơn cho nhân sự; yêu cầu token ký trong link. |
| `POST /api/staff/order/[id]/status` | Cập nhật trạng thái đơn bằng token nhân sự. |
| `POST /api/integrations/checkin` | Nhận mã vé đã check-in từ Google Sheet (`x-sheets-secret` = `SHEETS_WEBHOOK_SECRET`). |

### Đồng bộ check-in từ Google Sheet

Apps Script mẫu nằm ở `scripts/google-apps-script/checkin-sync.gs`: chỉ đọc sheet `2.DATA_CHECKIN`, đổi cột "VỊ TRÍ GHẾ" dạng `GIAO THỜI - 01` thành `RDR-1`, rồi gửi các dòng "ĐÃ CHECK-IN" lên web. Cài Script properties `CHECKIN_SPREADSHEET_ID` (ID bảng tính, nếu dùng script độc lập), `CHECKIN_WEBHOOK_URL` (`https://<domain>/api/integrations/checkin`) và `CHECKIN_WEBHOOK_SECRET` (trùng `SHEETS_WEBHOOK_SECRET`), chạy `previewCheckin()`, `testWebhookConnection()`, `syncCheckinToWeb()` rồi `setupCheckinTrigger()` để tự đồng bộ mỗi phút.

## Kiểm tra & triển khai

```bash
npm run lint
npm run build
npm start
```

Production cần Supabase vì filesystem trên Vercel không bền vững. Đặt `NEXT_PUBLIC_APP_URL` thành tên miền thật trước khi cấu hình thông báo đẩy.

Sau khi deploy, kiểm tra lại:

- Đăng nhập admin bằng `ADMIN_PASSWORD` mạnh.
- Ảnh menu tải lên thành công vào Supabase Storage.
- Bật thông báo đẩy trên thiết bị quản trị và gửi thử.
- Tạo danh sách vé và thử chế độ trước sự kiện.
- Check-in, đặt nước, xong món và giao món.
- Trang theo dõi đơn của khách cập nhật đúng trạng thái.

## Cấu trúc chính

```text
src/app/                 Trang khách, admin, nhân sự, API routes
src/components/          UI khách, admin, nhân sự
src/lib/db/              SQLite + Supabase repository
src/lib/push.ts          Web Push thông báo
src/lib/storage.ts       Lưu ảnh menu (Supabase Storage / local)
supabase/schema.sql      Schema, RLS, RPC, bucket
scripts/seed.ts          Menu và vé demo
```
