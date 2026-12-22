# Kế hoạch 010 · Đặt nhiều ghế trong một đơn

**Nhánh** `feature/010-multi-seat-booking` · 22/12/2026 · [Đặc tả](spec.md)

## Tóm tắt

Mở rộng một lần giữ ghế và một lần thanh toán sang nhóm 1–6 ghế cùng suất. Giữ luồng đơn cũ, xác nhận hoặc từ chối cả nhóm. Mỗi vé có mã riêng. [Nghiên cứu](research.md) giải thích thứ tự khóa và cách tính tiền.

## Bối cảnh kỹ thuật

Ứng dụng web dùng TypeScript 5.9, React 19, Spring Boot 4.2, Java 25, JPA và JDBC cùng giao dịch PostgreSQL. Nâng cấp bằng Flyway. Dùng JUnit, Testcontainers qua GitHub Actions, Vitest và Playwright. Không thêm dịch vụ hay thư viện. Một lần gửi cho cả nhóm, một truy vấn danh sách theo chủ đơn, tránh truy vấn từng đơn. Kiểm tra ở 360, 390, 768 và 1440 px. Trạng thái đã chọn cần dấu chọn, tiêu điểm bàn phím, khoảng cách 8 px và vùng chạm tối thiểu 44 px.

## Kiểm tra quy ước

Constitution hiện là mẫu chưa phê chuẩn. Đối chiếu AGENTS.md trước và sau thiết kế. Dùng nhánh feature vào develop, không mở Docker cục bộ. Giữ giao dịch và phân quyền của 001–009. Đã chọn phương án chỉ thay đổi ràng buộc cần thiết, giữ vé và giá lịch sử. Không có ngoại lệ.

## Cấu trúc và các giai đoạn

- Tài liệu tại `specs/010-multi-seat-booking/` gồm [mô hình](data-model.md), [hợp đồng](contracts/holds.md), [nghiệm thu](quickstart.md) và danh sách việc.
- Chuẩn bị kiểm thử và V12 ở `backend/src/main/resources/db/migration/`. Đặt mã Java trong `backend/src/main/java/vn/eventbooking/`, kiểm thử tại `backend/src/test/java/vn/eventbooking/`.
- US1. `frontend/src/catalog`, `auth`, `account`, `bookings` giữ đúng nhóm qua đăng nhập và hiển thị tổng. Dùng lại lưới ghế và thanh hành động.
- US2. `booking` và `inventory` xử lý yêu cầu, chốt nhóm và hết hạn. Đối chiếu khôi phục với danh sách của khách. Truy vấn trạng thái ghế và thống kê vẫn theo từng ghế.
- US3. `payment/application` xử lý kết quả, cấp vé theo ghế. `frontend/src/bookings` và `payments` hiển thị đơn và vé. Kiểm tra cả luồng cũ trong `frontend/e2e` và `frontend/integration`.
- Kiểm thử hồi quy và chụp ảnh trước khi gửi PR. Bản demo cần áp dụng V12 riêng trước khi chạy mã mới. Không phát hành trong phạm vi PR này.
