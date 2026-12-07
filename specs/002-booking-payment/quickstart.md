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

1. Dùng project phát triển, JDBC xác minh TLS, Flyway và hai JWT khách còn hạn theo [hướng dẫn 001](../001-session-seat-hold/quickstart.md). Lớp kiểm thử tự sinh bí mật cổng mô phỏng cho tiến trình và tắt lịch quét hết hạn trong tiến trình đó. Chỉ dùng dữ liệu mới mang định danh của lần chạy. Các fixture dọn toàn bảng chỉ chạy trong Testcontainers.
2. Sau T017, chạy `.\mvnw.cmd '-Dtest=SupabaseBookingPaymentIT' test`. Test kiểm tra cấu hình project, áp dụng các migration còn thiếu đến V3 (V2 tạo các bảng thanh toán, V3 tạo view đối soát), chạy Flyway validate và gọi backend qua HTTP. Dùng đồng hồ thử chỉ trong tiến trình kiểm thử. Mở các lần giữ độc lập cho từng ca.
3. **Mua đúng hạn.** Linh giữ ghế, mở lần thử, cổng báo thu đủ trước hạn rồi gửi lại. Linh đọc được đơn CONFIRMED và một vé. Minh đọc đơn hoặc bắt đầu trả cho đơn này đều nhận 404. Đối chiếu một chứng từ được áp dụng và một vé cho đúng ghế của suất.
4. **Thu muộn.** Trong ca độc lập, để đơn Linh hết hạn rồi cho Minh giữ lại ghế. Trước khi cổng trả kết quả, Linh đọc lại đơn và thấy “Đơn hết hạn · Chưa rõ kết quả thanh toán”, mã lần thử trùng với mã nhận lúc bắt đầu và 0 vé. Kiểm không thể trả lại cho đơn cũ và chưa ghi khoản thu cần đối soát. Sau đó cổng báo thành công cho Linh. Linh thấy SUCCESS, EXPIRED, đang đối soát và 0 vé. Kiểm A01 vẫn giữ cho Minh và tài khoản vận hành tra được khoản thu theo mã giao dịch.
5. **Thử lại.** Mô phỏng một thất bại rồi mở lần thử mới trong hạn cũ. Phát một kết quả còn chờ và kiểm yêu cầu mới bị chặn. Sau thành công, gửi trùng và gửi thêm một mã giao dịch thu tiền khác. Kiểm chỉ một vé, khoản thu thêm có hồ sơ đối soát.
6. Trước khi dọn dữ liệu, ghi phiên bản migration, kết quả HTTP, số giao dịch, số vé, chủ ghế và số hồ sơ đối soát vào PR triển khai. Dọn riêng bản ghi của lần thử theo thứ tự phụ thuộc.

### Bằng chứng T017

Ngày 07/12/2026, Maven `clean verify` chạy 44 test trên PostgreSQL 17.12 bằng Testcontainers, gồm hồi quy 001 và hai ca phục hồi của 002. Cả 44 đạt.

| Điểm gián đoạn | Trước khi gửi lại | Sau khi gửi lại cùng thông báo |
|---|---|---|
| PostgreSQL từ chối commit khi cấp vé | 0 chứng từ, 0 vé, 0 hồ sơ đối soát. Lần thử còn PENDING, đơn còn chờ và ghế còn giữ cho khách. | 1 chứng từ, 1 vé, đơn CONFIRMED, ghế SOLD cho đúng đơn, 0 hồ sơ đối soát. |
| Cổng mất phản hồi sau khi backend commit | Đơn đã xác nhận, ghế đã bán, có 1 chứng từ và 1 vé. | Số chứng từ và vé đều vẫn bằng 1, chủ ghế giữ nguyên. |

### Chạy lại T018

Cấp các biến JDBC, Flyway, project ref và token A/B cho cùng tiến trình PowerShell theo hướng dẫn 001. A và B là hai khách thử khác nhau. Trong thư mục `backend`, chạy:

```powershell
.\mvnw.cmd '-Dtest=SupabaseBookingPaymentIT' test
```

Ba phép thử gọi backend qua HTTP thật và kiểm tra dữ liệu đã commit bằng SQL. Ở ca đối soát, kết nối Flyway tạo vai trò chỉ đọc trong một giao dịch, tra mã khoản thu rồi rollback vai trò và các quyền thử. Tài khoản Flyway cần quyền tạo vai trò và cấp quyền trên view trong project dev. Mỗi ca dùng suất, ghế và mã giao dịch riêng. Cuối mỗi ca, test xóa dữ liệu của ca đó và kiểm tra số bản ghi còn lại.

### Kết quả T018 trên Supabase dev

Lượt chạy lại kết thúc lúc 14:27:18 ngày 07/12/2026 (UTC+7) trên project `event-ticket-booking-dev`. Maven ghi nhận 3/3 ca đạt, 0 lỗi và 0 bỏ qua. Flyway validate thành công trên schema `booking_app` ở V3, gồm bảng thanh toán V2 và view đối soát V3.

| Ca | Kết quả HTTP và dữ liệu đã đối chiếu |
|---|---|
| Lan trả đúng hạn | Giữ ghế và mở thanh toán trả 201. Hai thông báo cùng mã đều trả 200. Đơn CONFIRMED, A01 SOLD cho đơn Lan, 1 khoản thu được áp dụng và 1 vé khớp ghế, suất. Minh xem kết quả hoặc mở thanh toán cho đơn Lan đều nhận 404. |
| Lan hết hạn, Minh giữ lại A01 | Lan xem đơn nhận 200 với EXPIRED, lần thử PENDING còn nguyên mã, 0 vé và 0 hồ sơ đối soát. Mở lần mới trả 409. Khi cổng xác nhận đã thu, lần thử thành SUCCESS, đơn vẫn EXPIRED và có 0 vé. Vận hành tra được HOLD_EXPIRED; A01 vẫn HELD cho đơn Minh. |
| Thử lại và thu thừa | Sau FAILED, lần mới trả 201 với hạn gốc. Khi còn PENDING, mở thêm lần thử trả 409 và đơn có 0 vé. Sau khi gửi trùng và thu thêm bằng mã khác, có 2 khoản thu, 1 khoản áp dụng và 1 vé. Vai trò chỉ đọc tra được EXTRA_PAYMENT theo mã thu thêm. |

Sau từng ca, giao dịch dọn fixture đã commit. Kiểm tra sau dọn ghi nhận 0 suất, ghế, ghế theo suất và chứng từ còn lại theo định danh của ca. Vai trò và quyền thử đối soát được rollback. Đối chiếu ba ca Supabase với bộ hồi quy T017 (gồm các biến thể ghế đã bán cho Minh, thông báo sai lệch, lỗi trước commit), SC-01 đến SC-04 đều đạt.
