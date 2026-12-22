# 008 · Kế hoạch mở bán lại sự kiện

**Đã hoàn thành 4 mốc** · Kế hoạch ngày 09/12/2026 trên nền `develop` tại `0d47faa`. [Đặc tả đã duyệt](spec.md) · [Task theo mốc](tasks.md) · [Nghiệm thu trên Supabase dev](quickstart.md#nghiệm-thu-supabase-dev-t023)

Khi workshop của Mai được mở lại, Minh dùng đúng đường dẫn cũ để đặt ghế trống ở suất còn bán. Nếu Lan đang giữ A01, đơn của Lan tiếp tục theo giá và hạn ghi trên đơn. Việc mở lại tác động đến quyền nhận lượt giữ mới của sự kiện.

## Bốn mốc bàn giao

| Mốc | Backend | Frontend | Điều kiện nghiệm thu |
|---|---|---|---|
| 1 · Lưu lịch sử từ 007 · T001–T005 | Flyway V8 chuyển từng lần dừng cũ thành quyết định đầu tiên. Dùng quyết định mới nhất ở mọi chỗ đọc và ghi trạng thái bán. | Chạy hồi quy màn hình admin và trang khách với hợp đồng 007. | Cùng một workshop và vé đối chứng trước/sau V8. Đúng admin, lý do, thời điểm dừng. Trang chủ, ảnh, link cũ, đơn và việc giữ ghế đều phản ánh lần dừng đó. |
| 2 · Admin mở lại đúng workshop · T006–T012 | Xem trước suất đủ điều kiện, kiểm quyền, xét lại giờ và ghi quyết định trong một giao dịch. | Hiện mã đầy đủ, chủ sự kiện, suất nào nhận khách, lý do và xác nhận. Làm mới trang chi tiết sau thao tác. | AC-01–03. Trong hai workshop trùng tên, chỉ workshop Mai hiện lại. Chỉ suất 19:00 nhận giữ. Hủy, sai quyền hoặc đến đúng giờ bắt đầu của suất cuối đều tạo 0 lần mở. |
| 3 · Lan và Minh tiếp tục đặt vé · T013–T017 | Kiểm hai thứ tự mở và giữ ghế, đơn còn hạn, thu muộn, ghế đã bán và số ghế từng suất. | Kiểm link cũ, giá, hạn, trạng thái ghế và vé qua các màn hình khách hiện có. | AC-04–06. Lan nhận 1 vé khi trả trong hạn. Ở lượt độc lập, đơn Lan hết hạn có 0 vé, khoản thu muộn đi đối soát và Minh giữ được A01. |
| 4 · Tra lịch sử và nghiệm thu · T018–T024 | Đọc đủ các quyết định theo thứ tự và kiểm hai admin cùng mở, gửi lại, xác nhận của lần dừng cũ. Nghiệm thu với Supabase dev. | Hiện lịch sử trong chi tiết admin, kiểm đọc lại sau đăng nhập và phục hồi khi mất phản hồi. | AC-07–08. Hai admin chỉ tạo 1 lần mở. Hai chu kỳ cho đúng 4 quyết định. Đối chiếu AC-01–08 qua bộ kiểm cục bộ và các ca dev trong phiếu nghiệm thu. |

## Thiết kế và phạm vi kỹ thuật

Dùng Java 25, Spring Boot 4.2, Spring JDBC cho nghiệp vụ quản trị, kho ghế JPA hiện có, PostgreSQL/Flyway trên Supabase. React/TypeScript và Vite phục vụ cùng trang chi tiết admin hiện tại. JUnit với PostgreSQL Testcontainers kiểm giao dịch thật, Vitest kiểm trạng thái form, Playwright kiểm hành trình trên trình duyệt. Hai môi trường kiểm thời điểm khác nhau được ghi trong [phiếu nghiệm thu](quickstart.md).

- **Nguồn trạng thái bán** là nhật ký theo mã sự kiện. Số thứ tự xác định quyết định cuối, đồng thời nhận diện lần dừng mà admin đã xem. Chốt điều kiện suất bằng giờ máy chủ sau khi lấy khóa. [Mô hình dữ liệu](data-model.md) · [Các lựa chọn thiết kế](research.md)
- **Phạm vi backend** gồm migration trong `backend/src/main/resources/db/migration/` và các gói `admin`, `catalog`, `inventory`, `booking` dưới `backend/src/main/java/vn/eventbooking/`. Luồng trả tiền 002 được kiểm hồi quy với đơn của chính khách.
- **Phạm vi web** gồm `frontend/src/admin/`, luồng khách đang có trong `frontend/src/catalog/`, `frontend/src/bookings/`, `frontend/src/payments/` và `frontend/e2e/`. Tablet và laptop là mốc sản phẩm sau 008. [Hợp đồng API và web](contracts/event-sales.md)
- **Vận hành** chuyển V7 sang V8 và ứng dụng tương ứng trong cùng đợt nâng cấp. Nghiệm thu trước trên dev. Phiếu kiểm có bước đối chiếu quyền runtime, dữ liệu V7 và cách phục hồi.

## Quy ước dự án

Constitution trong repo hiện là mẫu. Trước và sau thiết kế, đối chiếu với đặc tả đã duyệt, quyền admin ở server, toàn vẹn đơn và lịch sử, cùng quy ước Git. Mỗi mốc triển khai dùng nhánh feature từ develop, viết ca kiểm trước khi đổi hành vi và ghi bằng chứng khi có bản chạy. [Quy ước Git](../../AGENTS.md)
