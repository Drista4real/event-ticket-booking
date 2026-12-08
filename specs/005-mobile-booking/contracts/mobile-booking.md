# 005 · Hợp đồng danh mục và đặt vé web

## Đọc danh mục

| GET | Điều kiện | Dữ liệu và lỗi |
|---|---|---|
| `/api/v1/catalog/events` | Khách vãng lai hoặc đã đăng nhập | Mảng `EventCard` có ít nhất một suất tương lai, sắp theo `nextStartsAt`, rồi `eventId`. Suất đóng vẫn góp ngày để khách thấy sự kiện chưa mở bán. |
| `/api/v1/catalog/events/{eventId}` | Sự kiện `PUBLIC` | `EventCard` và `sessions[]` có `sessionId`, `startsAt` của các suất tương lai `OPEN` theo giờ tăng dần. Danh sách có thể rỗng. |
| `/api/v1/catalog/sessions/{sessionId}/seats` | Suất thuộc sự kiện `PUBLIC` | `SessionInventory`; khi đóng hoặc đã bắt đầu, trả `CLOSED` với danh sách ghế rỗng. |

ID hợp lệ nhưng không tồn tại hoặc sai phạm vi trả 404. Cache của truy vấn tồn ghế phải cho phép đọc mới khi quay lại từ đăng nhập, xung đột hoặc hết hạn. Nội dung danh mục chỉ gồm trường công khai. Gọi GET công khai không cần gửi bearer; trạng thái phiên hết hạn không cản trở việc duyệt danh mục.

Hỗ trợ `#/demo/events/{eventId}` bằng GET `/api/v1/demo/catalog/events/{eventId}` và `/api/v1/demo/catalog/sessions/{sessionId}/seats`. Hai API tương ứng với hợp đồng chi tiết và ghế, yêu cầu khách đã đăng nhập, profile `demo & !prod` và đối tượng `DEMO_ONLY`. Link lấy từ event ID của manifest 004. Không có đường liệt kê fixture trong trang chủ. Con đường công khai và demo đều kiểm tra phạm vi ở phía máy chủ. Danh mục đã xác thực của 003 giữ URL, cấu trúc và hành vi cho bên gọi cũ.

## Giữ ghế và dữ liệu riêng

- `POST /api/v1/sessions/{sessionId}/holds` tiếp tục yêu cầu phiên hợp lệ. Client 005 gửi `seatId` và `expectedPrice`, với giá VND máy chủ vừa trả. Bên gọi 001–004 chỉ gửi `seatId` vẫn giữ hành vi đã có. Giá sai định dạng trả 400; giá thay đổi trả 409 với `code=PRICE_CHANGED`, không có đơn mới. Client làm mới ghế và hiển thị lại giá để xác nhận. Giữ thành công vẫn trả 201 với ID đơn và hạn giữ.
- `GET /api/v1/bookings`, chi tiết, thanh toán và vé giữ quy tắc chủ sở hữu hiện tại. Link cũ `#/bookings/{bookingId}` tiếp tục mở sau khi đăng nhập đúng chủ, khách khác chỉ thấy màn hình từ chối hoặc không tìm thấy tổng quát. Đọc công khai không trả ID đơn, chủ ghế, mã lần thử hoặc mã vé.
- Chi tiết đơn của chủ đơn có thêm `eventId` và `eventVisibility` để mở lại đúng suất. Các đơn cũ thiếu sự kiện vẫn quay về trang chủ.
- Nếu mất phản hồi giữ ghế, tra đơn của người gửi theo đúng suất/ghế trước khi cho bấm lại. Khi vẫn chưa xác định được kết quả, hiện **Kiểm tra đơn** và giữ hành động gửi lại ở trạng thái chờ. Hồi quy 001–002 kiểm tranh ghế, hết hạn, thu tiền muộn và cấp tối đa một vé.

## Điều hướng khách

| Điểm đến | Hành vi |
|---|---|
| `#/` hoặc URL gốc | Trang chủ và nút **Đăng nhập** nếu chưa có phiên. |
| `#/events/{eventId}` | Xem chi tiết, chọn giờ và ghế. Đổi suất xóa lựa chọn ghế cũ. |
| `#/events/{eventId}/sessions/{sessionId}` | Mở từ đơn hết hạn và chọn đúng suất nếu vẫn đang mở bán. Đường dẫn demo dùng cùng hậu tố sau `#/demo/events/{eventId}`. |
| `#/sign-in` | Chung một form. Khi mở từ giữ ghế, hiện thông tin lựa chọn. Hủy quay lại trang trước. Đăng nhập thành công tra tồn ghế mới, giữ lựa chọn nếu hợp lệ và chờ khách xác nhận. Nếu phiên hết hạn, giữ phần duyệt công khai và yêu cầu đăng nhập lại khi thao tác cần quyền. |
| `#/bookings`, `#/bookings/{bookingId}` | Danh sách đơn, đơn đang giữ hoặc kết quả vé. Xóa dữ liệu riêng đã tải và hủy request cũ khi đổi tài khoản. Chỉ dùng đích trở về nội bộ đã nhận diện. |
| `#/demo/events/{eventId}` | Chạy ca từ manifest qua API demo, sử dụng chung màn hình chọn giờ/ghế. |
