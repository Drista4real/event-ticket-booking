# Quy ước Git của dự án

- Mở PR từ `feature/*` và `defect/*` vào `develop`.
- Chỉ merge từ `develop` vào `main`. Không commit trực tiếp lên `main`.
- Viết commit theo mẫu `<type>: <short description>` với đúng một dấu cách sau dấu hai chấm. Các type hợp lệ gồm `feat`, `fix`, `docs`, `refactor`, `test` và `chore`.
- Với tính năng giữ ghế theo suất diễn, dùng mã `001` trong tên nhánh, tiêu đề PR, commit và tài liệu. `A01` là số ghế trong ví dụ nghiệp vụ và dữ liệu kiểm thử.

# Quy ước thiết kế và kiểm tra giao diện

Khi thiết kế, triển khai, sửa hoặc đánh giá giao diện, luôn gọi cả hai skill theo thứ tự dưới đây. Áp dụng cho màn hình khách mua vé, người tổ chức và quản trị viên.

1. Dùng `$ui-ux-pro-max` để đối chiếu yêu cầu với hệ thống thiết kế hiện có, chọn bố cục, kiểu chữ hỗ trợ tiếng Việt, màu sắc, khoảng cách và trạng thái tương tác. Kiểm tra độ tương phản, thao tác bàn phím và vùng chạm.
2. Dùng `$design-taste-frontend` để định hướng hình ảnh, phân cấp nội dung và đánh giá kết quả trên trình duyệt. Giữ thao tác chính của từng màn hình dễ tìm. Không tự thay bằng `$gpt-taste`.

## Trước khi triển khai

- Đọc đặc tả liên quan và xem giao diện hiện tại. Với màn hình mới hoặc thay đổi lớn về bố cục, tạo mockup cho điện thoại và máy tính trước khi viết mã.
- Dùng ảnh bìa phù hợp với từng sự kiện khi có ảnh. Thiết kế cả trường hợp thiếu ảnh hoặc tải ảnh lỗi, tên dài và danh mục trống.
- Giữ nguyên quy tắc nghiệp vụ, phân quyền và các luồng đã nghiệm thu trong phạm vi thay đổi giao diện.

## Trước khi hoàn thành

- Dùng Playwright chụp và trực tiếp xem ảnh màn hình đã thay đổi ở chiều rộng 390, 768 và 1440 px. Kiểm tra thêm các kích thước mà đặc tả yêu cầu. Sửa lỗi tràn, ngắt dòng, khoảng trống bất hợp lý hoặc nút bị che rồi chụp lại.
- Thử các thao tác chính và trạng thái liên quan. Nếu có sửa mã giao diện, chạy `npm run test:unit`, `npm run build` và `npm run test:e2e` trong `frontend/`. Giữ các kiểm thử hồi quy hiện có.
- Báo kết quả kiểm tra và đường dẫn ảnh đã xem. Nếu thiếu skill hoặc không chạy được bước nào, nêu rõ phần chưa xác minh.

# Quy trình kiểm thử và triển khai demo

1. Khi phát triển, chạy các unit test liên quan và kiểm tra giao diện trực tiếp trên máy. Với thay đổi giao diện, thực hiện đầy đủ các bước kiểm tra ở trên. Mặc định không khởi động Docker trên máy người dùng.
2. Khi mở PR vào `develop`, dùng GitHub Actions để chạy các kiểm thử cần Docker, bao gồm kiểm thử tích hợp backend trong `mvn verify`. Kiểm tra kết quả CI trên commit mới nhất của PR và xử lý lỗi trước khi merge.
3. Sau khi merge vào `develop`, triển khai đúng commit đã merge lên bản demo Render. Chờ trạng thái `live`, kiểm tra trang chủ, `/healthz`, `/api/v1/catalog/events` và thử các luồng vừa thay đổi trên demo. Dùng tài khoản và dữ liệu thử nghiệm riêng cho thao tác ghi, bảo toàn dữ liệu hiện có.
4. Chỉ mở Docker cục bộ khi cần môi trường cô lập trên máy, chẳng hạn để tái hiện lỗi CI, thử migration hoặc kiểm tra tranh chấp ghế. Ghi lại ID các container do tác vụ khởi động. Khi kết thúc, kể cả khi kiểm thử lỗi hoặc bị hủy, tự dừng các container đó và xác minh trạng thái. Giữ nguyên các container đã chạy từ trước.
