# 003 · Kịch bản kiểm thử sau triển khai

Chuẩn bị hai tài khoản thử và hai ngữ cảnh trình duyệt độc lập. Đồng hồ kiểm thử điều khiển được trong backend test để chạm đúng hạn. Lượt Supabase dev dùng một backend thử riêng, tắt lịch quét nền của tiến trình thử, seed theo ID của lượt chạy và dọn theo quan hệ phụ thuộc. Dùng proxy web cùng origin và bí mật cổng ở phía backend.

| Kịch bản | Kiểm tra trên web và đối chiếu sau thao tác |
|---|---|
| SC-01 · AC-01, 02, 05, 09 | Đăng nhập từ đầu, chọn sự kiện, suất và A01, trả đủ rồi tải lại. Đóng trình duyệt, đăng nhập lại từ trang đầu và tìm vé bằng tên sự kiện, giờ và số ghế. Đếm đúng 1 vé, 1 chứng từ áp dụng và chủ ghế khớp. |
| SC-02 · AC-02, 03, 04 | Minh mở danh sách trước khi Lan giữ. Minh chọn A01 rồi thấy ghế đã bận, có thể giữ A02. Trước khi chọn lại, yêu cầu thất bại tạo 0 đơn. A01 suất còn lại vẫn trống. Kiểm riêng sự kiện chưa mở bán và suất đã kín. |
| SC-03 · AC-06, 07, 08 | Thử FAILED rồi trả lại trước hạn cũ; PENDING rồi tải lại, mất mạng và kết nối lại. Đúng hạn thấy EXPIRED, mã lần thử và 0 vé. Minh giữ lại ghế; gửi kết quả thu muộn, Lan thấy SUCCESS, đối soát, 0 vé; chủ ghế vẫn là Minh. |
| SC-04 · AC-09, 10 | Lan đăng xuất, Minh dùng lại trình duyệt, thử Back và mở đường dẫn của Lan. Danh sách và trang chi tiết không hiện dữ liệu Lan. Cho JWT hết hạn, đăng nhập lại và tìm đơn từ đầu. Thử thêm tài khoản chưa có đơn. |

Các lệnh dự kiến sau khi hoàn thành task: trong `backend/` chạy `.\mvnw.cmd '-Dtest.postgres.image=postgres:17.12-alpine' clean verify`; trong `frontend/` chạy `npm ci`, `npm run test:unit`, `npm run build` và `npm run test:e2e`. Chạy lại T018 cho hồi quy 002. Ghi môi trường, mã commit, kết quả từng SC, số đơn/vé và kết quả dọn trước khi duyệt chặng 3.

## Mốc 1 · Chạy web với backend thật

1. Khởi động backend với PostgreSQL phát triển và cấu hình JWT của project Supabase dành cho khách thử. Flyway áp dụng V4 khi khởi động. [Hướng dẫn backend](../../backend/README.md)
2. Khi dùng database thử trống, có thể thêm một sự kiện có hai suất ngày mai và một sự kiện chưa mở bán bằng đoạn SQL dưới đây. Chạy một lần cho mỗi bộ dữ liệu mẫu. Dữ liệu này phục vụ demo danh mục tại mốc 1.
3. Khởi động Vite, đăng nhập bằng tài khoản khách có sẵn và chọn sự kiện. Với bộ mẫu, chọn được 19:00 hoặc 21:00 theo giờ Việt Nam. Chọn sự kiện còn lại để kiểm tra trạng thái chưa mở bán. [Hướng dẫn frontend](../../frontend/README.md)

```sql
WITH concert AS (
    INSERT INTO booking_app.events (id, name)
    VALUES (gen_random_uuid(), 'Đêm nhạc mùa hạ')
    RETURNING id
), tomorrow AS (
    SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + 1 AS day
)
INSERT INTO booking_app.event_sessions (id, event_id, starts_at, sale_status)
SELECT gen_random_uuid(), concert.id,
       (tomorrow.day + slot.local_time) AT TIME ZONE 'Asia/Ho_Chi_Minh', 'OPEN'
FROM concert CROSS JOIN tomorrow CROSS JOIN (VALUES (TIME '19:00'), (TIME '21:00')) AS slot(local_time);

INSERT INTO booking_app.events (id, name) VALUES (gen_random_uuid(), 'Chương trình sắp mở bán');
```

### Bằng chứng mốc 1

Trên PostgreSQL 17.12 cục bộ, một lần chạy qua hai bản Spring Boot đã tạo đơn A01 bằng API của bản V3, nâng cùng database lên V4 rồi đọc lại mã đơn cũ qua HTTP. Chủ đơn nhận 200 với đúng A01 và trạng thái PENDING_PAYMENT. Bài hồi quy tự động còn kiểm tra đơn đã xác nhận trước V4.

Trên Edge, trình duyệt đã đăng nhập với nhà cung cấp Auth thử cục bộ, gọi Vite proxy và backend thật, chọn được hai suất theo giờ Việt Nam, chọn sự kiện chưa mở bán, tải lại phiên rồi đăng xuất. Hai bài kiểm tra dùng database Docker riêng cho lượt chạy. Migration trên Supabase dev thuộc bước nghiệm thu môi trường ở mốc 5.

## Mốc 2 · Hai khách cùng chọn A01

Khởi động backend và web như mốc 1. Trong PostgreSQL phát triển, chạy [fixture mốc 2](../../backend/src/test/resources/fixtures/seat-selection-demo.sql). Mỗi lần chạy tạo một sự kiện riêng với A01 và A02 ở cả hai suất ngày mai, lúc 19:00 và 21:00 theo giờ Việt Nam. Lấy tên sự kiện đầy đủ từ dòng `NOTICE`. Giá mẫu 150.000,50 VND dùng để kiểm tra hiển thị cả phần lẻ của giá gốc.

1. Lan và Minh đăng nhập ở hai hồ sơ trình duyệt riêng. Mở cùng sự kiện và chọn A01 của suất 19:00 trước khi bấm giữ.
2. Cả hai bấm **Giữ ghế**. Một người nhận đơn và đồng hồ đếm ngược. Người còn lại nhận thông báo ghế đã có người giữ, thấy A01 bị khóa và vẫn chọn được A02. Với suất 21:00, A01 vẫn còn trống.
3. Tải lại trang của người thắng. Kiểm tra số ghế, giá chốt và hạn gốc. Khi về 0 hoặc trở lại tab, trang đọc trạng thái từ backend. Từ hạn giữ, đơn còn chờ phải hiển thị hết hạn.

### Chạy phép thử hai trình duyệt

Bài [Playwright tích hợp](../../frontend/integration/seat-contention.spec.ts) dùng hai danh tính khác nhau và gửi yêu cầu giữ qua backend đang chạy. Chọn một sự kiện vừa tạo cho mỗi lượt vì bài thử thực sự tạo đơn. Cấp các biến sau cho tiến trình thử:

| Biến môi trường | Giá trị |
|---|---|
| `BOOKING_WEB_BASE_URL`, `BOOKING_WEB_EVENT` | URL web thử và tên sự kiện từ fixture |
| `BOOKING_WEB_LAN_EMAIL`, `BOOKING_WEB_LAN_PASSWORD` | Tài khoản thử thứ nhất |
| `BOOKING_WEB_MINH_EMAIL`, `BOOKING_WEB_MINH_PASSWORD` | Tài khoản thử thứ hai |

Trong `frontend/`, chạy `npx playwright test --config integration/playwright.config.ts`. Có thể đặt `PLAYWRIGHT_CHANNEL=msedge` để dùng Edge. Chỉ truyền thông tin đăng nhập vào tiến trình kiểm thử. Với database dùng một lần, xóa database thử sau khi đã đối chiếu kết quả.

### Bằng chứng mốc 2

Hai phiên Edge dùng hai danh tính thử riêng, Vite, Spring Boot và PostgreSQL 17.12 trên Docker. Hai yêu cầu cùng giữ A01 suất 19:00 trả đúng một 201 và một 409 SEAT_HELD. Người thắng tải lại đúng đơn và hạn ban đầu, đồng hồ tiếp tục giảm. Người còn lại thấy A01 bị khóa, vẫn chọn được A01 ở suất 21:00 và giữ A02 ở suất 19:00. Bài kiểm tra HTTP đối chiếu PostgreSQL xác nhận yêu cầu thua tạo 0 đơn cho khách đó.

Một lượt riêng dùng hạn 24 giây: đóng tab sau khi giữ ghế, mở tab mới với cùng danh tính rồi chờ đến hạn. Trang đọc lại đúng đơn, nhận EXPIRED từ backend và hiển thị “Đã hết hạn”. Toàn bộ 50 test backend đạt, gồm giá chốt, quyền xem, đơn cũ và khả năng chọn lại ghế đã hết hạn trước lượt quét nền.

## Mốc 3 · Thanh toán mô phỏng và nhận vé

1. Dùng database thử riêng và cấu hình JWT như mốc 1, rồi thêm sự kiện và ghế bằng fixture của mốc 2. Trong shell chạy backend, đặt các biến dưới đây trước khi khởi động Spring Boot.

   ```powershell
   $env:SPRING_PROFILES_ACTIVE = 'dev'
   $env:BOOKING_MOCK_GATEWAY_SECRET = [guid]::NewGuid().ToString()
   $env:BOOKING_MOCK_GATEWAY_WEB_OUTCOME = 'SUCCESS'
   ```

2. Trong shell chạy Vite, đặt `$env:VITE_ENABLE_MOCK_CHECKOUT = 'true'`. Đăng nhập, giữ A01 rồi bấm **Thanh toán mô phỏng**. Kiểm tra có trạng thái **Đã thu tiền**, đơn **Đã xác nhận**, một vé A01 và mã vé vẫn giữ nguyên sau khi tải lại.
3. Để thử thất bại và thử lại trong hạn, chạy backend với `BOOKING_MOCK_GATEWAY_WEB_OUTCOME=FAILED`, giữ ghế rồi trả thử một lần. Đổi cấu hình sang `SUCCESS` và khởi động lại backend trên cùng database khi hạn giữ còn hiệu lực. Bấm **Thử lại thanh toán mô phỏng**, kiểm tra có hai mã lần thử và một vé.
4. Để thử kết quả chưa rõ, chạy backend với `PENDING`. Tải lại đơn sau khi thanh toán, kiểm tra mã lần thử và nút **Cập nhật kết quả**. Chờ hết hạn rồi để Minh giữ lại A01. Trong môi trường thử, khởi động lại backend với `SUCCESS` và gửi lại thao tác mô phỏng cho đúng lần thử cũ bằng phiên của Lan. Sau khi cập nhật, đơn Lan vẫn hết hạn và có 0 vé, còn khoản đã thu có mã tra cứu đối soát.

Trình duyệt gửi mã đơn và mã lần thử. Kết quả mô phỏng được điều khiển bằng cấu hình backend. API kích hoạt chỉ có trong profile `dev` hoặc `test` khi đã cấu hình bí mật cổng. Flyway V4 đã có đủ bảng cho mốc này vì backend ghi chứng từ qua luồng xác minh và lưu kết quả của 002.

### Bằng chứng mốc 3

Trên Windows, Maven verify chạy 53 test với PostgreSQL 17.12 trong Docker. Vitest chạy 16 test, bản Vite production build thành công và smoke test Playwright trên Edge đạt.

Lượt tích hợp dùng Edge, Vite, Spring Boot và PostgreSQL 17.12 với JWT thử cục bộ. Lan thử lại từ FAILED sang PENDING với hạn giữ gốc. Phát lại lần thử đã kết thúc sau khi khởi động lại backend giữ nguyên mã chứng từ và thời điểm cổng. Profile prod trả 404 cho endpoint mô phỏng. Sau khi đưa đơn đến hạn trong database thử, Lan thấy mã lần thử và 0 vé. Minh giữ lại A01 trước khi hệ thống nhận kết quả thu muộn của Lan. Sau đối soát, Lan vẫn có 0 vé và Minh vẫn giữ A01. Ở suất 21:00, chủ động ngắt phản hồi mô phỏng sau khi backend xử lý vẫn cho thấy đúng một vé A01 và giữ nguyên mã vé sau tải lại.

Xem [bằng chứng Supabase dev ở mốc 5](#kết-quả-nghiệm-thu).

## Mốc 4 · Tìm lại đơn và vé

1. Chạy backend và Vite như mốc 3. Đăng nhập bằng Lan, giữ và thanh toán A01 của suất 19:00. Ghi lại mã vé ở trang chi tiết.
2. Đóng trình duyệt rồi mở một hồ sơ mới, đăng nhập lại bằng Lan và bấm **Đơn/vé của tôi**. Tìm lại đơn theo sự kiện, ngày giờ và ghế. Mở đơn và kiểm tra mã vé. Đơn đã hết hạn cũng xuất hiện trong danh sách và có thể mở để tra kết quả thanh toán.
3. Sao chép đường dẫn chi tiết của Lan, đăng xuất rồi đăng nhập bằng Minh trên cùng trình duyệt. Kiểm tra mục Đơn/vé, mở lại đường dẫn của Lan và dùng nút Back của trình duyệt. Minh chỉ thấy lịch sử của mình và nhận thông báo không tìm thấy khi mở đơn của Lan.
4. Trên database thử, mô phỏng mất phản hồi khi giữ A01 của một suất còn ghế. Nếu backend đã tạo đơn, web tra lịch sử và hiện **Mở đơn hiện có** cho đúng ghế và suất.

Bài Playwright `frontend/e2e/account-switch.spec.ts` kiểm hết phiên, xóa dữ liệu trình duyệt, mở lại vé và trả phản hồi Lan sau khi Minh đã đăng nhập. Trong `frontend/` chạy `npm run test:e2e -- account-switch.spec.ts`. Có thể đặt `PLAYWRIGHT_CHANNEL=msedge` để dùng Edge.

### Bằng chứng mốc 4

Maven verify đạt 56 test với PostgreSQL 17.12 trong Docker. Vitest đạt 18 test, Vite production build thành công và Playwright chạy 3 bài trên Edge.

Lượt tích hợp dùng Edge, Vite, Spring Boot, PostgreSQL 17.12 và hai JWT thử cục bộ. Lan tạo một vé A01 suất 19:00. Khi phản hồi giữ A01 suất 21:00 bị ngắt sau khi backend trả 201, lịch sử tìm đúng đơn đó và web chỉ gửi một yêu cầu giữ. Trong hồ sơ trình duyệt mới, Lan đăng nhập lại, thấy suất 21:00 hết hạn và mở lại đúng mã vé của suất 19:00. Sau khi Minh đăng nhập trên cùng hồ sơ, phản hồi lịch sử của Lan được gửi tới muộn. Minh thấy 0 đơn/vé của Lan khi phản hồi tới, khi mở link cũ và khi dùng Back. API chi tiết và tổng hợp thanh toán đều trả 404 khi Minh dùng mã đơn của Lan.

Xem [bằng chứng Supabase dev ở mốc 5](#kết-quả-nghiệm-thu).

## Mốc 5 · Hồi quy và nghiệm thu trên Supabase dev

Mở PowerShell tại thư mục dự án. Với các test cục bộ, bật Docker và dùng Node, JDK theo hướng dẫn của repo.

```powershell
Push-Location backend
.\mvnw.cmd '-Dtest.postgres.image=postgres:17.12-alpine' clean verify
Pop-Location
Push-Location frontend
npm ci
npm run test:unit
npm run build
npm run test:e2e
Pop-Location
```

Cấp cấu hình JDBC/Flyway, mã project dev và hai JWT còn hạn theo [hướng dẫn 001](../001-session-seat-hold/quickstart.md). Kết nối PostgreSQL ở chế độ `verify-full` với CA Supabase phù hợp. Cho tiến trình kiểm thử thêm các biến sau.

| Biến của tiến trình | Giá trị |
|---|---|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | URL và khóa public của cùng project dev, dùng để đăng nhập thật trong trình duyệt |
| `BOOKING_WEB_LAN_EMAIL`, `BOOKING_WEB_LAN_PASSWORD` | Tài khoản Supabase Auth dành cho Lan |
| `BOOKING_WEB_MINH_EMAIL`, `BOOKING_WEB_MINH_PASSWORD` | Tài khoản Supabase Auth dành cho Minh |
| `PLAYWRIGHT_CHANNEL` | Có thể đặt `msedge` để dùng Edge đã cài. Nếu bỏ trống, cài Chromium bằng `npx playwright install chromium` trong `frontend/`. |

Trong `backend/` chạy các test chủ động bật cho Supabase.

```powershell
.\mvnw.cmd '-Dtest=SupabaseSeatHoldIT,SupabaseBookingPaymentIT' test
.\mvnw.cmd '-Dtest=SupabaseWebBookingIT' test
```

Bài web dùng Spring Boot profile `test` và Vite trên loopback. Trình duyệt đăng nhập qua Supabase Auth, còn các API giữ ghế, thanh toán và lịch sử dùng PostgreSQL dev. Cổng mô phỏng trả PENDING trước khi bài thử gửi kết quả có chữ ký. Ca thu muộn đặt đồng hồ của tiến trình thử đúng hạn gốc. Ca mất phiên dùng phản hồi 401 thật từ API khi gửi JWT không hợp lệ, rồi đăng nhập lại qua Supabase Auth. Các thiết lập này chỉ dùng trong lần chạy thử.

Mỗi lượt tạo sự kiện và suất theo mã riêng. Sau khi đối chiếu dữ liệu đã commit với giao diện, test dọn các bản ghi theo ID của fixture và xác nhận số dòng còn lại. Lượt chạy mặc định của Maven và Playwright dùng dữ liệu cục bộ.

### Kết quả nghiệm thu

Lượt web hoàn tất lúc 00:59:12 ngày 08/12/2026 (UTC+7). Mã ứng dụng đã kiểm tra là `49a0e31` trên `develop`. Bộ nghiệm thu nằm trong cùng PR với tài liệu này. Môi trường gồm Edge, Vite và Spring Boot cục bộ, hai tài khoản Supabase Auth Lan và Minh, cùng PostgreSQL 17.12 của project `event-ticket-booking-dev`. JDBC dùng Session pooler với CA Supabase và `verify-full`.

| Task | Kết quả |
|---|---|
| T018 | Maven clean verify đạt 56/56 test trên Testcontainers PostgreSQL 17.12. Supabase dev đạt 1/1 ca giữ ghế 001 và 3/3 ca thanh toán 002, gồm đúng hạn, thu muộn và thử lại kèm thu thừa. Flyway nâng schema `booking_app` từ V3 lên V4 và chạy validate thành công. |
| T019 | Vitest đạt 18/18, Vite production build thành công, Playwright smoke trên Edge đạt 3/3. Playwright chạy thêm 4/4 kịch bản SC qua Spring Boot và Supabase dev, dùng hai ngữ cảnh độc lập cho tranh ghế và một ngữ cảnh dùng chung cho đổi tài khoản. |
| T020 | 4/4 kịch bản đạt trên Supabase Auth và database dev. SQL đối chiếu vé, chứng từ, trạng thái và chủ ghế. Fixture `web003-a46e4c65-1b0c-4862-9846-0a480603a113` tạo 6 đơn thử. Sau dọn theo ID của lượt chạy, truy vấn xác nhận 0 dòng fixture còn lại. |

| Kịch bản | Tiêu chí | Kết quả quan sát trên web và đối chiếu PostgreSQL |
|---|---|---|
| SC-01 · Đạt | AC-01, AC-02, AC-04, AC-05, AC-09 | Lan thấy đúng suất 19:00 và 21:00, A01 và giá 150.000,50 VND. Sự kiện trống và suất kín hiện thông báo tương ứng. Tải lại đơn giữ vẫn có hạn và giá ban đầu. Sau thanh toán, Lan đăng nhập trong hồ sơ trình duyệt mới và mở lại đúng mã vé từ mục Đơn/vé. SQL xác nhận A01 đã bán cho đơn Lan, đúng 1 chứng từ áp dụng và đúng 1 vé trùng mã trên web. |
| SC-02 · Đạt | AC-02, AC-03 | Hai phiên cùng bấm giữ A01 suất 19:00 trả một 201 và một 409 `SEAT_HELD`. Minh thắng lượt này. Lan thấy A01 bị khóa và giữ được A02. SQL có đúng một đơn cho A01 suất 19:00, thuộc Minh, và 0 đơn A01 ở suất 21:00. |
| SC-03 · Đạt | AC-06, AC-07, AC-08 | Sau FAILED, Lan thử lại bằng mã khác với cùng hạn. Khi PENDING, web khóa mở lần mới. Sau mất kết nối khi đọc kết quả, tải lại hoặc mở tab mới vẫn tìm được mã lần thử. Đúng hạn, đơn hiện EXPIRED, kết quả chưa rõ và 0 vé. Khi cổng báo đã thu, đơn vẫn EXPIRED, có 1 khoản HOLD_EXPIRED để đối soát, 0 chứng từ áp dụng và 0 vé. SQL xác nhận Minh giữ A01. |
| SC-04 · Đạt | AC-10 và đăng nhập lại sau 401 | Lan đăng nhập lại qua Supabase Auth sau khi API từ chối JWT, rồi mở đúng vé. Minh đăng nhập trên cùng trình duyệt và thấy 0 đơn/vé của Lan dù phản hồi cũ của Lan tới muộn. Link cũ trả 404 và Back vẫn hiện thông báo không tìm thấy. SQL xác nhận đúng 1 vé và 1 chứng từ áp dụng của Lan cho ca này. |
