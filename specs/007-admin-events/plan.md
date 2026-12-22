# 007 · Kế hoạch triển khai quản trị sự kiện

**[Đã nghiệm thu](quickstart.md)** · Kế hoạch ngày 09/12/2026 · `feature/007-admin-events-plan`

Admin tìm đúng workshop của Mai giữa hai sự kiện trùng tên, xem ghế theo giờ và ngừng bán khi cần. Sau khi quyết định có hiệu lực, Minh mở trang chọn ghế cũ sẽ được báo đã ngừng bán. Lan đã có đơn thì vẫn có thể thanh toán trong hạn ban đầu. [Đặc tả đã duyệt](spec.md) · [Danh sách task](tasks.md)

## Các mốc bàn giao

| Mốc | Backend | Frontend | Điều kiện duyệt |
|---|---|---|---|
| **1 · Tra cứu sự kiện** · T001–T008 | Flyway V7, quyền admin cấp sẵn, tìm theo tên/mã, người tổ chức và thống kê từng suất. | Vào từ `/admin`, đăng nhập, tìm kiếm, mở chi tiết và làm mới số ghế. | Admin phân biệt được hai workshop trùng tên. Khi A01 hết hạn, 19:00 chuyển từ **18/1/1** sang **19/0/1**, còn 21:00 là **12/0/0**. Lan, Mai và khách chưa đăng nhập không đọc được dữ liệu quản trị. |
| **2 · Ngừng bán đúng sự kiện** · T009–T016 | Ghi quyết định một lần theo mã sự kiện, chặn lượt giữ mới, lọc danh mục và xử lý link cũ. | Xác nhận tên, mã, số suất và lý do. Admin tra lại lịch sử. Khách thấy thông báo khi mở link cũ hoặc bấm giữ từ trang đang mở. | Dừng workshop Mai chặn cả 19:00 và 21:00. Minh vẫn giữ được ghế ở workshop An. Hủy thao tác ghi 0 quyết định. Hai admin gửi đồng thời chỉ ghi 1 quyết định. |
| **3 · Bảo toàn đơn và vé** · T017–T020 | Kiểm hai thứ tự giữ ghế và ngừng bán bằng hai giao dịch. Kiểm thanh toán trước, đúng và sau hạn qua luồng 002. | Từ **Đơn của tôi**, khách mở lại đơn đang giữ, trả tiền, đọc kết quả hoặc tìm lại vé cũ sau khi sự kiện đã ẩn. | Cả ba ca trả trong hạn đều cho đúng 1 vé. Từ đúng hạn có 0 vé và có thông tin lần thử hoặc đối soát phù hợp. Minh mở đơn của Lan bị từ chối. |
| **4 · Nghiệm thu tích hợp** · T021–T023 | Chạy Maven verify, nâng V6 lên V7 trên dữ liệu thử và đối chiếu quyết định, đơn, vé trên Supabase dev. | Chạy Vitest, build, Playwright và thử từ trình duyệt với Auth thật trên dev. | Có kết quả cho AC-01 đến AC-10, ghi rõ ca chạy trên dev và ca dùng giao dịch hoặc đồng hồ kiểm thử. Đối chiếu vé cũ, sự kiện ngoài lượt thử và kết quả dọn dữ liệu. |

Mốc 1 có thể demo độc lập ở chế độ tra cứu. Mốc 2 bàn giao cùng lúc thao tác admin và phản hồi trên web khách. Mốc 3 tập trung vào thời điểm xác minh khoản thu. Mốc 4 đối chiếu ba vai trò trên cùng dữ liệu. Các task và tiêu chí trong PR này đều dành cho giai đoạn triển khai.

## Kiến trúc và thư mục

- **Backend** dùng Java 25, Spring Boot, Spring Security, JDBC/JPA và Flyway hiện có. Dự kiến đặt kiểm quyền, truy vấn và lệnh ngừng bán tại `backend/src/main/java/vn/eventbooking/admin/`. Dữ liệu ở PostgreSQL trên Supabase, schema `booking_app`. Dùng `sub` của JWT đã xác thực để tra quyền cho từng lời gọi.
- **Dữ liệu** gồm danh sách admin, tên hiển thị tùy chọn của người tổ chức và một bản ghi ngừng bán cho mỗi sự kiện đã dừng. Một quyết định có hiệu lực cho mọi suất. Đếm ghế theo quy tắc 006. Giữ ghế lấy khóa chia sẻ trên sự kiện, admin lấy khóa ghi trên cùng sự kiện. Quyền đối với đơn đã tạo tiếp tục do 001 và 002 xử lý. [Căn cứ thiết kế](research.md) · [Mô hình và giao dịch](data-model.md)
- **Frontend** dùng React/TypeScript/Vite của website hiện tại. `frontend/src/admin/` chứa danh sách, chi tiết và xác nhận ngừng bán. Tích hợp với `auth/`, `bookings/` và `catalog/`. Trang quản trị ghi mã sự kiện đầy đủ và giờ Việt Nam. Trạng thái ghế còn trống và trạng thái suất đóng bán có nhãn riêng. [Hợp đồng web và API](contracts/admin-events.md)
- **Kiểm thử** dùng JUnit, MockMvc, PostgreSQL Testcontainers, Vitest và Playwright. Lượt dev dùng web, backend và Supabase Auth cùng project. [Dữ liệu mẫu, lệnh chạy và kết quả cần ghi](quickstart.md)

## Phụ thuộc và kiểm tra thiết kế

Đặc tả 007 đã được duyệt trong PR #50. Giữ phạm vi admin cấp sẵn, ngừng bán cấp sự kiện và tra cứu lịch sử. Mở bán trở lại thuộc phiên bản sau. Mỗi mốc đi từ `develop` qua một nhánh `feature/*` và PR riêng. Viết test cho hành vi mới trước phần triển khai tương ứng.

Constitution của Spec Kit trong repo hiện là mẫu chưa phê chuẩn. Khi rà soát thiết kế trước và sau bước lập mô hình, dùng đặc tả đã duyệt và quy ước Git của dự án. Bốn điều cần thể hiện được trong bài kiểm là quyền admin ở server, đúng mã sự kiện, một lần ngừng bán có hiệu lực cho mọi suất và thanh toán theo hạn giữ gốc. [Quy ước dự án](../../AGENTS.md)
