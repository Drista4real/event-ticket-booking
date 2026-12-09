# 007 · Hướng dẫn nghiệm thu quản trị sự kiện

Đây là phiếu kiểm cho các mốc triển khai. Ghi kết quả thực tế của từng môi trường khi có bản chạy được. [Đặc tả](spec.md) · [Hợp đồng API](contracts/admin-events.md) · [Task](tasks.md)

## Chuẩn bị trên máy

Dùng Java 25, Docker cho PostgreSQL Testcontainers, Node 24 và Chromium hoặc Edge. Chạy từ gốc repo với PowerShell sau khi triển khai mốc tương ứng.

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

Maven kiểm giao dịch và đồng hồ trên PostgreSQL. Playwright mặc định chạy Vite với phản hồi Auth/API thử. Để kiểm URL `/admin` của bản đóng gói, dùng kiểm thử Spring với cấu hình phục vụ web của bản demo. Kiểm cả trường hợp mở thẳng và tải lại trang.

## Bộ dữ liệu

- Chuẩn bị hai admin có UUID riêng cho ca đồng thời, Mai và An có quyền tổ chức, Lan và Minh có tài khoản khách. Mỗi vai trò dùng một ngữ cảnh trình duyệt riêng, trừ ca cố ý đổi tài khoản. Giữ một cửa sổ chưa đăng nhập.
- Mai và An cùng xuất bản **Workshop in tranh nổi**. Ghi hai mã sự kiện khác nhau. Mai có hai suất tương lai lúc 19:00 (20 ghế, 150.000 đ) và 21:00 (12 ghế). An có ít nhất một suất lúc 19:00 với A01 trống. Chuẩn bị thêm sự kiện `PUBLIC` cũ thiếu chủ, một bản nháp, dữ liệu demo riêng, sự kiện nội bộ và mã đơn/vé đã cấp từ V6.
- Dùng bộ dữ liệu mới cho từng ca có ngừng bán hoặc mua vé. Ghi các UUID vào danh sách của lượt thử. Với AC-02, chuẩn bị A02 đã bán và A01 đang giữ tại 19:00. Với AC-07 và AC-08, dùng các đơn độc lập có hạn mẫu **18:43:00** theo đồng hồ kiểm thử.

## Tiêu chí kiểm từng ca

| Ca | Thao tác và kết quả đối chiếu | Chỗ kiểm chính |
|---|---|---|
| AC-01 | Tìm theo tên thấy cả hai workshop. Dán mã đầy đủ của Mai chỉ còn một dòng, mở đúng người và giờ. Mã lạ cho danh sách rỗng. Sự kiện công khai thiếu chủ có nhãn riêng. Bản nháp, dữ liệu nội bộ và demo riêng nằm ngoài kết quả. | API, Vitest, dev |
| AC-02 | Mở số liệu của Mai rồi làm mới ngay khi A01 hết hạn. Theo thứ tự trống / giữ / bán, 19:00 từ **18/1/1** sang **19/0/1**, 21:00 luôn **12/0/0**. Kiểm cả khi tác vụ dọn nền chưa chạy. | Đồng hồ kiểm thử, UI |
| AC-03 | Mở thẳng `/admin` khi chưa đăng nhập. Thử danh sách, chi tiết/lịch sử và gửi ngừng bán bằng tài khoản Lan, Mai hoặc phiên hết hạn. Đổi từ admin sang Lan rồi bấm Back trong lúc phản hồi cũ về chậm. Ghi 401/403, 0 quyết định và 0 bản ghi quản trị hiển thị cho khách. | MockMvc, Playwright, dev |
| AC-04 | Trên bước xác nhận thấy tên, mã đúng và số suất. Hủy rồi thử xác nhận với lý do trống, toàn khoảng trắng, kể cả bằng API. Workshop vẫn thấy trên trang chủ, cả hai suất còn bán, lịch sử rỗng. | API, Vitest, dev |
| AC-05 | Mở sẵn A01 cho Minh. Admin dừng workshop Mai. Thử qua trang đang mở, URL cũ của sự kiện, hai suất và luồng đăng nhập lại để giữ. Trang chủ loại đúng Mai. Các yêu cầu giữ bị từ chối và tạo 0 đơn. Mai sửa mô tả, thay ảnh, bấm xuất bản lại. Minh vẫn chỉ giữ được A01 ở workshop An. | PostgreSQL, Playwright, dev |
| AC-06 | Hai admin khác nhau gửi lý do khác nhau tới cùng sự kiện. Gửi lại sau khi bỏ phản hồi lần đầu rồi đăng nhập lại xem chi tiết. Kết quả có đúng một quyết định với đủ mã sự kiện, UUID admin thắng, giờ và lý do đầu tiên. Chạy riêng giao dịch bị rollback thì có 0 quyết định và vẫn giữ được ghế. | Hai kết nối PostgreSQL, UI, đọc lại trên dev |
| AC-07 | Lan giữ A01 rồi admin dừng bán lúc 18:41. Chạy ba lượt độc lập gồm bắt đầu thanh toán sau khi dừng, mở lần thử trước khi dừng, và thử lại sau thất bại trong hạn. Xác minh thu đủ lúc **18:42:59** rồi phát lại kết quả. Mỗi đơn giữ nguyên giá 150.000 đ và hạn gốc, có đúng một vé A01 19:00. | Đồng hồ kiểm thử, web khách, một lượt mua thật qua cổng mô phỏng trên dev |
| AC-08 | Lần thử còn PENDING tại **18:43:00**. Lan thấy đơn hết hạn, mã lần thử và 0 vé. Hai lượt riêng xác minh thu đủ đúng **18:43:00** hoặc sau đó đều cho 0 vé và khoản cần đối soát. Lan thử trả lại bị từ chối. A01 được đếm là trống, Minh thử giữ mới vẫn bị chặn. | Đồng hồ kiểm thử, Vitest, hết hạn thực tế trên dev |
| AC-09 | Lan mua trước khi admin dừng, đăng nhập lại từ trang đầu, mở **Đơn của tôi**. Đối chiếu mã vé, sự kiện, giờ, ghế và giá. Minh mở link đơn hoặc kết quả thanh toán của Lan nhận 404. | API, Playwright, dev |
| AC-10 | Dùng hai kết nối PostgreSQL và điểm đồng bộ có timeout. Lượt 1 cho giao dịch giữ ghế lấy khóa trước, xác nhận giao dịch ngừng bán đang đợi rồi cho commit. Minh có một đơn trả được trong hạn. Lượt 2 cho giao dịch ngừng bán lấy khóa trước rồi để lệnh giữ chờ. Sau commit, Minh nhận lỗi ngừng bán và có 0 đơn mới. | Testcontainers với hai giao dịch thật |

## Chạy với Supabase dev

### Cấp quyền tra cứu cho mốc 1

Sau khi Flyway áp dụng V7 trên project dev, người vận hành lấy User UID ở **Authentication → Users**. Chạy câu lệnh dưới đây bằng tài khoản vận hành và thay giá trị mẫu bằng đúng UUID của admin thử. Có thể gán tên hiển thị cho người tổ chức đã được cấp quyền từ 006 để phân biệt hai workshop trùng tên.

```sql
INSERT INTO booking_app.admin_accounts (subject)
SELECT id FROM auth.users WHERE id = '<UUID admin thử>'::uuid
ON CONFLICT DO NOTHING;

UPDATE booking_app.organizer_accounts SET display_name = 'Mai'
WHERE subject = '<UUID Mai>'::uuid;
```

Nếu backend dùng role JDBC riêng, thay `booking_runtime` bằng đúng role của ứng dụng và cấp quyền đọc hai bảng mới. Role tiếp tục đọc các bảng sự kiện, suất, ghế, đơn và người tổ chức theo cấu hình hiện có. Kiểm tra quyền và đăng nhập bằng admin, Mai, Lan trên cùng backend để đối chiếu kết quả API.

```sql
GRANT SELECT ON booking_app.admin_accounts, booking_app.event_sales_stops TO booking_runtime;
```

### Bổ sung quyền ghi quyết định cho mốc 2

Role JDBC dùng chung cho API giữ ghế và ngừng bán. Dùng quyền đọc ở bước trên và cấp quyền ghi đúng các cột của quyết định. Khóa hàng sự kiện trong PostgreSQL yêu cầu quyền `UPDATE` trên ít nhất một cột của `booking_app.events`. Role 006 đã dùng `UPDATE (image_url)` khi thay ảnh. Đối chiếu với quyền của role kết nối trước khi thử. [Cấp quyền cho bản 006](../006-organizer-publishing/quickstart.md#quyền-database-để-thử-mốc-3)

```sql
GRANT INSERT (event_id, admin_subject, stopped_at, reason)
    ON booking_app.event_sales_stops TO booking_runtime;
```

### Nghiệm thu tích hợp

1. Ghi SHA và project ref dev. Đối chiếu JDBC URL, issuer/JWKS của backend và URL Supabase Auth của frontend với cùng project. Ghi một sự kiện, mã đơn và vé đối chứng trước khi nâng V6 lên V7. Dùng Flyway của bản đang thử để nâng schema bằng tài khoản migration. [Cấu hình backend](../../backend/README.md) · [Cấu hình web](../../frontend/README.md)
2. Người vận hành lấy User UID của tài khoản thử đã cấp, gán quyền bằng đúng UID trong bảng admin hoặc người tổ chức. Ghi lại quyền nào vừa được thêm. Chuẩn bị tên hiển thị Mai và An cho dữ liệu thử. Role chạy ứng dụng cần đọc danh sách quyền và có quyền đọc/thêm lịch sử. Kiểm quyền khóa hàng sự kiện với chính role JDBC dùng để thử. [Phạm vi dữ liệu và quyền](data-model.md) · [Quyền vận hành từ 006](../006-organizer-publishing/quickstart.md)
3. Chạy backend ở profile `dev` với cổng mô phỏng, đặt `VITE_ENABLE_MOCK_CHECKOUT=true` cho Vite. Ở hai cửa sổ PowerShell, chạy `.\mvnw.cmd spring-boot:run` trong `backend/` và `npm run dev` trong `frontend/`. Mở đường dẫn Vite cấp, thêm `/admin` để đăng nhập admin. [Cách cấu hình kết quả mô phỏng](../003-web-booking/quickstart.md#mốc-3--thanh-toán-mô-phỏng-và-nhận-vé)
4. Chạy các lượt dev trong bảng. Dùng hạn trả về trên đơn cho ca hết hạn thật. Ranh giới đúng giây và hai thứ tự giao dịch kiểm bằng PostgreSQL cục bộ. Với mỗi lượt, đối chiếu số quyết định, đơn mới, vé và chủ đơn theo đúng mã sự kiện/suất. Ghi môi trường, SHA, ca, mã đối chứng và kết quả mong đợi/thực tế, gồm lỗi nếu có.
5. Dọn bằng danh sách UUID của lượt thử theo thứ tự quan hệ phụ thuộc. Rút các quyền và xóa các tài khoản tạm do chính lượt này tạo. Đối chiếu lại vé cũ, sự kiện ngoài lượt và số bản ghi thử còn sót. Ghi kết quả vào tài liệu này trước khi duyệt mốc 4.

## Kết quả mốc 1 · T001–T008

Kiểm thử ngày 09/12/2026 trên máy phát triển. PostgreSQL chạy qua Testcontainers. Playwright chạy Edge với phản hồi Auth và API mô phỏng.

| Kiểm tra | Kết quả |
|---|---|
| Maven verify | 113 bài đạt. Flyway nâng V6 lên V7 và giữ đúng mã vé cũ, giá đã chốt và ba phạm vi hiển thị. Suất cũ chưa gắn sự kiện vẫn giữ được ghế. |
| PostgreSQL 17.12 | 15 bài đạt ở các nhóm migration V7, API admin, cấu hình web đóng gói và thống kê 006. |
| AC-01 và quyền đọc trong AC-03 | Tìm theo tên cho đúng hai workshop trùng tên. Tìm mã đầy đủ cho đúng một sự kiện. Admin xem được sự kiện công khai cũ thiếu chủ, còn mã nháp, demo và nội bộ trả 404. Phiên thiếu hoặc hết hạn nhận 401. Lan và Mai nhận 403. |
| AC-02 | Ở 19:00, số ghế trống / đang giữ / đã bán chuyển từ **18 / 1 / 1** sang **19 / 0 / 1** đúng hạn A01. 21:00 giữ **12 / 0 / 0**. Thống kê của Mai trong khu vực tổ chức vẫn khớp. |
| Vitest và build | 50 bài đạt, build thành công. Giao diện mở đúng trang sau đăng nhập, xử lý lỗi tải và không hiển thị dữ liệu quản trị khi Lan dùng lại trình duyệt hoặc phản hồi cũ về muộn. |
| Playwright | 10 ca đạt. Trên màn hình 360 px, mở `/admin` dẫn tới đăng nhập, tìm theo mã sự kiện và đọc đúng số ghế sau khi tải lại. Có thể cuộn bảng bằng bàn phím. |

## Kết quả mốc 2 · T009–T016

Kiểm thử ngày 09/12/2026 trên máy phát triển. PostgreSQL chạy qua Testcontainers. Playwright chạy Edge với Auth và API mô phỏng.

| Kiểm tra | Kết quả |
|---|---|
| AC-03 và AC-04 | Phiên thiếu hoặc hết hạn nhận 401. Mai và Lan nhận 403. Lý do thiếu, sai kiểu hoặc chỉ có khoảng trắng nhận 400. Hủy trên hộp thoại gửi 0 yêu cầu. Hai suất vẫn mở bán. |
| AC-05 | Ngừng bán workshop của Mai làm biến mất đúng mã đó khỏi danh mục. Các link cũ trả 410 và giữ A01 ở cả hai suất trả 409, tạo 0 đơn mới. Workshop cùng tên của An vẫn cho Minh giữ A01. Thay ảnh, mô tả và bấm xuất bản lại ở khu vực của Mai vẫn giữ hiệu lực quyết định. |
| AC-06 | Hai admin gửi hai lý do cùng lúc nhận một phản hồi 201 và một phản hồi 200 với cùng quyết định. Tra lại chỉ có một bản ghi, đúng mã, người thực hiện, thời điểm và lý do đã lưu. Hủy giao dịch để lại 0 quyết định. Web đọc lại đúng sự kiện khi mất phản hồi trước khi cho gửi tiếp. |
| Thứ tự giữ ghế và ngừng bán trong AC-10 | Test quan sát giao dịch thật đang đợi khóa. Giữ trước tạo 1 đơn, vẫn tra được hạn ban đầu. Ngừng bán trước trả 409 và tạo 0 đơn. Phiếu nghiệm thu thanh toán sau ngừng bán nằm ở mốc 3. |
| Hồi quy | Maven verify đạt 121 bài. Vitest đạt 60 bài và build thành công. Playwright đạt 11 ca, gồm xác nhận ở 360 px, hủy bằng Escape và thông báo trên trang ghế mà Minh đã mở trước khi admin ngừng bán. |
| PostgreSQL 17.12 | 8 bài đạt khi chạy lại các ca ngừng bán, danh mục và tranh khóa trên image 17.12. |

## Kết quả mốc 3 · T017–T020

Kiểm thử ngày 09/12/2026 trên máy phát triển. Maven dùng PostgreSQL 18.7 qua Testcontainers. Playwright chạy Edge với Auth và API mô phỏng.

| Kiểm tra | Kết quả |
|---|---|
| AC-10 · Giữ trước | Quan sát giao dịch ngừng bán đợi khóa. Minh có một đơn với hạn gốc, thanh toán sau khi admin dừng bán và nhận đúng một vé A01, kể cả khi gửi lại yêu cầu thanh toán mô phỏng. |
| AC-10 · Ngừng bán trước | Quan sát giao dịch giữ ghế đợi khóa. Sau khi quyết định được lưu, lệnh giữ trả `409 EVENT_SALES_STOPPED` và có 0 đơn, 0 vé mới. |
| AC-07 · Thu trong hạn | Lan thử mở thanh toán trước hoặc sau ngừng bán, và thử lại sau một lần thất bại. Mỗi lượt giữ giá **150.000 đ** và hạn **18:43:00**. Thu đủ được xác minh lúc **18:42:59** và cho đúng một vé A01. Phát lại kết quả tại hạn vẫn chỉ có một vé. |
| AC-08 · Hết hạn hoặc thu muộn | Tại **18:43:00**, lượt còn PENDING hiện mã lần thử, đơn hết hạn và 0 vé. Xác minh khoản thu đúng **18:43:00** hoặc lúc **18:43:12** cho 0 vé và đúng một bản ghi đối soát `HOLD_EXPIRED` mỗi lượt. A01 được đếm là trống và giữ mới vẫn bị chặn. Web đưa khách về danh sách sự kiện từ đơn hết hạn. |
| AC-09 · Tra cứu vé | Lan tìm lại đúng mã vé đã cấp trước khi ngừng bán và vé của đơn thanh toán sau đó trong **Đơn của tôi**. API trả `404` khi Minh yêu cầu đơn hoặc kết quả thanh toán của Lan. |
| Hồi quy | Maven verify đạt **127** bài. Vitest đạt **62** bài. Frontend build thành công. Playwright đạt **12** ca. |

## Kết quả mốc 4 · T021–T023

Ngày 09/12/2026, kiểm commit `5c7e90f93aec1df9db34c0aa24c4b80c142d7345` trên Windows. Các lần thử Supabase dùng project `event-ticket-booking-dev` (`pzlqguzjoeqpnhmzsynn`), PostgreSQL 17.12 và Session pooler với `verify-full`.

### Hồi quy T021

| Kiểm tra | Kết quả |
|---|---|
| Maven verify | **127 bài đạt** với PostgreSQL 18.7 qua Testcontainers. Các luồng giữ ghế 001, thanh toán 002, danh mục và đơn khách 005, xuất bản và thống kê 006, phân quyền và ngừng bán 007 đều đạt. |
| Vitest và Vite | **62 bài đạt**, TypeScript và Vite build thành công. Bản dùng cấu hình Auth dev có một gói 503,44 kB trước khi nén và Vite báo cảnh báo kích thước. |
| Playwright | **12 ca đạt** trên Edge với Auth và API mô phỏng. Kiểm mở trực tiếp trang quản trị, tìm theo mã, xác nhận ngừng bán, giữ ghế qua trang mở sẵn, trả tiền và tra lại vé. |
| Bản đóng gói | Edge mở trực tiếp `/admin` trên JAR Spring Boot phục vụ frontend đã build. App chuyển tới `/#/admin`, hiển thị đăng nhập sau khi tải lại và mở được quản trị bằng tài khoản Supabase Auth thật. |

### Nâng Flyway và kiểm vé đối chứng

- Lượt `527d862e06c54450b7eb5342f5cb1ab2` bắt đầu với V6, danh mục và kho vé trống. Lan mua vé đối chứng bằng bản 006 tại `572b7595f6d376294af4ab2d89b9c82f0128bb71`, giá 150.000,50 đ.
- Sau khi Flyway nâng lên V7, đơn `0c9a7c40-5278-4d3b-8a70-cc0f069a2c43` trả đúng giá và mã vé `710f76b0-2c68-44ad-ab3c-6f79d422bf00`. Đã dọn sự kiện đối chứng `b8f5fd8e-8e21-4191-8b7a-e36c380fd79c` cùng đơn và vé của lượt này. Đối chiếu dữ liệu ngoài lượt khớp trước và sau.

### Nghiệm thu dev T022

Lượt `7713b4bc82504450b7e927e50749c0b0` chạy trên bản đóng gói với Supabase Auth thật và cổng thanh toán mô phỏng. Backend thử giữ ghế 35 giây để quan sát hết hạn theo đồng hồ thật. Các ca cần dịch đồng hồ tới đúng giây và quan sát khóa giao dịch dùng Testcontainers.

| Ca | Kết quả quan sát | Môi trường |
|---|---|---|
| AC-01 | Tìm theo tên được đúng hai workshop của Mai và An. Tìm UUID của Mai được đúng một dòng, ghi đúng người tổ chức và hai suất. Mã lạ trả danh sách rỗng. Sự kiện công khai cũ thiếu chủ vẫn tra được. Nháp, demo và nội bộ trả `404` ở chi tiết quản trị. | Edge và API dev |
| AC-02 | Khi A01 được giữ và A02 đã bán, suất 19:00 là **18 / 1 / 1**. Khi A01 hết hạn, số liệu là **19 / 0 / 1** ngay cả khi bản ghi đơn vẫn đang chờ thanh toán. Suất 21:00 giữ **12 / 0 / 0**. | API và PostgreSQL dev |
| AC-03 | Mở `/admin` khi chưa có phiên dẫn tới đăng nhập. Danh sách, chi tiết và yêu cầu ngừng bán của khách chưa đăng nhập trả `401`, của Lan và Mai trả `403`. Quyết định vẫn rỗng. Hồi quy cục bộ kiểm thêm phiên hết hạn và phản hồi về muộn sau khi đổi tài khoản. | Edge và API dev, Vitest và MockMvc |
| AC-04 | Hộp xác nhận hiện mã chính xác của Mai và số hai suất. Lý do trống hoặc toàn khoảng trắng hiện lỗi trên trình duyệt và trả `400` khi gửi bằng API. Hủy đóng hộp thoại. Trước lần xác nhận hợp lệ, danh mục vẫn thấy workshop, hai suất mở bán và lịch sử rỗng. | Edge và API dev |
| AC-05 | Minh thử giữ A01 ở trang đã mở và thấy **Sự kiện đã ngừng bán**. Link cũ trả `410` và giữ mới ở cả hai suất trả `409 EVENT_SALES_STOPPED`. PostgreSQL đếm **0** đơn của Minh ở workshop Mai. Mai sửa mô tả, thay ảnh và xuất bản lại, sự kiện vẫn ẩn. Minh giữ được A01 ở workshop cùng tên của An. | Edge, API và PostgreSQL dev |
| AC-06 | Hai admin gửi đồng thời nhận `201` và `200` với cùng mã sự kiện, admin, giờ và lý do đã lưu. Gửi lại và đăng nhập lại vẫn đọc đúng quyết định. PostgreSQL đếm đúng **1** bản ghi. Ca hủy giao dịch cho **0** quyết định trong hồi quy. | Edge, API và PostgreSQL dev, Testcontainers |
| AC-07 | Lan giữ A01 trước khi ngừng bán, bấm **Thanh toán thử** sau khi admin xác nhận và nhận **1** vé, giữ giá 150.000 đ và hạn ban đầu. Đồng hồ kiểm thử xác minh riêng ba biến thể thu đủ lúc **18:42:59** với hạn **18:43:00**, mỗi đơn cấp đúng một vé kể cả khi phát lại kết quả. | Edge, API và PostgreSQL dev, Testcontainers |
| AC-08 | Đơn hết hạn hiện mã lần thử đang PENDING và **0** vé. Mở lần trả mới trả `409`. Sau khi nhận kết quả muộn, web hiện **Đang đối soát** và **0** vé. PostgreSQL có đúng một khoản `HOLD_EXPIRED`. Hai ca xác minh khoản thu đúng mốc hết hạn **18:43:00** và sau đó lúc **18:43:12** đều cấp **0** vé trong hồi quy. | Edge, API và PostgreSQL dev, Testcontainers |
| AC-09 | Lan đăng nhập lại và tìm được đúng vé A02 đã mua trước khi ngừng bán trong **Đơn của tôi**. Minh mở link đơn và gọi API kết quả thanh toán đều nhận `404`. Vé đối chứng từ bước nâng schema vẫn mở được sau các lượt bán vé. | Edge và API dev |
| AC-10 | Khi giao dịch giữ ghế lấy khóa trước, Minh nhận một đơn còn hạn và mua được đúng một vé A01 sau ngừng bán. Khi admin lấy khóa trước, lần giữ nhận `409` và PostgreSQL có **0** đơn, **0** vé mới. Cả hai ca đều quan sát được giao dịch sau đang đợi khóa. | Testcontainers |

### Đối chiếu và dọn dữ liệu T023

- Hai workshop đối chứng là `8f4b9971-f598-43b3-8495-8bf13cb9080e` (Mai) và `968f1431-d676-4575-9b70-7da95a5510ac` (An). Hai suất của Mai có mã `8ebfdd04-5a82-4173-8a51-5a8cc6b606fa` (19:00) và `2d86de8f-9ca1-4320-9546-7a4fa3965bb9` (21:00).
- Đơn trả trong hạn `76cb3797-14fa-4318-9e0f-9d52d5bda298` có vé `194138cc-daf3-467c-b0ba-3068d5c78ab9`. Đơn hết hạn `18db7baf-eb08-4977-80e1-4cf0f58d5530` có lần thử `d4045885-acba-433d-835e-ee141590ae6d`, 0 vé và một khoản đối soát. Lan mở lại vé cũ `fc4b767e-2637-4cb8-8304-34af52ca52b8`.
- Cả lượt chạy lại và các lượt chuẩn bị đã dọn sự kiện, quyết định, đơn, vé và các bản ghi thanh toán theo UUID của lượt thử. Lượt nghiệm thu gỡ quyền và xóa đủ hai tài khoản admin, Mai và An tạm. Đối chiếu sau dọn còn **0** bản ghi của lượt thử, danh mục và số đơn/vé ngoài lượt khớp với ban đầu. Supabase dev đã ở Flyway V7 và còn hai tài khoản khách có sẵn.
