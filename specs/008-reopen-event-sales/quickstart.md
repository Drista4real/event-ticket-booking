# 008 · Phiếu nghiệm thu mở bán lại

Dùng sau khi triển khai từng mốc. Các kết quả dưới đây là điều kiện cần đạt. [Đặc tả](spec.md) · [Các task](tasks.md)

## Kiểm thử cục bộ

Chuẩn bị JDK 25, Docker đang chạy cho Testcontainers, Node 24 và trình duyệt Playwright. Từ gốc repo chạy bằng PowerShell.

```powershell
Push-Location backend
.\mvnw.cmd verify
Pop-Location

Push-Location frontend
npm ci
npm run test:unit
npm run build
npx playwright install chromium
npm run test:e2e
Pop-Location
```

Dùng PostgreSQL thật qua Testcontainers và đồng hồ kiểm thử cho mốc đúng giờ. Dùng hai kết nối cùng điểm đồng bộ có timeout cho tranh chấp. Playwright cục bộ dùng dữ liệu trình duyệt mô phỏng theo bộ hiện có. Ca dev đi qua web, backend và Supabase Auth thật.

## Ma trận nghiệm thu

Chuẩn bị hai workshop trùng tên của Mai và An có UUID khác nhau. Cả hai đã dừng. Theo đồng hồ kiểm thử 18:30, Mai có 17:00 đã qua, 19:00 còn mở và 21:00 đóng riêng. Mỗi ca dùng sự kiện hoặc trạng thái ban đầu độc lập. Với dev, đặt lịch tương đối so với lúc chạy, hiển thị theo giờ Việt Nam.

| Ca | Cách thử và điều kiện đạt | Nơi kiểm |
|---|---|---|
| AC-01 | Admin đối chiếu mã Mai, xem trước đúng suất 19:00, xác nhận và mở lại trang chủ, ảnh, link sự kiện và link ghế cũ. Mai xuất hiện một lần, chỉ 19:00 giữ được ghế. An vẫn ẩn, link của An bị chặn. | API, web, dev |
| AC-02 | Hủy, gửi lý do rỗng hoặc trắng. Thử với phiên trống, Lan và Mai qua trang lẫn lời gọi trực tiếp. Mỗi lần có 0 quyết định mới. | API, web, dev |
| AC-03 | Xem trước lúc 18:59 rồi cho xác nhận đúng 19:00 khi đó là suất cuối. Thử riêng mọi suất đóng. Sự kiện tiếp tục ẩn, có 0 lần mở và thấy lý do. | Đồng hồ cố định, Vitest. Ca mọi suất đóng kiểm thêm trên dev |
| AC-04 | Lan giữ A01 giá 150.000 đ, dừng và mở khi còn hạn. Minh bị chặn. Xác minh tiền trước hạn cho đúng 1 vé. Kiểm thêm mã vé mua từ trước vẫn tra được. | PostgreSQL, web, dev |
| AC-05 | Cho đơn Lan hết hạn khi dừng. Minh giữ trước khi mở được 0 đơn, sau khi mở được 1 đơn. Khoản thu muộn của Lan đi đối soát, Lan có 0 vé và Minh vẫn giữ A01. | PostgreSQL, web, dev |
| AC-06 | Lần 1 cho giữ ghế lấy khóa trước, lần 2 cho lệnh mở lấy khóa trước. Chứng minh giao dịch còn lại đang đợi rồi thả khóa. Số đơn Minh tương ứng là 0 và 1, các giao dịch kết thúc trong timeout. | Hai kết nối PostgreSQL cục bộ |
| AC-07 | Bắt đầu với STOP từ V7, thử hai admin cùng mở với lý do khác nhau và phát lại khi mất phản hồi. Đăng nhập lại, đối chiếu đúng 2 dòng, đúng người và lý do thắng. | Migration, giao dịch thật, web, dev |
| AC-08 | Dừng lần 2, phát lại lệnh mở gắn với lần dừng đầu. Lịch sử vẫn 3 dòng. Tải lại và mở có xác nhận mới. Đọc lại thấy STOP, REOPEN, STOP, REOPEN theo đúng mã sự kiện. | API, web, dev |

Kiểm riêng suất đủ điều kiện nhưng toàn ghế đã bán và suất toàn ghế còn hạn giữ. Cả hai mở lại được. Đối chiếu ba số trống/đang giữ/đã bán của mỗi suất trước và sau tại cùng thời điểm nghiệp vụ. So lại một vé ngoài lượt thử, một sự kiện không có lịch sử và phạm vi danh mục demo.

## Quyền JDBC sau Flyway V8

V8 đổi tên bảng quyết định của V7 và giữ các quyền runtime đã cấp trên bảng, kể cả quyền thêm cột `stopped_at` khi cột này đổi tên thành `decided_at`. Sau khi Flyway chạy bằng tài khoản migration, cấp quyền đọc view mới và bổ sung quyền thêm `revision`, `kind`. Khối lệnh dưới đây cũng dùng được khi cấp lần đầu. Thay `booking_runtime` bằng role JDBC thật của môi trường đang nâng.

```sql
GRANT SELECT ON booking_app.event_sales_decisions, booking_app.current_event_sales_decisions TO booking_runtime;
GRANT INSERT (event_id, revision, kind, admin_subject, decided_at, reason)
    ON booking_app.event_sales_decisions TO booking_runtime;
```

View lấy quyết định theo revision và kiểm quyền của role gọi. Kiểm rằng runtime đọc được cả bảng và view, có quyền khóa dòng sự kiện như [007](../007-admin-events/quickstart.md#bổ-sung-quyền-ghi-quyết-định-cho-mốc-2) và chỉ có quyền thêm vào nhật ký. Các role `anon` và `authenticated` cần bị từ chối cả ở bảng lẫn view. Khi kiểm trên dữ liệu thật, đối chiếu một quyết định và một vé trước khi mở truy cập lại.

## Nâng cấp và nghiệm thu Supabase dev

1. Xác nhận đúng project dev ở JDBC, issuer và web. Chuẩn bị UUID theo lượt cho hai admin, hai người tổ chức và Lan/Minh. Ghi bản V7, số quyết định, nguyên văn một quyết định cũ và mã vé đối chứng. Ghi riêng quyền tạm được cấp cho lượt thử. Dùng tài khoản migration tách khỏi role chạy ứng dụng.
2. Kiểm thử đường nâng từ V7 có dữ liệu trên bản sao trước. Khi nâng dev, lưu bản phục hồi có thể kiểm tra, tạm ngưng truy cập và dừng backend V7. Áp dụng V8 bằng Flyway, chạy validate. Đối chiếu mọi dòng dừng cũ với STOP số 1, kiểm quyền bằng chính role runtime và xác nhận role trình duyệt không đọc được nhật ký. Khi còn lỗi, giữ môi trường trong bảo trì, sửa trước khi mở lại hoặc phục hồi bản V7 cùng dữ liệu trước nâng.
3. Khởi động web và backend 008 với cấu hình dev và thanh toán mô phỏng theo [hướng dẫn tích hợp 007](../007-admin-events/quickstart.md). Dùng phiên trình duyệt riêng cho các vai trò. Chạy các ca dev trong bảng trên. Dùng thời hạn thực trả về trên đơn cho Lan, ghi rõ ca biên thời gian hoặc tranh chấp nào đã đo ở PostgreSQL cục bộ.
4. Ghi SHA, môi trường, AC/SC, mã sự kiện/suất/đơn thử, số quyết định và số vé mong đợi/thực tế. Dọn bằng quyền vận hành theo đúng danh sách UUID của lượt, rút quyền tạm và đối chiếu dữ liệu còn lại với vé ngoài lượt. Ghi kết quả ở đây khi thực hiện T024.

## Kết quả mốc 1 · T001–T005

Kiểm ngày 09/12/2026 trên PostgreSQL 17.12 qua Testcontainers. Trước khi thêm migration, ca nâng cấp báo phiên bản thực tế là 7 trong khi yêu cầu phiên bản 8. Sau khi hoàn thiện migration và chuyển các truy vấn, Flyway validate đạt. Hai quyết định V7 được chuyển thành hai dòng STOP số 1 theo đúng mã sự kiện, giữ nguyên người thực hiện, lý do và thời điểm đến micro giây.

- Lan mở lại đơn và nhận đúng mã vé A01 từ trước khi nâng cấp. Minh dùng link đó nhận 404.
- Admin vẫn đọc được quyết định của người đã mất quyền quản trị. Workshop trùng tên còn mở tiếp tục xuất hiện. Giữ ghế từ một link của workshop đã dừng vẫn bị chặn.
- Dữ liệu thử có nhiều quyết định cho cùng sự kiện xác nhận trạng thái theo revision mới nhất. Danh mục, ảnh bìa, đường dẫn cũ, giữ ghế và cờ ngừng bán trên đơn cùng phản ánh trạng thái đó.
- Role trình duyệt bị từ chối khi truy cập bảng và view. Role JDBC đọc được quyết định và thêm được dòng mới sau khi cấp đúng các quyền nêu trên.

| Kiểm thử | Kết quả |
|---|---|
| Maven verify với `-Dtest.postgres.image=postgres:17.12-alpine` | 133/133 đạt, gồm nâng V7 lên V8, ngừng bán đồng thời, giữ ghế và thanh toán. |
| Vitest và Vite build | 62/62 đạt, đóng gói frontend thành công. |
| Playwright với Edge, 2 workers | 12/12 đạt. Ca đổi Lan sang Minh đạt thêm 3 lượt liên tiếp sau khi bổ sung bước chờ đăng xuất trong bài kiểm. |

## Kết quả mốc 2 · T006–T012

Kiểm ngày 09/12/2026 trên PostgreSQL 17.12 qua Testcontainers và trên Edge cục bộ. Các ca RED ban đầu báo thiếu API mở bán lại, dữ liệu xem trước và nút mở bán lại. Sau khi triển khai, cả API lẫn trình duyệt cho kết quả dưới đây.

| Ca | Kết quả |
|---|---|
| AC-01 và SC-01 | Admin đối chiếu tên, mã đầy đủ và người tổ chức, rồi mở đúng workshop của Mai. Workshop trùng tên của An vẫn ngừng bán. Trang chủ, chi tiết, ảnh và link cũ của Mai dùng lại được. Minh giữ A01 lúc 19:00 và nhận 1 đơn. Suất đã qua giờ và suất đã đóng đều trả `SESSION_CLOSED` khi gửi từ trang cũ và tạo 0 đơn. |
| AC-02 | Hủy hoặc để lý do trống không gửi yêu cầu từ form. Phiên thiếu hoặc hết hạn nhận 401, khách và người tổ chức nhận 403. Sự kiện ngoài phạm vi nhận 404. Dữ liệu nhập sai nhận 400 và không tạo quyết định. |
| AC-03 | Xem trước thấy suất cuối còn đủ điều kiện, nhưng xác nhận đúng giờ bắt đầu nhận `NO_ELIGIBLE_SESSION` và tạo 0 quyết định. Ca chỉ còn suất đóng cho cùng kết quả. Nếu suất vẫn hợp lệ theo lịch nhưng toàn bộ ghế đang giữ hoặc đã bán, admin mở được sự kiện và khách thấy đúng tình trạng ghế. |
| Xác nhận và gửi lại | Gửi lại cho cùng lần dừng trả quyết định đã ghi. Sau khi dừng lần hai, yêu cầu mở cũ bị từ chối. Xác nhận mới dùng đúng revision và mở được. Form đọc lại trạng thái sau khi mất phản hồi và bỏ phản hồi cũ khi đổi phiên. |

| Kiểm thử | Kết quả |
|---|---|
| Maven verify với `-Dtest.postgres.image=postgres:17.12-alpine` | 141/141 đạt. |
| Vitest và Vite build | 70/70 đạt và đóng gói thành công. |
| Playwright với Edge, 2 workers | 13/13 đạt, gồm ca tải lại trang chủ sau mở bán và thử cả ba link ghế. |

## Kết quả mốc 3 · T013–T017

Kiểm ngày 09/12/2026 trên PostgreSQL 17.12 qua Testcontainers và trên Edge với API và xác thực mô phỏng. Các ca hồi quy đạt với luồng xử lý hiện có. Nghiệm thu Supabase dev thuộc T023.

| Ca | Kết quả |
|---|---|
| AC-04 và SC-02 | Qua lượt ngừng và mở lại, đơn giữ ghế A01 của Lan vẫn có cùng mã đơn, giá 150.000 đ và hạn 18:43. Minh có 0 đơn mới. Lan trả lúc 18:42:59 và nhận đúng 1 vé A01, kể cả khi thông báo thu tiền được gửi lại lúc hết hạn. |
| AC-05 và SC-02 | Trong lúc ngừng bán, Minh chưa giữ được ghế. Sau khi đơn Lan hết hạn và sự kiện mở lại, Minh giữ được A01 qua cùng link cũ, có đúng 1 đơn mới với hạn riêng. Gửi hai lần cùng thông báo thu muộn của Lan ghi 1 khoản đối soát `HOLD_EXPIRED`. Lan tra lại đơn hết hạn thấy 0 vé và mã lần thanh toán. A01 vẫn thuộc lượt giữ của Minh. Vé đã cấp từ trước vẫn tra được sau khi mở lại. |
| AC-06 và SC-02 | Hai giao dịch PostgreSQL chạy đồng thời. Giữ ghế được xét trước thì Minh nhận `EVENT_SALES_STOPPED` và có 0 đơn. Mở bán có hiệu lực trước thì Minh giữ được A01 và có đúng 1 đơn. Nếu chờ khóa đến đúng giờ bắt đầu suất, Minh nhận `SESSION_CLOSED` và có 0 đơn. |
| T015 | Ở cùng thời điểm, thống kê dưới quyền người tổ chức trước khi dừng, trong lúc dừng và sau khi mở lại đều là 18 trống, 1 đang giữ, 1 đã bán cho suất 19:00. Suất 21:00 có 12 trống, 0 đang giữ, 0 đã bán. |

| Kiểm thử | Kết quả |
|---|---|
| Maven verify với `-Dtest.postgres.image=postgres:17.12-alpine` | 147/147 đạt. |
| Vitest và Vite build | 73/73 đạt và đóng gói thành công. |
| Playwright với Edge, 2 workers | 15/15 đạt, gồm hai hành trình Lan và Minh kiểm trạng thái, mã đơn, giá, hạn giữ và vé trên web. |

## Kết quả mốc 4 · T018–T024

### Hồi quy cục bộ T022

Kiểm commit `7a2f6ec84e7d6347826085f89e538919fc17c944`. Ba ca backend mới ban đầu thất bại vì API thiếu `history`. Bốn ca giao diện thất bại vì chưa hiển thị danh sách quyết định. Sau khi triển khai, cả hai bộ đều đạt.

| Kiểm thử | Kết quả |
|---|---|
| Maven verify trên PostgreSQL 17.12 qua Testcontainers | 150/150 đạt. |
| Vitest và Vite build | 74/74 đạt và đóng gói thành công. |
| Playwright trên Edge với API và xác thực mô phỏng | 16/16 đạt. Ca hai chu kỳ kiểm lịch sử 2, 3, 4 dòng, mở lại chi tiết sau khi đăng nhập và yêu cầu xác nhận mới ở lần dừng thứ hai. |

| Hồi quy | Bằng chứng cục bộ |
|---|---|
| 001 · Giữ ghế và hết hạn | `SeatHoldServiceTest`, `SeatExpiryTest`, `SeatContentionTest` giữ đúng một ghế mỗi suất, giải phóng lượt hết hạn và kiểm tranh ghế. |
| 002 · Thanh toán và đối soát | `PaymentCheckoutTest`, `PaymentDeliveryTest`, `LatePaymentTest`, `StoppedEventPaymentTest` bảo toàn hạn và giá của đơn. Kết quả gửi lại chỉ cấp một vé hoặc ghi một khoản đối soát tùy thời điểm xác minh. |
| 005 · Web khách và link cũ | Playwright kiểm sáu màn hình, chọn A01, đăng nhập để giữ ghế, tra vé sau đổi tài khoản và mở link cũ trước/sau khi admin mở lại. |
| 006 · Xuất bản và thống kê | Ca Mai xuất bản và Lan mua A01 qua Playwright đạt. `OrganizerStatsTest` đối chiếu 18 trống, 1 giữ, 1 bán ở suất 19:00 và 12 trống ở suất 21:00 tại cùng thời điểm nghiệp vụ. |
| 007 · Ngừng bán | `AdminStopSalesTest`, `StoppedEventCatalogTest` và Playwright kiểm đúng workshop, chặn giữ mới từ link mở sẵn và cho Lan thanh toán lượt giữ còn hạn. |
| 008 · AC-06 và các ca biên | Hai giao dịch PostgreSQL có quan sát chờ khóa, cho 0 đơn nếu giữ được xét trước và 1 đơn nếu mở có hiệu lực trước. Chờ đến đúng giờ bắt đầu bị chặn. Suất đủ điều kiện nhưng toàn ghế đang giữ hoặc đã bán vẫn cho mở sự kiện, khách nhận đúng tình trạng ghế. |

### Nghiệm thu Supabase dev T023

Lượt `9db7a02dd3a042c7955caec83562037c` ngày 10/12/2026 chạy cùng commit `7a2f6ec` trên PostgreSQL 17.12 của project dev `pzlqguzjoeqpnhmzsynn`. Bản web và backend chạy cùng địa chỉ cục bộ. Hai admin, Mai, Lan và Minh đăng nhập trên Edge bằng Supabase Auth thật. Lượt này đặt thời hạn giữ ghế 35 giây và dùng cổng thanh toán mô phỏng.

Dev bắt đầu ở V7 với 0 sự kiện và 0 vé. Trên ứng dụng V7, tạo ba quyết định ngừng bán và mua một vé đối chứng. Đã lưu bản sao lưu của schema `booking_app` trước khi nâng và đọc lại được cả ba quyết định cùng đúng vé đối chứng từ bản sao. Flyway áp dụng V8 và giữ nguyên mã sự kiện, người thực hiện, lý do và thời điểm đến micro giây của cả ba quyết định. Chúng trở thành các dòng STOP có revision 1. Lan mở lại đơn `472c113d-c81f-40db-b853-5e2edcf4c4f0` và thấy đúng vé `441013bf-8778-4181-837c-9bdfbe12f3a6`, giá 150.000,50 đ và hạn giữ cũ.

Backend 008 chạy qua role JDBC tạm riêng. Role đọc được bảng lịch sử, view hiện tại và thêm quyết định, với quyền sửa và xóa lịch sử bị từ chối. Hai role `anon` và `authenticated` bị từ chối khi thử đọc trực tiếp bảng và view.

| Ca | Kết quả quan sát |
|---|---|
| AC-01 · SC-01 | Trang xác nhận cho đúng một suất có thể nhận khách. Workshop của Mai `d85392fc-493d-444f-b5b8-f3b443025a5e` xuất hiện một lần với mã cũ và ảnh trả `200`. Workshop trùng tên của An `4c65dc97-2598-42ee-8b0d-b70bb5595e42` vẫn ẩn. Minh giữ A01 ở suất 19:00 `15a02557-bf0b-423b-a72d-18f27907085e`, có đúng một đơn `9c56615e-7d55-4baf-9646-b50793b118c0`. Suất đã bắt đầu `a5127f75-6ddd-4a40-ad2c-b474d87e0a5c` và suất đã đóng `71629bf4-898e-466e-a6f4-ef9b8cbf0969` trả `SESSION_CLOSED` và có 0 đơn của Minh. |
| AC-02 · SC-01 | Hủy hoặc để trống lý do trên Edge giữ nguyên một dòng STOP. API trả `400` cho lý do rỗng hay toàn khoảng trắng, `401` khi thiếu phiên và `403` cho Lan hoặc Mai. Tạo 0 quyết định mở bán. |
| AC-03 · SC-01 | Sự kiện chỉ có suất đã đóng vẫn ẩn. Yêu cầu mở trả `NO_ELIGIBLE_SESSION` và tạo 0 quyết định. Ranh giới xác nhận đúng giờ bắt đầu được kiểm riêng với đồng hồ cố định cục bộ. |
| AC-04 · SC-02 | Lan thanh toán đơn `b6f0b465-b649-4fc2-bc3c-f19d78489c2b` giá 150.000 đ trong hạn sau khi mở lại. Cùng lần thanh toán gửi lại vẫn có đúng một vé A01 `8b2728d6-3fad-4f44-839a-e587b9bf64c8`. Minh nhận `SEAT_HELD` rồi `SEAT_SOLD` và có 0 đơn mới. |
| AC-05 · SC-02 | Đơn Lan `e8402751-ed09-4648-95c9-c8d7410a4109` hết hạn trong lúc dừng. Sau khi mở, Minh có đúng một đơn mới `70bd1fd2-05ac-4f29-b112-a63b14921e15`. Khoản thu muộn của lần thử `bbf4e38f-6e1b-4510-bc1b-ae6b269aa4f1` ghi đúng một đối soát `HOLD_EXPIRED` và 0 vé. A01 vẫn do Minh giữ. |
| AC-06 · SC-02 | Testcontainers kiểm hai thứ tự giao dịch trên PostgreSQL thật. Kết quả lần lượt là 0 và 1 đơn mới. |
| AC-07 · SC-03 | Hai admin dùng hai lý do nhận `201` và `200` cho cùng quyết định. Gửi lại nhận `200`. Admin đăng nhập trên Edge thấy đúng hai dòng. Lần REOPEN ghi đúng người thắng, lý do **Địa điểm đã sẵn sàng** và thời điểm 00:01:14 giờ Việt Nam. |
| AC-08 · SC-03 | Sau STOP số 3, xác nhận gắn với STOP số 1 trả `409 SALES_STATE_CHANGED`, lịch sử vẫn có ba dòng. Xác nhận mới trả `201`. Đăng nhập lại thấy đúng bốn quyết định `STOP → REOPEN → STOP → REOPEN`, gắn với cùng mã sự kiện và có đủ người, giờ, lý do. Trang vẫn có đúng ba suất. |

### Đối chiếu sau dọn T024

Đã dọn dữ liệu theo mã của lượt thử và thu hồi role JDBC tạm. Còn **0** quyết định, đơn, vé hoặc tài khoản tạm thuộc lượt này. Đã xóa bốn tài khoản tạm và đối chiếu số bản ghi ngoài lượt với mốc ban đầu, gồm hai tài khoản khách có sẵn. Sau khi dọn, Flyway validate đạt, schema `booking_app` ở V8 và đã áp dụng hết migration trong bản nghiệm thu.

## Kiểm tra bản demo trên Render

Ngày 22/12/2026, [bản triển khai](https://dashboard.render.com/web/srv-dcc2i8rm8hqs73bl6sjg/deploys/dep-dccooj9ksfps73cuvn00) chạy commit [`753958c`](https://github.com/Drista4real/event-ticket-booking/commit/753958ced33e24759c08028030789df98f1359ff) trên `develop`. Sau lần gặp HTTP 502, lần truy cập lại đã khởi động ứng dụng. Spring Boot ghi nhận 92,7 giây khởi động. Trang chủ, `/healthz` và `/api/v1/catalog/events` đều trả HTTP 200. Chưa xác định được nguyên nhân của lần 502 trước đó.

Danh mục ban đầu trả `[]` vì suất công khai cuối cùng đã qua từ ngày 17/12. Đã thêm ba sự kiện mẫu vào Supabase demo, giữ nguyên 7 đơn và 4 vé cũ. Tại thời điểm kiểm tra, API trả 4 suất đang mở, mỗi suất có 12 ghế trống.

| Sự kiện mẫu | Lịch tháng 1/2027 theo giờ Việt Nam |
|---|---|
| Workshop làm gốm | 05/01 lúc 19:00 và 21:00 |
| Đêm nhạc Ánh Dương | 12/01 lúc 19:00 |
| Hội thảo Thiết kế đô thị | 19/01 lúc 09:00 |

Trên Chromium ở chiều rộng 375 px, trang chủ hiển thị đủ ba sự kiện. Chọn được ghế A01 của workshop lúc 19:00 và nút **Giữ ghế** khả dụng. Lần kiểm tra này dừng trước bước tạo đơn. Khi các suất đã qua, cần xuất bản sự kiện có lịch mới để tiếp tục thử từ trang chủ.
