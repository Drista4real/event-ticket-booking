# Tính năng 001 · Kiểm chứng API giữ ghế

## Chạy trên máy phát triển

Trong PowerShell, mở thư mục `backend`, bật Docker và chạy `.\mvnw.cmd clean verify`. `SeatHoldApiTest` dùng JWT ký bằng khóa thử và PostgreSQL của Testcontainers. Test kiểm tra cả trạng thái đơn ở đúng hạn giữ, danh tính khách và các trường hợp từ chối theo [hợp đồng API](contracts/seat-holds.md).

## Chạy T012 trên Supabase phát triển

1. Chọn project phát triển, bật signing key ES256 hoặc RS256 trong Supabase Auth và chuẩn bị hai tài khoản khách thử riêng biệt.
2. Cấu hình JDBC và tài khoản Flyway theo [hướng dẫn backend](../../backend/README.md#kết-nối-project-supabase-phát-triển). Cả hai JDBC URL phải trỏ tới database `postgres` của project đã chọn và có `sslmode=verify-full` cùng chứng chỉ CA phù hợp.
3. Đặt `BOOKING_DEV_PROJECT_REF` thành mã project. Đăng nhập riêng từng khách và cấp hai access token còn hạn qua biến môi trường của tiến trình `BOOKING_TEST_TOKEN_A`, `BOOKING_TEST_TOKEN_B`. Giữ token và mật khẩu trong máy chạy.
4. Trong `backend`, chạy lệnh dưới đây. Maven chỉ chạy phép kiểm Supabase khi chỉ định đích danh lớp này.

```powershell
.\mvnw.cmd '-Dtest=SupabaseSeatHoldIT' test
```

Spring Boot áp dụng migration, rồi phép kiểm gọi `Flyway.validate()`. Nó tạo một suất mới với ghế A01, gửi hai POST qua HTTP đồng thời và kiểm tra một phản hồi `201`, một `409 SEAT_HELD`. Khách thắng đọc được đơn `PENDING_PAYMENT`, khách còn lại nhận `404`. Phép kiểm đối chiếu UUID khách thắng, dòng đơn và chủ ghế trong PostgreSQL rồi dọn các bản ghi của riêng lần chạy.

## Kết quả

| Môi trường | Trạng thái |
|---|---|
| PostgreSQL Testcontainers | Chạy lại `verify` với `postgres:17.12-alpine`, cùng phiên bản PostgreSQL với project phát triển. Cả 18 test đạt, gồm 4 test API. |
| Supabase phát triển | T012 đạt lúc 00:01 ngày 29/11/2026 (UTC+7) trên project `event-ticket-booking-dev`. Maven ghi nhận 1 test đạt. Flyway áp dụng V1 và chạy `validate()` thành công. |

Lan và Minh gửi đồng thời hai yêu cầu giữ ghế A01 của cùng một suất.

| Khách | Giữ ghế A01 | Xem đơn vừa tạo |
|---|---|---|
| Minh | `201 Created`, đơn `PENDING_PAYMENT` | `200 OK` |
| Lan | `409 Conflict`, mã `SEAT_HELD` | `404 Not Found` |

Trước khi dọn dữ liệu thử, test xác nhận PostgreSQL có đúng một dòng đơn cho ghế của suất này. Đơn thuộc Minh và ghế ở trạng thái `HELD` trỏ đến đúng đơn đó. Khi chạy lại, cả hai khách đều có thể là người giữ ghế thành công.
