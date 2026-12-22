# 006 · Kế hoạch triển khai khu vực người tổ chức

**[Đã nghiệm thu](quickstart.md)** · Kế hoạch ngày 09/12/2026 · `feature/006-organizer-plan`

Mai có thể chuẩn bị workshop, tự mở bán và theo dõi số ghế từng suất. Đặc tả đã duyệt yêu cầu giá vé nguyên dương theo VND và chỉ cho xuất bản khi **tất cả** các suất hợp lệ. [Đặc tả 006](spec.md) · [Danh sách task](tasks.md)

## Các mốc bàn giao

| Mốc | Backend | Frontend | Điều kiện để duyệt mốc |
|---|---|---|---|
| **1 · Mai lưu được bản nháp** · T001–T006 | Flyway V6, tài khoản tổ chức, tra quyền theo chủ, tạo và mở lại nháp. | Lối vào sau đăng nhập, danh sách riêng, tạo bằng tên và sửa nội dung. | Mai đăng nhập lại và mở được bản nháp. An, Lan và khách chưa đăng nhập không thể đọc hoặc thay đổi bản nháp qua link. Khách tra được vé cũ sau V6. |
| **2 · Mai chuẩn bị ảnh, lịch và giá** · T007–T012 | Lưu ảnh có thể thay, quản lý các suất soạn, bảo vệ từng ID con. | Tải và xem ảnh, sửa địa điểm, thêm/sửa/bỏ suất, nhập VND và xem số ghế. | Hai suất có 20 và 12 ghế độc lập. Bỏ suất thử chỉ ảnh hưởng suất đó. Mất kết nối khi thay ảnh vẫn mở lại được ảnh cũ. Nháp chưa có ghế để khách giữ. |
| **3 · Khách mua được vé** · T013–T019 | Xuất bản nguyên tử, xử lý bấm lại, khóa thông tin đã chốt, mở rộng danh mục 005. | Nêu đúng suất cần sửa, xác nhận mở bán, chỉnh mô tả/ảnh sau xuất bản, hiển thị giờ, giá và địa điểm cho khách. | Một suất sai thì 0 suất mở bán. Hai lần bấm hợp lệ tạo đúng một sự kiện. Lan mua A01 lúc 19:00 nhận một vé, A01 lúc 21:00 vẫn trống và đúng giá. |
| **4 · Mai theo dõi ghế và nghiệm thu** · T020–T025 | Tổng hợp theo suất và mốc thời gian, đối chiếu đơn hiện tại, kiểm tra quyền xem. | Thống kê có chữ cho từng nhóm và từng giờ, làm mới, xử lý hết phiên. | Với 20 ghế, lần lượt thấy 19/1/0 → 20/0/0 → 19/1/0 → 19/0/1. Thu tiền muộn không tăng số vé đã bán. Chạy hồi quy và ghi bằng chứng trên Supabase dev. |

Mốc 1 và 2 hoàn thành câu chuyện soạn sự kiện (US1). Mốc 3 khép kín vòng từ người tổ chức đến người mua (US2). Sau mốc 4, người tổ chức tự đối chiếu được sức chứa với kết quả đặt chỗ (US3).

## Kiến trúc và thư mục

- Giữ một website React/TypeScript/Vite. `frontend/src/organizer/` chứa danh sách, trình soạn và thống kê. `frontend/src/auth/` và `frontend/src/bookings/bookingLinks.ts` xử lý phiên và hash route. `frontend/src/catalog/` đọc dữ liệu mới cho khách.
- Spring Boot/Java 25 mở rộng theo nghiệp vụ tại `backend/src/main/java/vn/eventbooking/organizer/`. Dùng cùng Spring Security, JDBC, giao dịch PostgreSQL và Flyway như các phần hiện có. Điểm tích hợp với luồng mua nằm trong `catalog/`. Checkout vẫn dùng cổng mô phỏng VND.
- `backend/src/main/resources/db/migration/` chứa V6 bổ sung dữ liệu chủ và bản soạn. Các bảng tồn, đơn, thanh toán và vé V1–V5 phục vụ khách như trước. Dự kiến lưu ảnh nhỏ trong PostgreSQL trên Supabase. [Quyết định và phương án đã cân nhắc](research.md) · [Mô hình dữ liệu](data-model.md)
- Dùng Maven verify và PostgreSQL Testcontainers cho giao dịch, Vitest cho giao diện và Playwright cho các luồng nhiều tài khoản. Thử trên máy trước, nghiệm thu Auth và dữ liệu thật trên Supabase dev. Triển khai Render sẽ dùng SHA đã merge ở bước phát hành riêng. [Hợp đồng](contracts/organizer.md) · [Cách nghiệm thu](quickstart.md)

## Phụ thuộc và kiểm tra thiết kế

Mỗi mốc phát triển từ `develop` sau khi mốc trước được duyệt. Viết test thất bại trước phần triển khai tương ứng. Backend và frontend có thể bắt đầu test riêng khi đã thống nhất hợp đồng. Tích hợp trên cùng dữ liệu trước khi đánh dấu đạt.

Đã đối chiếu trước và sau thiết kế với quy ước Git của repo và đặc tả đã duyệt. Constitution Spec Kit hiện là mẫu chưa phê chuẩn. Cơ sở kiểm tra là quyền theo chủ, tính riêng tư của bản nháp, xuất bản trong một giao dịch và tương thích với các đơn cũ. Thay đổi được bàn giao qua `feature/*` vào `develop`.
