# 002 · Công việc và tiêu chí nghiệm thu thanh toán

[Đặc tả](spec.md) · [Kế hoạch](plan.md) · [Mô hình](data-model.md) · [Hợp đồng](contracts/payments.md) · [Lệnh chạy theo mốc](quickstart.md)

Các đường dẫn `main/` và `test/` dưới đây tính từ `backend/src/`. Tên file mới là đích triển khai dự kiến. Với mỗi hành vi, chạy test thấy lỗi đúng nguyên nhân trước khi triển khai rồi chạy lại. Các ô chỉ được đánh dấu khi có kết quả kiểm thử.

## Mốc 1 · Chuẩn bị và nền dữ liệu (T001–T004)

- [x] T001 Chuẩn bị dữ liệu hai khách, hai suất có cùng A01, giá đã chốt và đồng hồ điều khiển được trong `test/java/vn/eventbooking/PaymentTestFixture.java`. Tái sử dụng fixture 001. Đăng ký fixture chỉ trong môi trường test.
- [x] T002 [P] Viết `test/java/vn/eventbooking/PaymentSchemaTest.java` kiểm cài từ trống và nâng V1 có đơn cũ, giữ nguyên giá lẻ, một lần thử chờ mỗi đơn, duy nhất mã thu, vé và khoản thu được áp dụng. Thử vi phạm từng ràng buộc ở hai giao dịch.
- [x] T003 [P] Viết test trước trong `test/java/vn/eventbooking/MockGatewayTest.java`, sau đó dựng cổng mô phỏng trong `main/java/vn/eventbooking/payment/gateway/MockPaymentGateway.java`. Kiểm chữ ký, sai nguồn, thay đổi nội dung, kết quả chưa cuối và gửi lại sau lỗi tạm thời. Chỉ bật điều khiển phát sự kiện trong test/dev.
- [x] T004 Thêm `main/resources/db/migration/V2__create_booking_payments.sql` theo [data-model.md](data-model.md) cho `Attempt.id`, `Attempt.booking`, `Attempt.requestKey`, `Attempt.amount`, `Attempt.currency`, `Attempt.status`, `Receipt.reference`, `Receipt.attempt`, `Receipt.outcome`, `Receipt.amount`, `Receipt.currency`, `Receipt.appliedBooking`, `Ticket.booking`, `Ticket.sessionSeat`, `Review.reference`, `Review.reason`. Giữ liên kết với dòng đơn V1. Chạy lại T002 và Flyway validate.

**Qua mốc** khi T002–T003 đạt và đơn cũ vẫn đọc được bằng hợp đồng 001.

## Mốc 2 · US1 · Trả đúng hạn và nhận vé (P1)

- [x] T005 [P] [US1] Viết `test/java/vn/eventbooking/PaymentCheckoutTest.java` cho AC-01, AC-02, AC-03. Kiểm giá chốt sau khi đổi giá bán, còn chờ khi đóng trang, bán và cấp một vé trước hạn, dọn hết hạn sau xác nhận và độc lập giữa hai suất.
- [x] T006 [P] [US1] Viết `test/java/vn/eventbooking/PaymentApiTest.java` cho AC-03, AC-10 và [hợp đồng giao tiếp](contracts/payments.md). Bao phủ 401, 404 của chủ khác và đơn không tồn tại, tạo 201, gửi lại 200, hai thao tác mở đồng thời, dữ liệu cũ và GET đơn của 001.
- [x] T007 [US1] Trong `main/java/vn/eventbooking/payment/application/PaymentAttemptService.java`, kiểm chủ đơn, hạn, quyền giữ và giá từ dòng đơn, xử lý khóa gửi lại và một lần chờ. Lưu trước khi bàn giao cho cổng. Khi khởi động lại giữa hai bước, tiếp tục cùng mã lần thử. FR-01, FR-02.
- [x] T008 [US1] Trong `main/java/vn/eventbooking/payment/application/PaymentResultService.java` và `main/java/vn/eventbooking/inventory/SessionSeatRepository.java`, xác minh nguồn và khớp tham chiếu, số tiền, loại tiền. Khóa dòng ghế, đọc lại đồng hồ rồi ghi SUCCESS, CONFIRMED, SOLD và vé trong một giao dịch. Từ chối bán khi bất kỳ điều kiện nào thiếu. FR-02, FR-03.
- [x] T009 [US1] Nối POST, GET cho khách và callback của cổng theo hợp đồng trong `main/java/vn/eventbooking/payment/api/PaymentController.java` và `main/java/vn/eventbooking/booking/api/BookingSecurity.java`. Chỉ callback có xác thực riêng của cổng. Trả đủ trạng thái đơn, tiền và vé cho chủ đơn. Chạy T005–T006. FR-01, FR-06.

**Qua mốc** khi một lượt thanh toán đúng hạn có đúng một vé cho Linh, còn lần thử đang chờ có 0 vé và không thể bắt đầu lần mới bằng khóa khác.

## Mốc 3 · US2 · Thu muộn và bảo toàn ghế của khách sau (P1)

- [x] T010 [US2] Viết `test/java/vn/eventbooking/LatePaymentTest.java` cho AC-04, AC-05, AC-06. Dùng đồng hồ kiểm 18:09:59 và 18:10:00, callback phải chờ khóa qua hạn, dọn ghế trước/sau callback, ghế trống hoặc Minh đã giữ/mua. Kiểm thêm lần thử PENDING đi qua hạn khi cổng vẫn im lặng. Đếm vé và hồ sơ đối soát.
- [x] T011 [US2] Phối hợp `main/java/vn/eventbooking/booking/application/SeatExpiryService.java` với `main/java/vn/eventbooking/payment/application/PaymentResultService.java`. Phân giải đúng ghế lịch sử, chỉ giải phóng khi chủ hiện tại khớp, lưu thu muộn cùng hồ sơ đối soát và không cấp vé. Từ chối mở lần mới cho đơn hết hạn. FR-04.
- [x] T012 [US2] Trong `main/java/vn/eventbooking/payment/api/PaymentController.java`, hiển thị đồng thời khoản thu thành công, đơn hết hạn và lý do đối soát cho chủ đơn. Với EXPIRED và PENDING, kiểm chủ đơn thấy kết quả chưa rõ, đúng mã lần thử, 0 vé và không thể thử lại. Bổ sung kiểm HTTP vào `test/java/vn/eventbooking/PaymentApiTest.java`, đối chiếu với dữ liệu T010. FR-06.

**Qua mốc** khi Linh có 0 vé ở đúng hạn và người đọc xác định được A01 còn trống, đang do Minh giữ hay đã bán cho Minh.

## Mốc 4 · US3 · Thử lại, gửi lặp và đối soát (P2)

- [x] T013 [P] [US3] Viết `test/java/vn/eventbooking/PaymentRetryTest.java` cho AC-07 và AC-10. Thử lại bằng khóa mới trước hạn sau FAILED, lặp khóa cũ, bấm hai lần, chặn khi kết quả còn PENDING hoặc đã hết hạn. So sánh hạn giữ trước/sau và kiểm người khác bị từ chối.
- [x] T014 [P] [US3] Viết `test/java/vn/eventbooking/PaymentDeliveryTest.java` cho AC-08, AC-09 và hai trường hợp biên. Gửi trùng tuần tự/đồng thời, gửi lại sau hạn cho cả hai kết quả, hai mã thu cho một đơn, cùng mã khác nội dung, thất bại sau thành công, sai chữ ký/đơn/giá/tiền tệ. Kiểm số vé, số khoản thu, số hồ sơ và chủ ghế.
- [x] T015 [US3] Hoàn thiện `main/java/vn/eventbooking/payment/application/PaymentAttemptService.java` và `main/java/vn/eventbooking/payment/application/PaymentResultService.java`. Cho phép thử lại sau FAILED theo hạn gốc. Dùng định danh và bằng chứng để phân biệt gửi lại, sai lệch và thu thừa. Bảo toàn thành công đã ghi, kể cả khi lần thất bại đến sau. FR-02, FR-05.
- [x] T016 [US3] Trong `main/java/vn/eventbooking/payment/persistence/PaymentReviewRepository.java`, lưu bằng chứng có nguồn xác thực kể cả khoản thu chưa xác định được đơn. Bổ sung truy vấn chỉ đọc theo mã giao dịch và hướng dẫn phân quyền tối thiểu cho vận hành ở `backend/README.md` (tính từ gốc repo). Xác nhận vận hành tra được lý do, khách không đọc được hồ sơ của người khác. Chạy T013–T014. FR-05, FR-06.

**Qua mốc** khi gửi lại cùng mã không cấp thêm vé hay nhân đôi đối soát, hai khoản thu thật còn truy vết riêng và Linh thử lại được trong hạn gốc sau một thất bại đã xác minh.

## Mốc 5 · Hồi quy và kiểm chứng tích hợp

- [ ] T017 Viết `test/java/vn/eventbooking/PaymentRecoveryTest.java` để gây lỗi trước commit, gửi lại sau rollback, và gửi lại sau mất phản hồi lúc đã commit. Đối chiếu giao dịch, vé, đơn, ghế và đối soát. Chuẩn bị `test/java/vn/eventbooking/SupabaseBookingPaymentIT.java` theo quickstart, chạy Maven verify cùng toàn bộ test 001 và kiểm tương thích hợp đồng cũ.
- [ ] T018 Chạy phép thử Supabase trên project phát triển với hai danh tính riêng. Ghi bằng chứng V2, kết quả HTTP, số thu/vé, quyền xem và kết quả dọn dữ liệu tại [quickstart.md](quickstart.md), cập nhật PR triển khai cuối. Chỉ đánh dấu SC-01–SC-04 đạt sau khi đối chiếu.

## Quan hệ phụ thuộc và bảng đối chiếu

T001 tạo dữ liệu dùng chung. T002 và T003 làm song song, T004 dựa trên T002. Các mốc tiếp theo theo thứ tự 2 → 3 → 4 → 5. Trong US1, T005 và T006 dùng hai file test riêng. Trong US2, luồng xử lý và kết quả tra cứu đi tuần tự để cùng phản ánh một quyết định hết hạn. Trong US3, T013 và T014 có thể viết song song trước T015.

| Kết quả cần chứng minh | Yêu cầu | Task chứng minh |
|---|---|---|
| SC-01 · AC-01, AC-02 · đơn, ghế và vé cùng chủ | FR-01, FR-02, FR-03 | T005–T009, T017–T018 |
| SC-02 · AC-04, AC-05, AC-06 · tiền muộn, 0 vé, đúng chủ ghế | FR-04, FR-06 | T010–T012, T018 |
| SC-03 · AC-03, AC-07, AC-09, AC-10 · chờ, thử lại, nguồn không hợp lệ và quyền xem | FR-01, FR-02, FR-06 | T003, T005–T007, T009, T013–T016 |
| SC-04 · AC-08 và hai ca biên · tối đa một vé, tra được từng khoản thu | FR-03, FR-05, FR-06 | T004, T008, T014–T018 |
