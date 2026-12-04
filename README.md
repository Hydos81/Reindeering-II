# Reindeering II: Giao thời · Đặt nước theo vé

Ứng dụng web phục vụ đêm nhạc **Reindeering II: Giao thời**. Khách dùng mã vé để chọn một món nước, nhân sự check-in tại cửa, quầy pha chế nhận đơn và cập nhật trạng thái giao nước. Mỗi mã vé chỉ được dùng một lần.

Trang khách: `/` · Quản trị: `/admin` · Theo dõi đơn: `/order/[token]` · Nhân sự: `/staff/order/[id]`

## Tính năng chính

- **Khách**: nhập tên, chỗ ngồi và tối đa 10 mã vé; xem menu theo nhóm; mỗi vé chọn đúng một món; theo dõi trạng thái đơn nước.
- **Check-in**: vé phải được nhân sự check-in trước khi đặt nước; mỗi vé một món; sau khi đặt, vé không dùng lại.
- **Nhân sự**: mở liên kết được ký sẵn để xem đơn và cập nhật `Chờ làm → Đã xong món → Đã giao món`.
- **Quản trị**: thống kê, quản lý khách & vé, check-in, nhập danh sách hàng loạt, CRUD thực đơn kèm ảnh, theo dõi đơn nước, cấu hình kết nối.
- **Thông báo đẩy**: thiết bị quản trị nhận thông báo khi có đơn nước mới, kể cả khi trình duyệt đang đóng.
- **Google Sheets**: nhập vé từ Sheet vào web, hoặc đẩy vé bán offline về Sheet để gửi email xác nhận.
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

### 2. Quản lý khách & vé

Trang **Khách & vé** (`/admin/tickets`) gồm:

- Thống kê tổng vé, đã check-in, đã đặt nước, đơn chờ làm.
- Tìm kiếm theo mã vé, tên khách hoặc số điện thoại.
- Lọc: tất cả, đã check-in, chưa check-in, đã đặt nước, chưa đặt nước.
- Phân trang 50 vé mỗi trang.

**Thêm và sửa vé**

- Thêm vé mới với tên khách, số lượng (1–50), email, số điện thoại và ghi chú.
- Hệ thống tự cấp mã dạng `RDR-XXX`; mã không chỉnh sửa được.
- Sửa thông tin khách, email, số điện thoại, ghi chú.
- Xoá vé chưa đặt nước. Vé đã đặt nước phải **hoàn tác đơn** trước khi xoá.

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

**Nhập danh sách vé**

Mở **Nhập danh sách** để dán dữ liệu từ Google Sheets hoặc CSV/TSV. Thứ tự cột:

```text
Tên khách | SĐT | Email | Số lượng vé | Ghi chú
```

- Hỗ trợ TSV, CSV, dấu `;`, có hoặc không có dòng tiêu đề.
- Tự nhận diện tiêu đề tiếng Việt/tiếng Anh như `Tên khách`, `SĐT`, `Email`, `Số lượng`, `Ghi chú`.
- Mỗi dòng tạo tối đa 50 vé; mỗi lần nhập tối đa 2.000 vé.
- Khách đã tồn tại được cập nhật thông tin nhưng không mất check-in hay đơn đã đặt.
- Có nút tải tệp CSV mẫu.
- Kết quả báo số vé thêm mới, cập nhật, bỏ qua và danh sách cảnh báo.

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
- Mỗi đơn có hai liên kết có thể sao chép:
  - Link theo dõi dành cho khách.
  - Link cập nhật dành cho nhân sự (có token ký, hết hạn sau 30 ngày).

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
- Mỗi đơn nước mới gửi thông báo tới tất cả thiết bị đã đăng ký; bấm vào thông báo mở `/admin/orders`.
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
- Khi phiên hết hạn, biểu tượng mở lại trang khách.
- Đăng nhập bị giới hạn 10 lần/phút mỗi IP.
- Các API quản trị đều yêu cầu cookie hợp lệ.
- Link nhân sự dùng token ký riêng, không cần đăng nhập.
- Webhook Google Sheets xác thực bằng `SHEETS_WEBHOOK_SECRET`.
- Các endpoint khách có giới hạn tần suất riêng (kiểm tra vé, tạo đơn, giữ chỗ, giải phóng chỗ).
- Supabase chỉ truy cập từ server bằng service role key; RLS bật và không có policy công khai.

### 8. Google Sheets

**Cách 1 — Dán trực tiếp vào web**

Vào **Khách & vé → Nhập danh sách**, dán vùng dữ liệu từ Google Sheets. Hệ thống tự cấp mã vé và cập nhật khách đã có.

**Cách 2 — Apps Script đẩy vé vào web**

File mẫu: `public/google-apps-script/Code.gs` (tải tại `/google-apps-script/Code.gs`).

1. Mở Google Sheet → **Tiện ích mở rộng → Apps Script**.
2. Dán nội dung `Code.gs`.
3. Vào **Cài đặt dự án → Thuộc tính tập lệnh**, thêm:
   - `WEBHOOK_URL`: `https://<tên-miền>/api/integrations/sheets` (xem tại `/admin/connect`).
   - `WEBHOOK_SECRET`: trùng với `SHEETS_WEBHOOK_SECRET` trên server.
   - `SHEET_NAME` (không bắt buộc): tên tab cần đồng bộ.
4. Lưu và chạy `setup()` một lần để cấp quyền và thêm các cột hệ thống.
5. Chạy `installFormTrigger()` để xử lý phản hồi mới ngay khi có.
6. Chạy `installRetryTrigger()` để tự thử lại các dòng lỗi mỗi 15 phút.
7. Menu **Vé Reindeering** trong Sheet có các lệnh thủ công: đồng bộ & gửi vé, thử lại dòng lỗi, cài trigger.

Script ghi mã vé vào cột **Mã vé (hệ thống)**, cập nhật **Trạng thái gửi mail** và gửi email xác nhận cho khách.

**Cách 3 — Đẩy vé bán offline về Sheet**

Vào **Kết nối → Đồng bộ vé từ Google Sheets**, triển khai Apps Script thành **Ứng dụng web**:

- **Triển khai → Triển khai mới → Ứng dụng web**.
- Thực thi: **Tôi**.
- Truy cập: **Bất kỳ ai**.
- Dán URL kết thúc bằng `/exec` vào ô cấu hình và lưu.

Khi đó, vé tạo tay trên web **có email** sẽ được đẩy về Sheet và gửi email xác nhận bán offline (không kèm địa chỉ nhận hàng, thời gian nhận, phí ship hay số tiền thanh toán khi nhận hàng). Vé không có email sẽ bỏ qua bước này.

Email xác nhận gửi tới địa chỉ khách khai trong form; nếu khách không có email, bản sao được gửi tới `ADMIN_EMAIL` trong `Code.gs`. Google Apps Script phải gọi được URL công khai; `localhost` không hoạt động.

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
- Tạo 10 vé demo `RDR-001`…`RDR-010`, tất cả đã check-in và sẵn sàng đặt nước.
- Chạy lại sẽ hoàn tác đơn của vé demo, giải phóng chỗ giữ và đảm bảo check-in để thử nghiệm nhiều lần.

### Dữ liệu cục bộ

- SQLite: `data/app.db`
- Ảnh menu tải lên: `public/uploads/`
- Sao lưu: dừng server rồi sao chép `data/app.db` (và `public/uploads` nếu dùng ảnh cục bộ).

## Sử dụng nhanh

1. Đăng nhập `/admin` → **Khách & vé** → nhập danh sách hoặc tạo vé.
2. Khi khách đến, bấm **Check-in** trên vé tương ứng.
3. Khách mở trang chủ, nhập tên, chỗ ngồi, mã vé và chọn món.
4. Đơn mới xuất hiện trong **Đơn nước** và gửi thông báo đẩy tới thiết bị quản trị đã đăng ký.
5. Quầy bấm **Xong món**, sau đó bấm **Giao món**.
6. Khách theo dõi trạng thái tại link được trả về sau khi gửi đơn.

## Biến môi trường

| Biến | Bắt buộc | Mô tả |
| --- | --- | --- |
| `NEXT_PUBLIC_APP_URL` | Production | URL công khai, dùng tạo link trong webhook, thông báo đẩy và Apps Script. |
| `ADMIN_PASSWORD` | Production | Mật khẩu `/admin`. Production không cho đăng nhập nếu thiếu. |
| `ADMIN_SESSION_SECRET` | Production | Chuỗi bí mật ký cookie đăng nhập, tối thiểu 16 ký tự. |
| `STAFF_ACTION_SECRET` | Production | Chuỗi bí mật ký link cập nhật đơn cho nhân sự, tối thiểu 16 ký tự. |
| `SHEETS_WEBHOOK_SECRET` | Production (khi dùng Sheets) | Mã bí mật Apps Script gửi kèm. Bắt buộc trong production — không có giá trị mặc định. |
| `NEXT_PUBLIC_SUPABASE_URL` | Production | URL project Supabase. |
| `SUPABASE_SERVICE_ROLE_KEY` | Production | Service role key — chỉ đặt trên server. |
| `SUPABASE_STORAGE_BUCKET` | Không | Mặc định `menu-images`. |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Production | Khoá công khai VAPID cho Web Push. |
| `VAPID_PRIVATE_KEY` | Production | Khoá bí mật VAPID — chỉ đặt trên server. |
| `VAPID_SUBJECT` | Không | `mailto:` liên hệ của ban tổ chức. |
| `SQLITE_PATH` | Không | Mặc định `data/app.db`. |
| `NEXT_PUBLIC_EVENT_NAME` | Không | Tên sự kiện (mặc định `Reindeering II: Giao thời`). |
| `NEXT_PUBLIC_EVENT_VENUE` | Không | Địa điểm (mặc định `Trường Nguyễn Khuyến`). |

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
| `POST /api/admin/tickets/bulk` | Nhập danh sách vé từ văn bản hoặc mảng dòng. |
| `POST /api/admin/tickets/bulk-actions` | Check-in, bỏ check-in, hoàn tác, xoá hàng loạt. |
| `POST /api/admin/upload` | Tải ảnh món lên Supabase Storage hoặc máy chủ. |
| `POST /api/admin/sheets-app` | Lưu/kiểm tra URL Apps Script Web App. |
| `/api/admin/push/*` | Đăng ký, huỷ đăng ký và gửi thông báo thử. |
| `GET /api/staff/order/[id]` | Thẻ đơn cho nhân sự; yêu cầu token ký trong link. |
| `POST /api/staff/order/[id]/status` | Cập nhật trạng thái đơn bằng token nhân sự. |
| `POST /api/integrations/sheets` | Webhook Google Sheets, xác thực bằng secret. |

## Kiểm tra & triển khai

```bash
npm run lint
npm run build
npm start
```

Production cần Supabase vì filesystem trên Vercel không bền vững. Đặt `NEXT_PUBLIC_APP_URL` thành tên miền thật trước khi cấu hình Apps Script và thông báo đẩy.

Sau khi deploy, kiểm tra lại:

- Đăng nhập admin bằng `ADMIN_PASSWORD` mạnh.
- Ảnh menu tải lên thành công vào Supabase Storage.
- Bật thông báo đẩy trên thiết bị quản trị và gửi thử.
- Đồng bộ thử Google Sheets.
- Check-in, đặt nước, xong món và giao món.
- Trang theo dõi đơn của khách cập nhật đúng trạng thái.

## Cấu trúc chính

```text
src/app/                 Trang khách, admin, nhân sự, API routes
src/components/          UI khách, admin, nhân sự
src/lib/db/              SQLite + Supabase repository
src/lib/push.ts          Web Push thông báo
src/lib/storage.ts       Lưu ảnh menu (Supabase Storage / local)
src/lib/sheets-app.ts    Đẩy vé offline về Apps Script
supabase/schema.sql      Schema, RLS, RPC, bucket
scripts/seed.ts          Menu và vé demo
public/google-apps-script/Code.gs
```
