# 002 · Hợp đồng thanh toán dự kiến

Các đường dẫn khách hàng dùng JWT hiện có. Backend lấy mã khách từ principal và tra đơn theo chủ sở hữu. Dữ liệu của người khác và mã đơn không tồn tại cùng trả 404. Thiếu danh tính trả 401.

| Tác nhân và thao tác | Đầu vào | Kết quả quan sát được |
|---|---|---|
| Chủ đơn · `POST /api/v1/bookings/{bookingId}/payments` | Header `Idempotency-Key` do khách phát sinh cho thao tác mới. Số tiền, loại tiền và chủ đơn lấy ở backend. | 201 kèm mã lần thử, PENDING, giá, loại tiền và hạn giữ ban đầu. Gửi lại cùng khóa của cùng chủ đơn trả 200 cùng mã và trạng thái hiện tại. Thiếu khóa trả 400. Khóa mới trong khi đang chờ kết quả, đã xác nhận, hết hạn hoặc mất ghế trả 409 với lý do. Thất bại đã xác minh cho phép dùng khóa mới nếu vẫn đủ điều kiện. |
| Chủ đơn · `GET /api/v1/bookings/{bookingId}/payment-summary` | Mã đơn | 200 gồm trạng thái đơn có hiệu lực, hạn giữ, kết quả các lần thử, khoản thu cần đối soát được quy đúng chủ, vé nếu có và có thể thử lại hay không. Khi hết hạn mà lần thử còn PENDING, trả EXPIRED, mã lần thử ban đầu, PENDING, danh sách vé rỗng và không cho thử lại. Khách thấy “Đơn hết hạn · Chưa rõ kết quả thanh toán”. Với mua muộn, hiển thị SUCCESS, EXPIRED, đang đối soát, 0 vé. Đơn mới sau khi giữ ghế có danh sách rỗng. |
| Cổng mô phỏng · `POST /api/v1/payment-gateway/results` | Tham chiếu giao dịch, mã lần thử, mã đơn, số tiền thập phân, loại tiền, kết quả, thời điểm do cổng ghi nhận. Chữ ký của cổng bao phủ toàn bộ nội dung gốc. Bí mật ký chỉ ở môi trường cổng và backend. | Sai chữ ký trả 401, dữ liệu không thể đọc trả 400. Với thông báo xác thực, trả 200 sau khi lưu kết quả hoặc hồ sơ đối soát, kể cả khi gửi lại. Kết quả chưa cuối giữ lần thử ở PENDING. Lỗi tạm thời trả 5xx để mô phỏng gửi lại cùng thông báo. |
| Người phụ trách · tra hồ sơ bằng mã giao dịch | Quyền đọc dành cho vận hành, mã giao dịch | Xem khoản thu thực tế, loại tiền, lý do, bằng chứng sai lệch và đơn nếu xác định được. Không công khai schema qua Supabase Data API. |

Ưu tiên kiểm tra quyền sở hữu trước khi trả lý do từ chối hoặc kết quả của khóa cũ. Với giao dịch mâu thuẫn hoặc chưa xác định đúng đơn, chỉ vận hành thấy dữ liệu chưa đối chiếu. Trình duyệt quay lại trang đặt vé chỉ kích hoạt tra cứu. Hợp đồng GET đơn của 001 tiếp tục hoạt động với các trường cũ.

## Dữ liệu trả về ở mốc 2

POST mở lần thanh toán trả `attemptId`, `status`, `amount`, `currency` và `expiresAt`. Backend lưu lần thử trước khi trả mã để bàn giao cho cổng mô phỏng. Nếu mất phản hồi hoặc tiến trình khởi động lại, khách gửi lại đúng khóa trên cùng đơn để lấy mã đã lưu. Khi một lần thử khác còn chờ, lỗi 409 có mã `PAYMENT_PENDING`. Đơn đã hết quyền mua trả `HOLD_UNAVAILABLE`.

GET tổng hợp trả `bookingId`, `bookingStatus`, `expiresAt`, `attempts`, `tickets`, `reviewReferences` và `canRetry`. Mỗi vé ghi mã vé, suất, mã ghế và số ghế. Với đơn đã xác nhận, khách tra cứu được vé cả khi thời điểm hiện tại đã qua hạn giữ ban đầu.

Cổng gửi chữ ký qua header `X-Gateway-Signature`. Nơi nhận dùng thuộc tính `booking.mock-gateway.secret`, kiểm chữ ký trên byte gốc trước khi đọc nội dung. API trả 200 sau khi giao dịch xử lý kết quả hoàn tất. Các ca độc lập cho việc thu muộn và tra cứu đối soát đầy đủ được nghiệm thu ở mốc 3 và 4.

## Đọc kết quả khi hết hạn giữ ghế

Trong `payment-summary`, cả hai trường hợp dưới đây đều có `bookingStatus=EXPIRED`, `tickets=[]` và `canRetry=false`. `attempts[].attemptId` là mã lần thanh toán khách đã nhận khi bắt đầu.

| Kết quả của lần thử | Dữ liệu đối soát | Nội dung cho chủ đơn |
|---|---|---|
| `PENDING` và chưa xác minh được khoản thu | `reviews=[]` và `reviewReferences=[]` khi đơn chỉ có lần thử này | Đơn hết hạn · Chưa rõ kết quả thanh toán. Dùng mã lần thử để tra cứu. |
| `SUCCESS` khi cổng báo thu đủ nhưng hệ thống xét quyền giữ từ đúng hạn trở đi | `reviews` chứa `reference` của giao dịch và `reason=HOLD_EXPIRED`. `reviewReferences` tiếp tục liệt kê mã giao dịch. | Đã thanh toán · Đơn hết hạn · Khoản tiền đang được đối soát. |

Lý do đối soát là thông tin của khoản thu. Hạn giữ và trạng thái vé của Minh được tra cứu qua đơn riêng của Minh.
