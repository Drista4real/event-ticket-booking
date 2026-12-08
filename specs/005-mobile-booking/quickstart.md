# 005 · Hướng dẫn nghiệm thu sau triển khai

## Chuẩn bị

1. Cục bộ dùng Java 25, Docker chạy PostgreSQL Testcontainers, Node 24 và Chromium hoặc Edge cho Playwright. Dùng hai tài khoản thử Lan và Minh và dữ liệu riêng để thao tác.
2. Cho Flyway chạy qua V5 trên database thử. Giữ một đơn có từ V4 để kiểm lịch sử sau migration. Seed ba sự kiện công khai có suất tương lai, ít nhất hai ghế cho ca tranh ghế và hai suất cùng có A01. Tạo bộ mua, tranh ghế, hết hạn qua manifest kiểu 004. Dùng một fixture riêng cho lỗi ảnh và một lần thử thanh toán còn chờ khi đơn hết hạn.
3. Chạy lần lượt trong thư mục tương ứng. Chọn `PLAYWRIGHT_CHANNEL=msedge` nếu dùng Edge sẵn có. Mặc định cài Chromium bằng `npx playwright install chromium` trong frontend.

```powershell
# backend/
.\mvnw.cmd verify
# frontend/
npm ci
npm run test:unit
npm run build
npm run test:e2e
```

## Ma trận sáu màn hình

| Màn hình | Cách kiểm và điều kiện đạt | Tiêu chí |
|---|---|---|
| **Trang chủ** | Hai người dùng mới ở các context sạch tự vào trang chủ, chọn đúng sự kiện và tìm được giờ được giao. Thẻ có tên/ngày, chỉ hiện giá và ảnh khi có. Thử thiếu ảnh, ảnh lỗi, danh sách tải lỗi và retry. Kiểm API không trả fixture riêng, kể cả đi thẳng bằng ID. | AC-01, AC-03, AC-12 · SC-01 |
| **Chọn giờ và ghế** | Trước đăng nhập, đổi 19:00 sang 21:00 đều có A01. Nút giữ chỉ hợp lệ sau khi chọn ghế còn trống. Hiển thị đúng giá, chữ trạng thái, suất không mở bán và suất kín chỗ. Cá biệt kiểm A01 vừa bị giữ và giá thay đổi trong lúc đăng nhập. | AC-02–03, AC-04–05, AC-15 · SC-06 |
| **Đăng nhập** | Đăng nhập từ trang chủ và từ nút Giữ ghế. Thử hiện/ẩn mật khẩu bằng bàn phím, email điền tự động bằng trình quản lý mật khẩu của trình duyệt, sai mật khẩu, mất mạng, hủy và hai lần bấm khi đang gửi. Sau đăng nhập phải quay lại đúng ngữ cảnh. Trước khi xác nhận có 0 đơn, đồng hồ chưa chạy. | AC-13–17 · SC-06 |
| **Ghế đã giữ** | Sau 201 thấy mã đơn, thông tin ghế, hạn và đồng hồ. Hai context đồng thời giữ A01 chỉ có một thắng, người thua chọn tiếp trong cùng suất. Mất phản hồi thì tra lại đơn. Kiểm hết hạn dừng thanh toán và Minh có thể giữ A01 của đúng suất nếu trống. | AC-04–07 · SC-02, SC-03 |
| **Kết quả và vé** | Đúng hạn thấy riêng đã thanh toán, đơn xác nhận, 1 vé. Khi hết hạn mà lần thử còn chờ, thấy đơn hết hạn, chưa có kết quả, mã lần thử, 0 vé. Thử lại lỗi trong hạn, kết quả trùng và thu muộn theo 002. Thu muộn giữ kết quả đối soát và 0 vé. | AC-08–10 · SC-02–04 |
| **Đơn của tôi** | Đọc được đơn có từ V4. Tắt trình duyệt, đăng nhập lại và mở đúng vé. Xem vé ở đơn xác nhận, xem chi tiết ở đơn hết hạn. Đổi Lan sang Minh, thử Back, link cũ và response chậm của Lan, kiểm không thấy dữ liệu Lan. | AC-08, AC-11, AC-18 · SC-02, SC-04 |

Ở bề rộng 360 px, dùng Playwright kiểm sáu màn hình không tràn ngang, vùng chạm chính tối thiểu 44 × 44 px và các nhãn trạng thái còn nghĩa khi bỏ màu. Trên desktop đi hết các thao tác chính bằng bàn phím với focus thấy được. Thử khi bàn phím mobile đang mở ở form đăng nhập và ghi lại lỗi cản nút nếu có. Đây là tiêu chí SC-05.

## Nghiệm thu với Supabase và Render

- Chạy bộ Supabase dev dựa trên [quickstart 003](../003-web-booking/quickstart.md). Áp V5 lên dữ liệu V4 thử, đối chiếu đơn/vé trước và sau. Dùng database dev đã nhận diện, không dùng credential trong repo. Dùng đồng hồ kiểm soát ở test cục bộ cho nhánh hết hạn hoặc thu muộn.
- Khi đến mốc triển khai được duyệt, áp V5 và seed dữ liệu bằng đúng project demo, chọn SHA đã merge và đưa lên Render. Chạy Playwright bằng cấu hình demo hiện có với đường dẫn riêng theo manifest. Hồi quy vòng đời 004 theo [quickstart 004](../004-shared-demo/quickstart.md). Client cũ dùng API cũ vẫn tương thích với V5 nếu cần khôi phục image trước đó.
- Ghi SHA, môi trường, viewport, AC/SC đạt và số đơn/vé sau từng ca. Ghi riêng kết quả chạy tự động và quan sát của hai người dùng. Dọn dữ liệu phát sinh theo manifest đã chọn. Kiểm rằng dữ liệu công khai, đơn cũ và lượt khác vẫn còn nguyên sau dọn.

## Kết quả mốc 1 · T001–T008

Ngày 09/12/2026, kiểm trên Windows với Java 25, PostgreSQL 18 Testcontainers và Chromium.

| Kiểm tra | Kết quả |
|---|---|
| Maven verify | 70 bài đạt, gồm giữ đơn từ V4, phạm vi công khai/demo, ghế đóng và phép chiếu ghế hết hạn. |
| Vitest và Vite build | 19 bài đạt, build thành công. Danh mục công khai tải được cả khi phiên đăng nhập đang khởi tạo. |
| Playwright cục bộ | 5 bài đạt. Hai context khách xem cùng trang chủ và chọn hai giờ khác nhau, đúng trạng thái A01. Có ca 360 px, ảnh lỗi, đổi tài khoản và link demo có đăng nhập. |
| Seed, verify và cleanup | Bộ `scripts/demo/tests/Invoke-DemoData.Tests.ps1` đạt trên PostgreSQL cục bộ. Seed công khai tạo ba sự kiện, giữ nguyên lịch khi chạy lại, và dữ liệu công khai cùng lượt demo thứ hai vẫn còn sau khi dọn lượt đầu. |

Sau khi V5 có trên project demo đã xác nhận, dùng `Invoke-DemoData.ps1 -Mode SeedPublic -ProjectRef $env:BOOKING_DEMO_PROJECT_REF` với cấu hình Session pooler trong [quickstart 004](../004-shared-demo/quickstart.md). Ngày giờ của mẫu công khai được đặt ở lần seed đầu. Chế độ `Seed` theo manifest trả `path` riêng cho mỗi ca, ví dụ `/#/demo/events/<eventId>`.

Mốc 1 kiểm ở máy cục bộ. Hai bộ Playwright cho Supabase dev và Render demo đã được cập nhật cách mở sự kiện và kiểm ở chế độ liệt kê. Chạy thực tế trên hai dịch vụ thuộc mốc nghiệm thu.

## Kết quả mốc 2 · T009–T015

Ngày 09/12/2026, kiểm trên Windows với Java 25, PostgreSQL 18 Testcontainers và Chrome.

| Kiểm tra | Kết quả |
|---|---|
| Maven verify | 74 bài đạt. API từ chối yêu cầu chưa đăng nhập và giá sai định dạng. Giá đổi trong lúc yêu cầu chờ khóa trả `409 PRICE_CHANGED` và tạo 0 đơn. Hai khách tranh A01 nhận một `201` và một `409 SEAT_HELD`, PostgreSQL ghi đúng 1 đơn. Client cũ vẫn giữ được ghế khi thiếu trường giá. |
| Vitest và Vite build | 26 bài đạt, build thành công với cấu hình đăng nhập thử. Bao phủ form, hủy và hết phiên, đọc lại giá và ghế, tra đúng đơn khi mất phản hồi và chặn gửi lại sau khi đổi suất hoặc xem lịch sử. Đơn hết hạn bỏ nút thanh toán và có lối quay lại đúng suất. |
| Playwright cục bộ | 6 bài đạt. Hai phiên khách đi qua hai lối đăng nhập, thấy giá mới, cùng xác nhận A01 và chỉ một phiên thấy đồng hồ giữ. Khách còn lại được chọn A02 trong cùng suất. Form đăng nhập ở 360 px không tràn ngang. |

Playwright dùng dữ liệu và phản hồi mô phỏng. Kiểm thử API chạy trên PostgreSQL cục bộ. Nghiệm thu Supabase và Render thuộc mốc triển khai.

## Kết quả mốc 3 · T016–T020

Ngày 09/12/2026, kiểm trên Windows với Java 25, PostgreSQL 18 Testcontainers và Chrome.

| Kiểm tra | Kết quả |
|---|---|
| Maven verify | 74 bài đạt. Các bộ checkout, thanh toán muộn và giữ ghế xác nhận đúng 1 vé khi thu trong hạn, 0 vé khi thu muộn, dữ liệu đơn V4 còn đọc được sau V5 và quyền chi tiết thuộc chủ đơn. |
| Vitest và Vite build | 28 bài đạt, build thành công với cấu hình đăng nhập và thanh toán thử. Kết quả thanh toán, trạng thái đơn và số vé được đối chiếu riêng. Có ca thất bại rồi thử lại trong hạn gốc, hết hạn với mã lần thử và 0 vé, thu muộn có mã tra cứu, đơn cũ không có lịch sử thanh toán và phản hồi đến sau khi đổi tài khoản. |
| Playwright cục bộ | 6 bài đạt. Lan mở đúng vé sau khi đăng nhập lại và mở được đơn hết hạn từ **Đơn của tôi**. Minh nhận màn hình không tìm thấy khi mở link cũ hoặc bấm Back. Màn hình vé và đơn hết hạn vừa ở 360 px, kể cả khi mã lần thử dài. |

Playwright dùng phản hồi mô phỏng. Các kịch bản Supabase dev và Render đã cập nhật theo nhãn và thao tác của giao diện mới. Chạy thực tế trên hai dịch vụ là T022–T023.

## Nghiệm thu mốc 4 · 09/12/2026

### T021 · Sáu màn hình trên máy

| Kiểm tra | Kết quả |
|---|---|
| Backend | Maven `verify` đạt 74 bài trên Java 25 và PostgreSQL 18 Testcontainers, gồm migration V4 lên V5, phạm vi đọc, giá đổi, giữ ghế đồng thời, hết hạn và thu tiền muộn. |
| Frontend | Vitest đạt 28 bài và Vite build thành công. Playwright Chrome đạt 8 bài, gồm hai ca đi liền từ trang chủ đến mở lại đúng vé. |
| SC-05 | Ở 360 × 820 px, cả sáu màn hình vừa chiều ngang, vùng chạm chính đạt tối thiểu 44 × 44 px. Form đăng nhập được thử thêm ở 360 × 420 px để mô phỏng bàn phím che bớt màn hình. Ở 1280 × 800 px, đi hết luồng bằng Tab, Space và Enter với dấu focus nhìn thấy. Danh sách ghế đọc được bằng nhãn **Còn trống**, **Đang được giữ** và **Đã bán**. |

Ca kiểm trước phát hiện trang giữ ghế thiếu mã đơn. Sau khi thêm mã vào thông tin đơn, cả hai ca đều qua. Bằng chứng cho bàn phím mobile và autofill giới hạn ở viewport mô phỏng và thuộc tính của form trên Chrome cục bộ.

### T022 · Supabase dev

Lượt `web003-b8212a37-47c3-4649-9d48-6b1d7d6aef5d` chạy 5/5 kịch bản với Chrome, Spring Boot, Supabase Auth của Lan và Minh và PostgreSQL 17.12 qua Session pooler có TLS `verify-full`. Đã tạo một đơn xác nhận ở V4 và giữ nó qua lúc áp V5. Lan thấy đúng vé trên web, Minh mở cùng link nhận 404. So sánh SQL trước và sau xác nhận cùng mã đơn, mã vé, ghế, giờ và giá. Sự kiện cũ được gắn phạm vi `INTERNAL`.

| Ca | Web và SQL |
|---|---|
| Mua vé và mở lại | Lan trả đúng hạn. A01 thuộc đơn xác nhận, có đúng 1 vé và 1 chứng từ áp dụng. Mã vé trong trình duyệt trùng với PostgreSQL. |
| Tranh ghế | A01 suất 19:00 có 1 đơn của Lan, Minh giữ được A02. A01 suất 21:00 có 0 đơn. |
| Thử lại, hết hạn và thu muộn | Lần thất bại được thử lại trong hạn ban đầu. Sau hạn, đơn Lan có 0 vé, 0 chứng từ áp dụng và 1 khoản thu muộn để đối soát. A01 vẫn thuộc lượt giữ của Minh. |
| Đổi tài khoản | Lan tìm lại vé khi đăng nhập lại. Minh thấy 0 nội dung đơn của Lan qua lịch sử, phản hồi cũ, Back và link trực tiếp. |
| Dọn dữ liệu | Đã dọn 6 đơn của bộ nghiệm thu và fixture V4 riêng. Cả hai phép kiểm trả 0 dòng còn lại theo đúng phạm vi thử. |

Ca tương thích dùng `BOOKING_WEB_V4_ORDER_ID` và `BOOKING_WEB_V4_TICKET_ID` để mở đúng đơn và vé đã có trước khi áp V5. Cấp hai mã fixture thử của Lan cho tiến trình `SupabaseWebBookingIT` khi chạy lại ca này.

### T023 · Render demo

Render Free đưa SHA đã merge `39093eff40aa772152abb7c6908a9020d12b252e` lên lúc 05:59:43 (UTC+7). Supabase demo nâng từ V4 lên V5. Sáu sự kiện thử có sẵn được xếp vào `DEMO_ONLY`. Trang chủ mở công khai với ba sự kiện mẫu thuộc ba loại. Hai phiên Playwright đăng nhập bằng tài khoản Supabase Auth của Lan và Minh trên cùng URL. [Bản demo](https://event-ticket-booking-demo.onrender.com) · [Lượt deploy](https://dashboard.render.com/web/srv-dcc2i8rm8hqs73bl6sjg/deploys/dep-dcc8mj8n74is73ciiln0)

Playwright đạt 4/4 ca trong 3,8 phút với manifest `562e5746-6519-442f-afe8-c86b8fb71353`. `Assert-RenderAcceptance.ps1` khớp kết quả trình duyệt với SQL.

| Ca | Kết quả đối chiếu |
|---|---|
| Duyệt công khai và đăng nhập | Cả hai hồ sơ thấy ba sự kiện công khai. Lan đăng nhập từ trang chủ. Minh đăng nhập khi bấm **Giữ ghế**, trở lại đúng A01 suất 19:00 và có 0 POST giữ ghế trước khi xác nhận. |
| Mua vé và tra lại | Lan có 1 đơn xác nhận, 1 vé A01, 1 lần thanh toán, 1 chứng từ. Vé tìm lại sau đăng nhập trùng mã. Kiểm thêm sai mật khẩu, hết phiên, mất mạng, đổi Lan sang Minh và link đơn cũ. |
| Tranh ghế | Minh thắng với đúng 1 đơn A01 suất 19:00. Lan thấy thông báo ghế vừa được giữ. A02 suất đó và A01 suất 21:00 đều còn trống. |
| Hết hạn | Lan có 1 đơn hết hạn, 0 vé. Sau hạn, Minh có 1 đơn giữ A01 ở đúng suất. |

Toàn manifest có 4 đơn và 1 vé trước dọn. Preview và cleanup dùng cùng manifest. Verify sau dọn trả `absent` với 0 dòng ở cả 10 bộ đếm. Dấu kiểm SQL của dữ liệu bên ngoài manifest, gồm danh mục, suất, tồn ghế, đơn, vé và chứng từ có sẵn, khớp trước và sau thử.

### T024 · Bàn giao

| Tiêu chí | Bằng chứng |
|---|---|
| AC-01–03, AC-12 · Danh mục | T021 kiểm ba loại sự kiện, ảnh thiếu hoặc lỗi, tải lại danh mục, đổi suất, suất đóng bán và suất kín chỗ. T022 và T023 kiểm hai giờ của A01 và phạm vi đọc. |
| AC-04–07 · Giữ ghế | T021 kiểm giá, mã đơn, đồng hồ theo hạn gốc, tra lại khi mất phản hồi và lối quay về đúng suất. T022 và T023 đối chiếu tranh ghế, hết hạn và lượt giữ mới. |
| AC-08–11, AC-18 · Thanh toán, vé và quyền xem | T022 kiểm đúng 1 vé khi trả trong hạn, 0 vé khi hết hạn với mã lần thử, thử lại, thu muộn có mã tra cứu và quyền mở đơn V4. T021 và T023 kiểm tìm lại vé, lịch sử, Back, link cũ và đổi tài khoản. |
| AC-13–17 · Đăng nhập | T021 kiểm hai lối, hủy, giữ lựa chọn, đọc lại giá và tình trạng ghế, hiện/ẩn mật khẩu, lỗi và gửi lặp. T023 xác nhận lối đăng nhập từ trang chủ và từ ghế với hai tài khoản thật. |
| SC-01, SC-06 | T021 và T023 kiểm từ trang chủ và từ **Giữ ghế**, đọc lại ghế đã chọn và chờ khách xác nhận. |
| SC-02–04 | T022 và T023 đối chiếu một vé đúng chủ, một người thắng A01, hết hạn khi thanh toán còn chờ, thu muộn, giữ lại đúng suất và cách ly hai tài khoản. |
| SC-05 | T021 kiểm sáu màn hình ở 360 px và toàn bộ thao tác chính bằng bàn phím ở 1280 px. |

Các kết quả trên dùng mã ứng dụng từ `39093ef`. Dòng **Mã đơn** và ca kiểm sáu màn hình nằm trên nhánh nghiệm thu. Render đã kiểm bản `39093ef` theo kế hoạch dùng SHA đã merge. Bằng chứng ở đây ghi vai khách, số dòng, môi trường, mã lượt và SHA.
