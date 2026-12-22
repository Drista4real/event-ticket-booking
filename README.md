# Event Ticket Booking System

Ứng dụng đặt vé theo số ghế cho từng suất diễn, dùng React, TypeScript, Spring Boot và PostgreSQL trên Supabase. Bản demo dùng tài khoản cấp sẵn và cổng thanh toán mô phỏng. Mỗi đơn giữ từ 1 đến 6 ghế cùng suất, có một hạn giữ và một lần thanh toán cho cả nhóm. Mỗi ghế được cấp một vé riêng.

[Mở bản demo](https://event-ticket-booking-demo.onrender.com/) · [Lộ trình và kết quả nghiệm thu 001–008](docs/mvp-roadmap.md) · [Quy ước đóng góp](AGENTS.md)

## Thử theo vai trò

| Vai trò | Thao tác |
|---|---|
| Khách mua vé | Tìm theo tên, danh mục hoặc địa điểm, kể cả khi gõ không dấu. Lọc theo tỉnh/thành và lịch, chọn suất, chọn tối đa 6 ghế, kiểm tra tổng tiền, đăng nhập rồi giữ ghế. Thanh toán thử trong hạn rồi mở lại vé trong **Đơn của tôi**. |
| Người tổ chức | Vào **Sự kiện của tôi**, tạo bản nháp, nhập danh mục và địa điểm, thêm ảnh, lịch, giá và số ghế. Xuất bản rồi xem số ghế trống, đang giữ và đã bán theo suất. |
| Quản trị viên | Vào [Quản trị sự kiện](https://event-ticket-booking-demo.onrender.com/admin), tìm theo tên hoặc mã, thay hoặc gỡ ảnh bìa, ngừng bán, mở bán lại và xem lịch sử quyết định. |

Nếu demo vừa khởi động, chờ tối đa hai phút rồi kiểm tra [trạng thái ứng dụng](https://event-ticket-booking-demo.onrender.com/healthz) và [danh mục công khai](https://event-ticket-booking-demo.onrender.com/api/v1/catalog/events). Khi ứng dụng trả `UP` và danh mục trả `[]`, kiểm tra lịch suất tương lai và trạng thái mở bán. Xem [hướng dẫn vận hành demo](specs/004-shared-demo/quickstart.md).

## Đặt nhiều ghế trong một đơn

Chọn lại ghế để bỏ chọn. Nếu có ghế vừa đổi giá hoặc bị người khác giữ, cả yêu cầu sẽ bị từ chối. Xem lại nhóm ghế trước khi gửi lại. Khi hết hạn, cả nhóm được trả về kho ghế.

Xem [đặc tả 010](specs/010-multi-seat-booking/spec.md) và [hướng dẫn kiểm tra, nâng cấp V12](specs/010-multi-seat-booking/quickstart.md).

## Vé QR và check-in

- Khách vào **Đơn của tôi → Xem vé → Hiện mã QR** tại ghế cần dùng. Giữ kín mã vào cửa. Bản sao cũng có thể được dùng nếu vé chưa qua cửa.
- Chủ sự kiện đã xuất bản hoặc quản trị viên vào chi tiết sự kiện, chọn **Check-in**, chọn suất rồi mở camera trên HTTPS hoặc localhost. Nếu không dùng được camera, nhập mã vào cửa bên dưới QR. Mã vé hiển thị trên biên nhận là mã tra cứu riêng.
- Chỉ cho khách qua khi thấy **Được vào cửa**. Mỗi vé được dùng một lần, từ 2 giờ trước đến 2 giờ sau giờ bắt đầu, tính cả hai mốc. Kiểm tra vé cần mạng. Nếu mất phản hồi, kiểm tra lại trước khi cho khách vào.

Xem [đặc tả 011](specs/011-ticket-qr-check-in/spec.md) và [hướng dẫn kiểm thử, nâng cấp V13](specs/011-ticket-qr-check-in/quickstart.md). Chạy Flyway V13 và cấp quyền runtime trước khi triển khai demo.

## Chạy kiểm thử cục bộ

Dùng PowerShell tại thư mục gốc. Backend cần JDK 25 và Docker chạy Linux containers để Testcontainers khởi tạo PostgreSQL. Frontend dùng Node.js 24. Hai bộ kiểm thử có thể chạy độc lập.

```powershell
Push-Location backend
.\mvnw.cmd verify
Pop-Location

Push-Location frontend
npm ci
npm run test:unit
npm run build
npx playwright install chromium
npm run test:e2e -- --forbid-only
Pop-Location
```

[CI](.github/workflows/ci.yml) chạy các bước trên cho PR vào `develop` hoặc `main`. Playwright tự mở Vite ở cổng 4177 và mô phỏng Auth cùng API. [Cấu hình mặc định](frontend/playwright.config.ts) loại các bài nghiệm thu Supabase và Render cần tài khoản thật.

## Chạy ứng dụng với Supabase dev

**Backend.** Cấu hình kết nối JDBC, tài khoản Flyway và JWT theo [hướng dẫn backend](backend/README.md). Dùng project phát triển riêng. Nếu dùng role runtime riêng, đối chiếu [quyền JDBC sau Flyway V8](specs/008-reopen-event-sales/quickstart.md#quyền-jdbc-sau-flyway-v8), [quyền quản lý ảnh bìa sau V9](backend/README.md#ảnh-bìa-sự-kiện-v9), [quyền lưu ảnh đại diện sau V10](backend/README.md#ảnh-đại-diện-v10) và [quyền sửa dữ liệu sự kiện sau V11](specs/009-event-discovery/quickstart.md). Trong cửa sổ PowerShell thứ nhất, chạy từ gốc repo.

```powershell
Set-Location backend
$env:SPRING_PROFILES_ACTIVE = 'dev'
$env:BOOKING_MOCK_GATEWAY_SECRET = [guid]::NewGuid().ToString()
$env:BOOKING_MOCK_GATEWAY_WEB_OUTCOME = 'SUCCESS'
.\mvnw.cmd spring-boot:run
```

**Frontend.** Trong cửa sổ thứ hai, tạo `frontend/.env.local` theo [mẫu](frontend/.env.example). Điền URL và khóa publishable của cùng project, đặt `VITE_ENABLE_MOCK_CHECKOUT=true` để thanh toán thử. Từ gốc repo, chạy các lệnh sau rồi mở địa chỉ Vite hiển thị.

```powershell
Set-Location frontend
npm ci
npm run dev
```

Vite chuyển tiếp `/api` tới backend ở cổng 8080. Xem [cấu hình frontend](frontend/README.md), [tạo sự kiện với quyền tổ chức](specs/006-organizer-publishing/quickstart.md) và [cấp quyền admin](specs/007-admin-events/quickstart.md#cấp-quyền-tra-cứu-cho-mốc-1). Trên database mới, hãy xuất bản một sự kiện có suất tương lai trước khi thử đặt vé.

## Tài liệu tính năng

| Nhóm | Đặc tả |
|---|---|
| Đặt vé | [001 · Giữ ghế theo suất](specs/001-session-seat-hold/spec.md) · [002 · Thanh toán và cấp vé](specs/002-booking-payment/spec.md) · [003 · Đặt vé trên web](specs/003-web-booking/spec.md) |
| Demo và giao diện | [004 · Demo dùng chung](specs/004-shared-demo/spec.md) · [005 · Đặt vé trên điện thoại](specs/005-mobile-booking/spec.md) |
| Tổ chức và quản trị | [006 · Xuất bản sự kiện](specs/006-organizer-publishing/spec.md) · [007 · Quản trị và ngừng bán](specs/007-admin-events/spec.md) · [008 · Mở bán lại và lịch sử](specs/008-reopen-event-sales/spec.md) |
| Khám phá | [009 · Dữ liệu sự kiện, danh mục, địa điểm và tìm kiếm](specs/009-event-discovery/spec.md) · [Quyền JDBC và kiểm tra sau V11](specs/009-event-discovery/quickstart.md) |

## Chọn tính năng 001 trong Spec Kit bằng PowerShell

Sau khi clone, mở PowerShell tại thư mục gốc `event-ticket-booking` trên nhánh `develop` đã cập nhật hoặc nhánh tính năng chứa thư mục `specs/001-session-seat-hold`.

```powershell
$env:SPECIFY_FEATURE_DIRECTORY = 'specs/001-session-seat-hold'
./.specify/scripts/powershell/check-prerequisites.ps1 -RequireSpec -Json
```

Khi thành công, `FEATURE_DIR` trỏ tới thư mục có `spec.md` và `plan.md`. Để làm việc với tính năng khác, thay giá trị `SPECIFY_FEATURE_DIRECTORY` bằng thư mục tương ứng trong `specs/`.
