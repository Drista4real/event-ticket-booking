# Hợp đồng API dự kiến cho lượt giữ một ghế

| Yêu cầu | Phản hồi dự kiến |
|---|---|
| `POST /api/v1/sessions/{sessionId}/holds` với nội dung `{"seatId":"<UUID ghế vật lý>"}` và danh tính khách hợp lệ | `201 Created` kèm `bookingId`, `sessionId`, `seatId`, `seatNumber`, `status=PENDING_PAYMENT`, `expiresAt` dạng ISO 8601 có múi giờ. |
| Ghế đã có người giữ, đã bán hoặc suất đã đóng bán | `409 Conflict` với mã lần lượt là `SEAT_HELD`, `SEAT_SOLD`, `SESSION_CLOSED`. Không phát sinh đơn mới từ yêu cầu này. |
| Dữ liệu sai định dạng hoặc gửi danh sách ghế | `400 Bad Request`. |
| Suất không tồn tại hoặc ghế không thuộc suất được chọn | `404 Not Found`. |
| `GET /api/v1/bookings/{bookingId}` của khách sở hữu | `200 OK` kèm mã đơn, suất, ghế, trạng thái có hiệu lực tại thời điểm tra cứu và hạn giữ ban đầu. |

Cả hai API yêu cầu xác thực. Danh tính khách lấy từ principal đã xác minh ở backend. Yêu cầu chưa xác thực trả `401`. Với truy vấn đơn không tồn tại hoặc thuộc khách khác, trả `404`. Phản hồi tranh ghế chỉ mô tả tình trạng ghế. Frontend dựa vào `expiresAt` để hiển thị đồng hồ, backend quyết định hiệu lực thực tế.

Gửi access token của khách trong header `Authorization: Bearer <access_token>`. Gửi JSON với `Content-Type: application/json`. Body giữ ghế chỉ có một trường `seatId`. Backend trả lỗi nghiệp vụ dưới dạng `{"code":"SEAT_HELD"}` khi khách khác đang giữ ghế. Hai trường hợp tra cứu đơn trả `404` đều có body rỗng.
