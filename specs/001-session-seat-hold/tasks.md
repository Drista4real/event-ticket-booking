# Tính năng 001 · Công việc triển khai giữ một ghế theo suất diễn

Nguồn nghiệp vụ: [đặc tả](spec.md), [kế hoạch bốn mốc](plan.md), [mô hình dữ liệu](data-model.md) và [hợp đồng REST](contracts/seat-holds.md). Mốc 1 nghiệm thu ở tầng cơ sở dữ liệu. Các ca AC yêu cầu đơn, khách hoặc API được nghiệm thu ở các mốc sau.

## Mốc 1 · Nền dữ liệu

- [x] T001 Dựng ứng dụng Java 25 với Maven Wrapper, Spring Boot, JPA, Flyway và Testcontainers trong `backend/pom.xml` và `backend/src/main/java/vn/eventbooking/EventBookingApplication.java`.
- [x] T002 Viết `backend/src/test/java/vn/eventbooking/SeatSchemaTest.java` và `backend/src/test/resources/fixtures/a01.sql`. Kiểm tra cùng ghế A01 được mở bán ở hai suất 19:00 và 21:00, còn bản ghi tồn kho thứ hai của cùng ghế trong cùng suất bị từ chối.
- [x] T003 Tạo schema nghiệp vụ qua Flyway trong `backend/src/main/resources/db/migration/V1__create_seat_inventory.sql`. Áp dụng các ràng buộc của [mô hình dữ liệu](data-model.md) cho ghế theo địa điểm, cặp suất và ghế, quyền giữ, giá tại lúc đặt và hạn giữ của đơn.
- [x] T004 Cấu hình `backend/src/main/resources/application.yaml`, ánh xạ ghế trong `backend/src/main/java/vn/eventbooking/inventory/SessionSeat.java`, hướng dẫn kết nối ở `backend/README.md`. Chạy Maven verify từ DB trống trên PostgreSQL.

## Mốc 2 · US1 giữ một ghế và US3 chọn đúng suất

- [x] T005 [US1] Viết các ca giữ thành công, suất đóng bán và rollback trong `backend/src/test/java/vn/eventbooking/SeatHoldServiceTest.java`. Dùng fixture ghế đã bán để kiểm AC-08 và AC-09.
- [x] T006 [US1] Triển khai giao dịch giữ ghế, lưu giá và tạo đơn trong `backend/src/main/java/vn/eventbooking/booking/application/SeatHoldService.java`. Nghiệm thu AC-01, AC-08 và AC-09 bằng test của T005.

## Mốc 3 · US2 hết hạn và US3 tranh ghế

- [ ] T007 [P] [US2] Viết `backend/src/test/java/vn/eventbooking/SeatExpiryTest.java` cho hai phía mốc 18:10:00 và tác vụ dọn cũ sau khi Minh đã giữ ghế.
- [ ] T008 [P] [US3] Viết `backend/src/test/java/vn/eventbooking/SeatContentionTest.java` dùng hai giao dịch độc lập tranh cùng ghế, sau đó kiểm tra số đơn và chủ ghế.
- [ ] T009 [US2] Thống nhất kiểm tra hạn trên đường đọc, đặt lại và tác vụ nền trong `backend/src/main/java/vn/eventbooking/booking/application/`. Kiểm AC-04, AC-05.
- [ ] T010 [US3] Áp dụng khóa theo dòng ghế của suất trong `backend/src/main/java/vn/eventbooking/inventory/`. Kiểm AC-07, sau đó lặp lại với 100 yêu cầu cùng ghế.

## Mốc 4 · API và tích hợp

- [ ] T011 [US1] Viết test tại `backend/src/test/java/vn/eventbooking/SeatHoldApiTest.java` và nối POST giữ ghế, GET đơn với principal trong `backend/src/main/java/vn/eventbooking/booking/api/` theo hợp đồng REST.
- [ ] T012 Kiểm chứng trên project Supabase phát triển với hai khách, chạy Flyway validate, đối chiếu quyền sở hữu đơn và ghi kết quả ở `specs/001-session-seat-hold/quickstart.md`.

T001–T004 là nền cho T005–T006. Sau mốc 2, T007 và T008 có thể viết độc lập; mốc 4 dùng kết quả của mốc 3. AC-02, AC-03 và AC-06 thuộc lần tích hợp thanh toán và vé.
