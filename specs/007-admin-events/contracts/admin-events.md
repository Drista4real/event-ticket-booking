# 007 · Hợp đồng quản trị và luồng đặt vé

Các đường dẫn API dưới đây có tiền tố `/api/v1`. Hai mã nhận diện dùng xuyên suốt là UUID đầy đủ của sự kiện và UUID của từng suất. Thời điểm được truyền ở dạng ISO 8601 và hiển thị theo giờ Việt Nam.

## Khu vực quản trị

| Lời gọi | Kết quả thành công |
|---|---|
| `GET /me/capabilities` | Giữ trường `canOrganize` và thêm `canAdmin`. Web hiện liên kết **Quản trị sự kiện** khi tài khoản có quyền. |
| `GET /admin/events?q=…` | Trả danh sách gồm `eventId`, `name`, `organizer`, `saleStatus`. Bỏ trống truy vấn để xem danh sách. Với UUID đầy đủ, khớp đúng mã. Với chuỗi khác, tìm đoạn tên theo nghĩa văn bản, không phân biệt hoa thường. Sắp xếp theo tên rồi mã. Không tìm thấy trả `200 []`. |
| `GET /admin/events/{eventId}` | Trả các trường trên, `asOf`, `sessions` và `stop`. Mỗi suất có `sessionId`, `startsAt`, `saleStatus`, `available`, `held`, `sold`, sắp theo giờ rồi mã. `stop` là null hoặc quyết định đầu tiên, đủ để tra lịch sử sau khi đăng nhập lại. |
| `POST /admin/events/{eventId}/stop-sales` | Chỉ nhận trường `reason`. Thành công lần đầu trả `201` cùng quyết định đã lưu. Yêu cầu hợp lệ gửi lại trả `200` cùng quyết định đó, kể cả khi người hoặc lý do của yêu cầu sau khác. Web dùng hai trường hợp để báo **Đã ngừng bán** hoặc **Sự kiện đã được ngừng bán trước đó**. |

`organizer` là null với sự kiện chưa có chủ, hoặc là đối tượng có `subject` và `displayName` (có thể null). Trạng thái sự kiện có ba giá trị `OPEN`, `CLOSED`, `STOPPED`. Trạng thái suất có hai giá trị `OPEN`, `CLOSED`. Quyết định gồm `eventId`, `adminSubject`, `stoppedAt`, `reason`. Không trả thông tin đơn hay danh tính người mua trong các kết quả quản trị.

Mọi API `/admin/*` trả `401` cho phiên thiếu hoặc hết hạn, `403` cho tài khoản đã đăng nhập thiếu quyền. Kiểm quyền cả khi gọi trực tiếp bằng mã. Với admin hợp lệ, mã không tồn tại hoặc sự kiện ngoài phạm vi trả `404`. Lý do thiếu, sai kiểu hoặc trắng trả `400` với trường lỗi `reason`. Với phản hồi quản trị, dùng `Cache-Control: no-store`.

## Web admin

Trên cùng website, nhập trực tiếp `/admin` sẽ đưa người dùng đến `/#/admin`. Liên kết trong app dùng hash sẵn có. Trang chi tiết dùng `/#/admin/events/{eventId}`. Mở link khi chưa đăng nhập sẽ hiện trang đăng nhập và tiếp tục tại đúng trang sau khi xác thực. Link công khai chỉ tải giao diện. Server xác thực riêng tất cả dữ liệu quản trị.

Danh sách có ô tìm theo tên hoặc mã. Trang chi tiết ghi mã, người tổ chức, trạng thái và số ghế ở từng giờ. Trước khi dừng, hiển thị tên, **mã đầy đủ**, số suất chịu ảnh hưởng, ô lý do và hai nút **Quay lại**, **Xác nhận ngừng bán**. Hủy thao tác chỉ đóng phần xác nhận. Nếu mất phản hồi, đọc lại chi tiết theo đúng mã trước khi cho thử lại. Khi đăng xuất, hết phiên hoặc đổi người dùng, bỏ dữ liệu quản trị và các phản hồi còn đang chờ của phiên cũ.

## Trang khách và đường dẫn cũ

| Điểm vào | Khi sự kiện đã ngừng bán |
|---|---|
| Danh sách công khai `GET /catalog/events` và danh sách cũ `GET /events` | Loại đúng mã sự kiện đã dừng. Tôn trọng phạm vi truy cập vốn có của từng danh sách. |
| `GET /catalog/events/{id}`, `GET /catalog/sessions/{id}/seats` và các URL cũ `GET /events/{id}/sessions`, `GET /sessions/{id}/seats` | Với sự kiện từng công khai nay đã dừng, trả `410` và `{"code":"EVENT_SALES_STOPPED"}`. Trang cũ hiện **Sự kiện đã ngừng bán** và đường về trang chủ. Link ảnh bìa công khai của sự kiện đã dừng trả `404`. |
| `POST /sessions/{id}/holds` | Khách đã đăng nhập nhận `409 EVENT_SALES_STOPPED` và 0 đơn mới. Web bỏ lựa chọn ghế cũ và kết thúc thao tác. `SESSION_CLOSED` tiếp tục dùng cho suất đóng hoặc qua giờ theo lịch. |
| `/demo/catalog/*` | Chỉ phục vụ sự kiện `DEMO_ONLY` theo quy tắc 004/005. Mã của sự kiện công khai gửi vào luồng demo trả `404`. |
| `GET /bookings`, `GET /bookings/{id}`, mở lần trả tiền, đọc kết quả và xem vé | Chủ đơn dùng các đường dẫn cũ ngay cả khi trang sự kiện trả `410`. Minh mở đơn của Lan nhận `404`. Lượt thất bại đã xác minh có thể thử lại trong hạn ban đầu. Lượt còn PENDING tại hạn ghi rõ mã lần thử và 0 vé. |

Chi tiết đơn của chủ đơn có trường `eventSalesStopped` kiểu boolean. Khi đơn hết hạn và trường này là `true`, web đưa khách về danh sách sự kiện.

Phản hồi cho khách chỉ cho biết việc ngừng bán. Người thực hiện, thời điểm thao tác quản trị và lý do chỉ xuất hiện trong API quản trị. [Đặc tả 007](../spec.md) · [Thanh toán 002](../../002-booking-payment/spec.md)
