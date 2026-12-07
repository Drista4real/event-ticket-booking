# 003 · Hợp đồng dự kiến cho giao diện web

Tất cả đường dẫn bên dưới có tiền tố `/api/v1`. Web chuyển access token Supabase của khách. Thiếu hoặc hết hạn phiên trả 401; đơn hoặc lần thử thuộc khách khác trả 404. Không đưa mã khách vào tham số chọn chủ. Ngày giờ truyền kèm múi giờ, web trình bày theo giờ Việt Nam. Giá dùng giá trị tiền chính xác kèm VND.

| Phương thức và đường dẫn | Đầu vào, kết quả và hành vi |
|---|---|
| GET /events (mới) | Danh sách gồm eventId và tên, kể cả sự kiện chưa có suất. |
| GET /events/{eventId}/sessions (mới) | Các suất còn mở được sắp theo thời gian; mỗi suất có sessionId và startsAt. Sự kiện hợp lệ chưa có suất trả 200 với danh sách rỗng; sai ID sự kiện trả 404. |
| GET /sessions/{sessionId}/seats (mới) | Trả `sessionId`, `saleStatus`, `serverNow` và mảng `seats`. Mỗi ghế gồm `seatId`, `seatNumber`, `price` (chuỗi thập phân, ví dụ `"150000.50"`), `currency` (VND) và `status` (AVAILABLE/HELD/SOLD). Không đưa thông tin người giữ vào kết quả. Suất đã đóng ngừng cho chọn ghế. |
| POST /sessions/{sessionId}/holds (001) | Gửi seatId, hiện đơn khi nhận 201. Dùng mã lỗi 001 để xử lý ghế đã giữ, đã bán hoặc suất đóng và nạp lại dữ liệu. |
| GET /bookings/{bookingId} (001 mở rộng) | Giữ các trường và mã trả về cũ; bổ sung eventName (suất chưa liên kết có nhãn “Suất cũ”), startsAt, bookedPrice (chuỗi thập phân), currency và serverNow để vẽ chi tiết khi tải lại. |
| POST /bookings/{bookingId}/payments và GET /bookings/{bookingId}/payment-summary (002) | Gửi Idempotency-Key khi mở lần thử. Tái dùng mã lần thử, expiresAt, canRetry, trạng thái đơn, các lần thử, vé và các khoản đối soát. Xử lý cả 409 khi còn PENDING hoặc đã hết quyền mua. |
| POST /bookings/{bookingId}/payments/{attemptId}/simulate (mới, dev/test) | Chỉ chủ đơn được kích hoạt trả thử cho đúng lần thử. Server lấy số tiền và liên kết đơn từ lần thử, tạo kết quả qua cổng mô phỏng, gửi qua bước xác minh của 002. Gửi lại cùng thao tác phải tái dùng cùng mã và bằng chứng của kết quả cuối kể cả khi mất phản hồi. API trả 204 khi tiếp nhận, kể cả phát lại một lần thử đã có kết quả cuối. Giao diện đọc tổng hợp sau thao tác, kể cả khi mất phản hồi. Ca FAILED, PENDING và thu muộn được điều khiển trong môi trường thử. |
| GET /bookings (mới) | 200 với danh sách của chính khách, sắp theo giờ giữ giảm dần rồi theo bookingId giảm dần nếu trùng giờ. Mỗi đơn có bookingId, eventName, sessionId, startsAt, seatId, seatNumber, bookedPrice (chuỗi thập phân), currency, expiresAt, status và ticketCount. Suất chưa liên kết có nhãn “Suất cũ”. Đơn chờ tới đúng hạn hiện EXPIRED ngay trong danh sách. Danh sách trống hợp lệ. Mở chi tiết dùng hai API đọc theo bookingId. |

Khi tạo đơn giữ ghế bị mất phản hồi, tra danh sách đơn của khách rồi cho mở lại đơn hiện có trước khi đề nghị giữ lại. Phản hồi tổng hợp là căn cứ hiển thị thành công. Kết quả đến muộn không được ghi đè màn hình sau khi đổi suất, đổi đơn hoặc đổi tài khoản.
