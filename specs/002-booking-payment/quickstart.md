# 002 · Hướng dẫn nghiệm thu theo mốc

Các lệnh dưới đây dùng **sau khi triển khai task tương ứng**. Mở PowerShell trong thư mục `backend`, dùng JDK 25 và Docker cho các test PostgreSQL. Tạo A01 ở hai suất và dùng đồng hồ thử để đặt thời điểm chính xác. Mỗi ca có dữ liệu riêng.

| Sau mốc | Chạy trong PowerShell | Quan sát |
|---|---|---|
| 1 | `.\mvnw.cmd '-Dtest=PaymentSchemaTest,MockGatewayTest' test` | Nâng từ V1 có đơn và từ database trống. Bảo toàn giá cũ, các ràng buộc dữ liệu hoạt động. Chữ ký sai bị từ chối. |
| 2 | `.\mvnw.cmd '-Dtest=PaymentCheckoutTest,PaymentApiTest' test` | Giữ A01 lúc 18:00 cho Linh. Mở lần thử, đóng trang rồi gửi kết quả có chữ ký. Chốt trước hạn cho 1 vé. Tra với danh tính Minh trả 404. |
| 3 | `.\mvnw.cmd '-Dtest=LatePaymentTest,PaymentApiTest' test` | Đặt đồng hồ đúng hạn khi chưa chạy dọn ghế. Lặp với ghế đã sang Minh. Ép callback đợi khóa qua hạn bằng hai giao dịch và điểm đồng bộ. So sánh khoản thu, chủ ghế và số vé sau commit. |
| 4 | `.\mvnw.cmd '-Dtest=PaymentRetryTest,PaymentDeliveryTest' test` | Đổi thứ tự thông báo, phát đồng thời, gửi lại sau hạn, kiểm tra lần thử và kết quả tra cứu đối soát. |
| 5 | `.\mvnw.cmd '-Dtest.postgres.image=postgres:17.12-alpine' verify` | Chạy toàn bộ test tự động, gồm cả 001, kiểm rollback rồi gửi lại. Kiểm số thu, vé, đơn, ghế và khoản đối soát. |

## Cổng mô phỏng ở mốc 1


Flyway migrate và validate chạy trên PostgreSQL trong Testcontainers. Cổng mô phỏng được đăng ký ở profile `dev` hoặc `test`. Cấp thuộc tính `booking.mock-gateway.secret` từ môi trường chạy với bí mật ngẫu nhiên ít nhất 32 byte. Test đơn vị tự tạo bí mật cho mỗi lần chạy.

Cổng tạo thông báo JSON chứa mã giao dịch, mã lần thử, mã đơn, số tiền, VND, trạng thái và giờ của cổng. Chữ ký là HMAC-SHA256 dạng hex trên toàn bộ byte UTF-8 của thông báo. Khi nơi nhận trả 5xx, cổng gửi lại một lần với cùng nội dung và chữ ký. Từ mốc 2, nơi nhận là POST `/api/v1/payment-gateway/results`. Trong Testcontainers, `PaymentCheckoutTest` dùng mã lần thử đã lưu để gửi thông báo có chữ ký qua HTTP mô phỏng (MockMvc), rồi tra cứu vé bằng danh tính của chủ đơn.

## Kịch bản tích hợp trên Supabase phát triển ở mốc 5

1. Dùng project phát triển, JDBC xác minh TLS, Flyway và hai JWT khách còn hạn theo [hướng dẫn 001](../001-session-seat-hold/quickstart.md). Cấu hình bí mật riêng cho cổng mô phỏng của lần thử qua môi trường. Chỉ dùng dữ liệu mới mang định danh của lần chạy. Các fixture dọn toàn bảng chỉ chạy trong Testcontainers.
2. Sau T017, chạy `.\mvnw.cmd '-Dtest=SupabaseBookingPaymentIT' test`. Test xác nhận đúng project, áp dụng V2, chạy Flyway validate và gọi backend qua HTTP. Dùng đồng hồ thử chỉ trong tiến trình kiểm thử. Mở các lần giữ độc lập cho từng ca.
3. **Mua đúng hạn.** Linh giữ ghế, mở lần thử, cổng báo thu đủ trước hạn rồi gửi lại. Linh đọc được đơn CONFIRMED và một vé. Minh đọc đơn hoặc bắt đầu trả cho đơn này đều nhận 404. Đối chiếu một chứng từ được áp dụng và một vé cho đúng ghế của suất.
4. **Thu muộn.** Trong ca độc lập, để đơn Linh hết hạn rồi cho Minh giữ lại ghế. Trước khi cổng trả kết quả, Linh đọc lại đơn và thấy “Đơn hết hạn · Chưa rõ kết quả thanh toán”, mã lần thử trùng với mã nhận lúc bắt đầu và 0 vé. Kiểm không thể trả lại cho đơn cũ và chưa ghi khoản thu cần đối soát. Sau đó cổng báo thành công cho Linh. Linh thấy SUCCESS, EXPIRED, đang đối soát và 0 vé. Kiểm A01 vẫn giữ cho Minh và tài khoản vận hành tra được khoản thu theo mã giao dịch.
5. **Thử lại.** Mô phỏng một thất bại rồi mở lần thử mới trong hạn cũ. Phát một kết quả còn chờ và kiểm yêu cầu mới bị chặn. Sau thành công, gửi trùng và gửi thêm một mã giao dịch thu tiền khác. Kiểm chỉ một vé, khoản thu thêm có hồ sơ đối soát.
6. Trước khi dọn dữ liệu, ghi phiên bản migration, kết quả HTTP, số giao dịch, số vé, chủ ghế và số hồ sơ đối soát vào PR triển khai. Dọn riêng bản ghi của lần thử theo thứ tự phụ thuộc. Trạng thái nghiệm thu hiện tại là **chưa chạy**.
