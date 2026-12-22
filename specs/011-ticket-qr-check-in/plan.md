# Implementation Plan · 011 Vé QR và check-in

Nhánh `feature/011-ticket-qr-check-in` · 23/12/2026 · [Đặc tả](spec.md)

## Summary
Cấp mã riêng theo vé và ghi nhận một lần vào cửa. Khách mở mã theo ghế. Người kiểm chọn suất, quét qua camera hoặc nhập tay.

## Technical Context
Java 25, Spring Boot, JDBC, PostgreSQL và Flyway V13. Web React 19, TypeScript, Be Vietnam Pro, qrcode.react và jsQR. Camera HTTPS hoặc loopback. Một lần đọc khi mở từng mã, tải bộ giải mã khi bật camera, tối đa khoảng 5 khung mỗi giây. Đơn 1–6 vé, hai cửa kiểm đồng thời. Kiểm bằng JUnit, MockMvc, Testcontainers trong CI, Vitest và Playwright.

## Constitution Check
Trước và sau thiết kế, constitution còn là mẫu. Tuân thủ AGENTS.md, feature vào develop, không mở Docker cục bộ, tách quyền và bảo toàn nghiệp vụ 001–010. Không có ngoại lệ.

## Project Structure
- [Nghiên cứu](research.md), [dữ liệu](data-model.md), [hợp đồng](contracts/check-in.md), [nghiệm thu](quickstart.md) và [mockup](mockups.md).
- Backend tại `backend/src/main/java/vn/eventbooking/admission/` và `backend/src/main/resources/db/migration/`. Dùng Clock và danh tính JWT của ứng dụng. Kiểm tra điều kiện và ghi lượt trong cùng giao dịch.
- Frontend tại `frontend/src/admission/`, nối vào Checkout, BookingArea, các trang sự kiện đã xuất bản. Dùng chung màn hình giữa hai vai trò. Không thay luồng thanh toán.
- Kiểm thử tại `backend/src/test/java/vn/eventbooking/`, `frontend/src/admission/` và `frontend/e2e/`.
