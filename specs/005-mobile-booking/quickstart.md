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
