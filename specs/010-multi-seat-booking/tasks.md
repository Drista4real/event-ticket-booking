# Việc cần làm cho 010

## 1 · Chuẩn bị

- [X] T001 Kiểm tra giao diện 009, các kịch bản trong `specs/010-multi-seat-booking/quickstart.md` và công cụ kiểm thử.

## 2 · Nền tảng

- [X] T002 Viết ca tích hợp về nhóm ghế, dữ liệu thanh toán và vé trong `backend/src/test/java/vn/eventbooking/MultiSeatBookingTest.java` (FR03–07).
- [X] T003 Tạo `backend/src/main/resources/db/migration/V12__multi_seat_booking.sql` theo [Attempt.amount và Ticket.sessionSeat](data-model.md) và giữ khóa ngoại (FR06).

## 3 · US1 · Chọn nhóm (P1)

Đạt khi chọn, bỏ, giới hạn và trở lại sau đăng nhập đúng AC01–03.

- [X] T004 [P] [US1] Bổ sung kiểm thử giới hạn, tổng và đăng nhập trong `frontend/src/catalog/HoldFlow.test.tsx`, chuyển bộ chọn ghế của các ca cũ trong `frontend/src`, `frontend/e2e` và `frontend/integration` (FR01–02).
- [X] T005 [US1] Mở rộng lựa chọn theo [Hold.seats](data-model.md) trong `frontend/src/bookings/bookingLinks.ts`, `frontend/src/bookings/format.ts` và `frontend/src/catalog/Seats.tsx`. Giữ kiểu chữ, vùng chạm và trạng thái ở `frontend/src/catalog/event-detail.css` (FR01).
- [X] T006 [US1] Khôi phục và xác nhận cả nhóm trong `frontend/src/auth/SignIn.tsx`, `frontend/src/bookings/BookingArea.tsx` và `frontend/src/catalog/Seats.tsx` (FR02).

## 4 · US2 · Giữ và giải phóng cùng lúc (P1)

Đạt khi kiểm tranh chấp, khôi phục và đúng hạn theo AC04–07.

- [X] T007 [US2] Kiểm [Hold.seats](data-model.md) ở `backend/src/main/java/vn/eventbooking/booking/api/SeatHoldController.java`, giữ cả nhóm qua `backend/src/main/java/vn/eventbooking/booking/application/SeatHoldService.java` (FR03).
- [X] T008 [US2] Khóa theo thứ tự trong `backend/src/main/java/vn/eventbooking/inventory/SessionSeatRepository.java`, dọn nhóm theo [SessionSeat.status và Booking.status](data-model.md) trong `backend/src/main/java/vn/eventbooking/booking/application/SeatExpiryService.java` (FR03, FR05).
- [X] T009 [US2] Ghi, đọc và tổng hợp [Booking.items](data-model.md) trong `backend/src/main/java/vn/eventbooking/booking/persistence/BookingWriter.java`, `backend/src/main/java/vn/eventbooking/booking/application/SeatHoldReceipt.java` và `backend/src/main/java/vn/eventbooking/booking/application/BookingListEntry.java` (FR03, FR07).
- [X] T010 [P] [US2] Đối chiếu chính xác tập ghế và chặn gửi chồng yêu cầu chưa rõ trong `frontend/src/catalog/Seats.tsx` và `frontend/src/bookings/BookingArea.tsx` (FR04).

## 5 · US3 · Thu tiền và xem vé (P1)

Đạt khi kiểm đủ vé, phát lại, thanh toán muộn và quyền đọc theo AC08–10.

- [X] T011 [US3] Dùng [Attempt.amount và Ticket.sessionSeat](data-model.md) trong `backend/src/main/java/vn/eventbooking/payment/application/PaymentAttemptService.java`, `backend/src/main/java/vn/eventbooking/payment/application/PaymentResultService.java` và `backend/src/main/java/vn/eventbooking/payment/application/WebMockCheckout.java` (FR05–06).
- [X] T012 [P] [US3] Kiểm đơn nhiều ghế đầu cuối trong `frontend/e2e/multi-seat.spec.ts` (FR01–07).
- [X] T013 [US3] Hiện ghế, tổng tiền và vé trong `frontend/src/bookings/Booking.tsx`, `frontend/src/bookings/MyBookings.tsx`, `frontend/src/account/Account.tsx`, kiểm tra `frontend/src/payments/Checkout.tsx` (FR07).

## 6 · Hoàn thiện

- [X] T014 Cập nhật `README.md`, chạy kiểm thử và xem ảnh theo `specs/010-multi-seat-booking/quickstart.md`. Xác minh hồi quy 1 ghế và SC01–04.
- [X] T015 Kiểm tra GitHub Actions của PR vào develop theo `.github/workflows/` và ghi kết quả nghiệm thu.

## Thứ tự và triển khai

T001 → T002–03 → US1 → US2 → US3 → T014–15. Chạy thử đầu tiên với hai ghế chọn được và một tổng đúng. Hoàn thiện giao dịch trước khi bật mua nhóm. Có thể chuẩn bị kiểm thử T004 trong lúc rà kiểu lựa chọn, T010 độc lập với truy vấn khóa T008 và T012 độc lập với T011. Mọi phần dùng chung tệp thực hiện tuần tự.
