# 006 · Hướng dẫn kiểm thử khi triển khai

## Chuẩn bị

Dùng Java 25, Docker cho PostgreSQL Testcontainers, Node 24 và Chromium. Khi thử với Supabase dev, dùng backend của bản đang nghiệm thu nối đúng database dev và frontend nối đúng backend, Supabase Auth cùng project. Cấu hình theo [quickstart 003](../003-web-booking/quickstart.md). Dùng bốn tài khoản thử Mai, An (được cấp quyền tổ chức bằng UUID), Lan, Minh (khách) và một cửa sổ chưa đăng nhập. Ghi lại ID một đơn/vé cũ và danh sách PUBLIC/DEMO_ONLY trước khi chạy V6.

Từ thư mục repo, chạy các lệnh sau khi phần triển khai tương ứng đã có. Playwright mặc định dùng máy chủ và phản hồi thử của bộ local. Nghiệm thu dev ở bảng bên dưới dùng phiên thật và cổng thanh toán mô phỏng.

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

## Phiếu nghiệm thu

| Mốc, ca | Làm thử | Kết quả để ghi |
|---|---|---|
| 1 · AC-01, AC-03, AC-10 | Mai tạo nháp bằng tên, đăng nhập lại. An thử URL quản lý và yêu cầu sửa. Lan và khách chưa đăng nhập thử tạo sự kiện. Lan mở vé có từ trước V6. | Chỉ Mai thấy nháp. Ghi 401/403/404 theo hợp đồng. Vé cũ thuộc đúng Lan, sự kiện cũ không tự gán chủ. |
| 2 · AC-02, AC-04, AC-05 | Mai nhập mô tả và địa điểm, tải ảnh A rồi ngắt mạng lúc thay ảnh B trước khi gửi đủ file. Tạo hai suất tương lai 19:00 và 21:00, đổi suất sau từ 10 lên 12 ghế, bỏ suất thử 22:00. An thử ID suất/ảnh của Mai. Lan mở các đường dẫn catalog cũ/mới và thử giữ ghế của suất nháp. | Mở lại còn ảnh A, đúng hai suất với A01–A20 và A01–A12. Nháp và ảnh riêng bị ẩn qua mọi lối đọc của khách. Thử giữ tạo 0 đơn. |
| 3 · AC-06, AC-07 | Lần lượt bỏ mô tả, địa điểm, hết suất, để giờ vừa đến, nhập 0 hoặc số lẻ cho giá/số ghế, bỏ giá ở riêng suất thứ hai. Sửa hết, cho hai yêu cầu xuất bản đến cùng lúc, thử lại sau mất phản hồi. Chạy thêm sự kiện không ảnh. | UI chỉ đúng trường và suất. Mỗi ca sai tạo 0 sự kiện công khai và 0 ghế bán mới. Mỗi lần xuất bản thành công để đúng 1 sự kiện, 2 suất và 32 ghế theo suất trong bộ hai suất. |
| 3 · AC-08, AC-09, AC-10 | Thử sửa tên/địa điểm/giờ/giá/ghế trước lần mua đầu. Lan mua A01 lúc 19:00 giá 150.000 đ, mở lại vé. Mai sửa mô tả và ảnh. Mở suất 21:00 giá 180.000 đ và link demo riêng. | Thông tin đã chốt bị khóa. Mô tả và ảnh cập nhật công khai. Lan có đúng một vé, A01 suất sau còn trống. Vé cũ và phạm vi PUBLIC/DEMO_ONLY khớp kết quả trước V6. |
| 4 · AC-11, AC-12 | Dùng sự kiện mới, suất 19:00 có 20 ghế. Lan giữ A01, mở thanh toán, để tới đúng hạn. Minh giữ lại, trả đủ trong hạn. Trả kết quả thu muộn cho Lan trong bài tích hợp với đồng hồ điều khiển. Làm mới thống kê của Mai sau mỗi bước, thử lại bằng An và Lan. | Theo thứ tự trống/giữ/bán thấy 19/1/0 → 20/0/0 → 19/1/0 → 19/0/1. Suất 21:00 luôn 12/0/0. Thu muộn vẫn 1 vé cho Minh và 0 vé cho Lan. Chỉ Mai đọc được số liệu quản lý. |

Trên Supabase dev, thử trực tiếp các bước tạo, thay ảnh, xuất bản, giữ và mua, đợi một lượt giữ hết hạn rồi cho khách khác mua lại. Bài tích hợp trên máy chứng minh ranh giới đúng thời điểm, rollback và hai lần xuất bản đồng thời. Ghi riêng môi trường, SHA, ca, kết quả quan sát và ID dữ liệu thử. Chỉ dọn dữ liệu thuộc lượt vừa tạo qua danh sách ID, sau đó kiểm lại vé cũ và sự kiện ngoài lượt. Mọi kết quả ở bảng trên là **kỳ vọng** cho giai đoạn triển khai.

## Cấp quyền thử cho Mai và An

1. Mở project **dev** trong Supabase, tạo hai tài khoản thử ở **Authentication → Users** và lấy **User UID** của Mai và An. Cho Flyway chạy tới V6 trên database thử.
2. Chạy SQL sau bằng tài khoản vận hành của project dev, thay hai giá trị mẫu bằng đúng UUID vừa lấy. Câu lệnh chỉ cấp quyền cho bản ghi thực sự tồn tại trong Supabase Auth.

```sql
INSERT INTO booking_app.organizer_accounts (subject)
SELECT id FROM auth.users WHERE id IN ('<UUID Mai>'::uuid, '<UUID An>'::uuid)
ON CONFLICT (subject) DO NOTHING;

SELECT subject FROM booking_app.organizer_accounts
WHERE subject IN ('<UUID Mai>'::uuid, '<UUID An>'::uuid);
```

3. Nếu backend dùng tài khoản PostgreSQL riêng, thay `booking_runtime` bằng tên role của tiến trình rồi cấp quyền cho mốc 1. Quyền cập nhật các trường soạn cũng cho phép backend khóa bản ghi khi sửa. Giữ `booking_app` ngoài danh sách schema exposed của Data API.

```sql
GRANT USAGE ON SCHEMA booking_app TO booking_runtime;
GRANT SELECT ON booking_app.organizer_accounts, booking_app.organizer_events TO booking_runtime;
GRANT INSERT (id, owner_subject, name), UPDATE (name, description, location)
    ON booking_app.organizer_events TO booking_runtime;
```

4. Đăng nhập Mai, mở **Sự kiện của tôi** và tạo nháp bằng tên. Thêm mô tả, địa điểm, lưu và mở lại sau khi đăng nhập. Giữ đường dẫn, chuyển sang An rồi mở lại và bấm Back. An chỉ thấy các sự kiện mình tạo. Đăng nhập Lan để kiểm mục **Đơn của tôi** và mở vé cũ.

## Quyền database để thử mốc 2

Với backend dùng role PostgreSQL riêng, cấp thêm quyền trên hai bảng V6 cho đúng role kết nối JDBC. Kiểm lại quyền trên bảng sự kiện ở bước 3 vì backend khóa sự kiện trước mỗi lần sửa ảnh hoặc suất.

```sql
GRANT SELECT, INSERT, UPDATE, DELETE ON booking_app.organizer_slots TO booking_runtime;
GRANT SELECT, INSERT, UPDATE ON booking_app.organizer_covers TO booking_runtime;
```

## Quyền database để thử mốc 3

Với backend dùng role PostgreSQL riêng, quyền bổ sung để xuất bản từ kho soạn sang kho vé gồm các quyền theo cột sau. Dùng cùng role được cấp quyền ở hai mốc trước.

```sql
GRANT UPDATE (state) ON booking_app.organizer_events TO booking_runtime;
GRANT INSERT (id, name, visibility, image_url), UPDATE (image_url)
    ON booking_app.events TO booking_runtime;
GRANT INSERT (id, event_id, starts_at, sale_status)
    ON booking_app.event_sessions TO booking_runtime;
GRANT INSERT (id, venue_id, seat_number) ON booking_app.seats TO booking_runtime;
GRANT INSERT (id, session_id, seat_id, price) ON booking_app.session_seats TO booking_runtime;
```

## Kết quả mốc 1 · T001–T006

Ngày 09/12/2026, kiểm trên Windows với JDK 25, PostgreSQL 18 trong Docker và Edge.

| Kiểm tra | Kết quả quan sát |
|---|---|
| Maven verify | 83 bài đạt. Flyway nâng dữ liệu thử từ V5 lên V6. Lan tra lại đúng mã vé A01 của đơn cũ, giá 150.000,50 đ. An không đọc hoặc sửa được sự kiện nháp của Mai. API trả 401 khi thiếu phiên hoặc phiên hết hạn, 403 cho Lan ở khu vực tổ chức và 404 với ID nháp ngoài phạm vi sở hữu. |
| Vitest và Vite build | 32 bài đạt và build thành công. Mai lưu rồi mở lại nháp sau khi đăng nhập. Khi chuyển sang An, phản hồi đến muộn của Mai bị bỏ qua và Back trả về trạng thái không tìm thấy sự kiện. |
| Playwright cục bộ | 8 ca hồi quy đạt. Chạy thử riêng ở chiều rộng 360 px với phản hồi HTTP mô phỏng, tạo và sửa được nháp, mở lại thấy đúng địa điểm, nút lưu cao ít nhất 48 px và trang không cuộn ngang. |

Các tài khoản và dữ liệu của kết quả trên thuộc môi trường kiểm thử cục bộ. Nghiệm thu với Supabase Auth và dữ liệu của Supabase dev nằm ở T025.

## Kết quả mốc 2 · T007–T012

Ngày 09/12/2026, kiểm trên Windows với JDK 25, PostgreSQL 18 trong Docker và Edge.

| Kiểm tra | Kết quả quan sát |
|---|---|
| Maven verify | 93 bài đạt. Ảnh JPEG/PNG đã lưu đọc lại đúng byte và phiên bản. Gửi ảnh mới bị cắt hoặc sai định dạng trả lỗi. Ảnh cũ, mô tả và địa điểm vẫn đọc lại được. Ca trên 2 MiB trả 413. An và Lan bị từ chối khi thử đọc hoặc thay ảnh của Mai. |
| Suất soạn | Đọc lại suất 19:00 có 20 ghế giá 150.000 đ và suất 21:00 có 12 ghế giá 180.000 đ sau khi sửa số ghế và bỏ suất thử 22:00. Giá 17 chữ số đi qua API dưới dạng chuỗi và giữ đủ chữ số. Catalog công khai, legacy và demo trả 404 cho nháp. Gửi yêu cầu giữ ghế nháp tạo 0 đơn. |
| Vitest và Vite build | 36 bài đạt. Lỗi giá lẻ hoặc số ghế lẻ hiện cạnh ô nhập trước khi gửi. Vite đóng gói được màn hình với cấu hình Supabase thử. |
| Playwright trên Edge | 8 ca hồi quy đạt. Lượt thử riêng ở 360 px với API mô phỏng đã ngắt yêu cầu thay ảnh. Tải lại trang vẫn đọc đúng từng byte ảnh cũ. Trình duyệt đặt múi giờ Los Angeles vẫn gửi 19:00 và 21:00 giờ Việt Nam thành 12:00Z và 14:00Z. |

## Kết quả mốc 3 · T013–T019

Ngày 09/12/2026, kiểm trên Windows với JDK 25, PostgreSQL 18 trong Docker và Edge.

| Ca | Kết quả quan sát |
|---|---|
| Có một suất sai | Suất 19:00 đủ dữ liệu, suất 21:00 thiếu giá. Publish trả 422 đúng ID suất và trường giá. Hai suất vẫn ở bản nháp, có 0 sự kiện và 0 suất mới mở bán. Nếu cơ sở dữ liệu từ chối tạo tồn ghế giữa giao dịch, toàn bộ lần xuất bản được hoàn tác. |
| Bấm lặp và giữ khóa | Hai yêu cầu đồng thời đều trả cùng ID sự kiện. PostgreSQL có 1 sự kiện công khai, 2 suất và 32 ghế theo suất. Gửi lại vẫn trả cùng kết quả. Yêu cầu sửa suất đang chờ khóa đọc trạng thái mới sau khi lấy được khóa và trả 409. |
| Lan mua A01 | Catalog trả đúng giá 150.000 đ cho suất 19:00 và 180.000 đ cho suất 21:00. Lan giữ và thanh toán mô phỏng cho A01 lúc 19:00, nhận đúng 1 vé kể cả khi gửi lại kết quả thanh toán. A01 lúc 21:00 còn trống. |
| Danh mục và dữ liệu cũ | Địa điểm, mô tả, giá từng suất và ảnh đúng phiên bản hiển thị trên trang khách. Sửa mô tả và ảnh sau khi đã bán vé giữ được giá đã chốt. Vé cũ đọc lại được, sự kiện nội bộ và demo giữ đúng phạm vi hiển thị. |
| Maven verify | 104 bài đạt, gồm các ca xuất bản và mua vé trên PostgreSQL Testcontainers. |
| Vitest, Vite và Edge | 41 bài Vitest, build và 8 ca Playwright đạt. Lượt thử riêng ở 360 px với API mô phỏng báo lỗi ngay tại suất sai, yêu cầu lưu trước khi xuất bản, đọc lại trạng thái khi mất phản hồi và mở được trang sự kiện có địa điểm, giá từng suất. |

## Kết quả mốc 4 · T020–T024

Ngày 09/12/2026, kiểm trên Windows với JDK 25, PostgreSQL 18 trong Docker và Edge.

| Kiểm tra | Kết quả quan sát |
|---|---|
| Maven verify | 106 bài đạt. Với đồng hồ kiểm thử, A01 suất 19:00 còn ở nhóm giữ ngay trước hạn và chuyển sang trống đúng hạn, kể cả khi bản ghi đơn vẫn đang chờ thanh toán. Minh giữ lại, có hai lần thử thanh toán và nhận đúng một vé. Thu muộn của Lan giữ nguyên số bán và trả 0 vé cho Lan. Suất 21:00 luôn 12/0/0. |
| Quyền đọc | Chủ xem được số ghế mỗi suất từ cùng một thời điểm. Thiếu phiên trả 401, Lan trả 403, An hoặc ID lạ trả 404, nháp của chủ trả 409. Phản hồi chỉ có thời điểm đọc và số liệu theo suất. |
| Vitest và Vite | 46 bài đạt. Màn thống kê hiển thị giờ Việt Nam và ba cột theo đúng thứ tự. Làm mới, tải lỗi, hết phiên và phản hồi đến muộn của tài khoản trước đều được kiểm. Vite build thành công, có cảnh báo gói tải đầu lớn hơn 500 kB trước khi nén. |
| Playwright cục bộ | 9 ca đạt với API mô phỏng. Trên màn hình 360 px, Mai tạo và xuất bản hai suất, Lan mua A01 rồi đăng nhập lại để mở vé. Mai đọc được số liệu mới sau khi giữ và mua. An mở link cũ và bấm Back vẫn bị từ chối. |

## Nghiệm thu T025 trên Supabase dev

Ngày 09/12/2026, chạy backend `310b395233af81b85155ff724426a7d017c8a527` với Supabase Auth và PostgreSQL dev. Các bước dưới đây chạy qua API với cổng thanh toán mô phỏng. Backend thử dùng hạn giữ 35 giây để quan sát ghế hết hạn theo đồng hồ thật.

| Bước | Suất 19:00 · Trống / Giữ / Bán | Suất 21:00 · Trống / Giữ / Bán |
|---|---:|---:|
| Mai mở bán hai suất | 20 / 0 / 0 | 12 / 0 / 0 |
| Lan giữ A01 và mở lần thanh toán | 19 / 1 / 0 | 12 / 0 / 0 |
| Hết hạn giữ của Lan | 20 / 0 / 0 | 12 / 0 / 0 |
| Minh giữ lại A01 | 19 / 1 / 0 | 12 / 0 / 0 |
| Minh thanh toán trong hạn | 19 / 0 / 1 | 12 / 0 / 0 |
| Xử lý thu tiền muộn của Lan | 19 / 0 / 1 | 12 / 0 / 0 |

- Mai thay ảnh bìa và sửa giá thiếu của suất 21:00 trước khi xuất bản. Lần xuất bản khi giá còn thiếu trả 422 và catalog chưa thấy sự kiện. Gửi lại lần xuất bản hợp lệ trả cùng ID, catalog có đúng hai suất với giá 150.000 đ và 180.000 đ.
- API chỉ trả thống kê cho Mai. An nhận 404, Lan nhận 403 và yêu cầu chưa đăng nhập nhận 401. Trước khi xuất bản, Mai nhận 409 khi mở thống kê.
- PostgreSQL khớp số cuối của hai suất. Minh có đúng một vé A01 lúc 19:00. Lan có 0 vé cho đơn hết hạn và khoản thu muộn được ghi để đối soát với lý do `HOLD_EXPIRED`.
- Dev ban đầu ở V5 và có 0 vé, nên lượt thử tạo một vé của Lan bằng bản `2a68497` trước khi chạy Flyway V6. Sau khi nâng lên V6 và sau khi mua vé sự kiện mới, đơn cũ trả cùng mã vé và giá 150.000,50 đ.
- Lượt thử `872b2793d0154519887470da223a847f` dùng sự kiện mới `fad243f6-8bc8-4858-a01f-f85516cf2dfb` và sự kiện V5 `1366387d-1942-4511-96da-d77af289e7cf`. Đã dọn sự kiện, đơn, vé và hai tài khoản tổ chức tạm theo ID. Danh mục và số đơn, vé ngoài lượt thử khớp trước khi chạy.
