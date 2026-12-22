# 010 · Hợp đồng đặt ghế

Khách đã đăng nhập gửi `POST /api/v1/sessions/{sessionId}/holds` với một trong hai dạng. Một ghế vẫn nhận `seatId` và `expectedPrice` tùy chọn như trước. Dạng nhóm dùng

```json
{"seats":[{"seatId":"00000000-0000-0000-0000-0000000000a1","expectedPrice":"150000.00"},{"seatId":"00000000-0000-0000-0000-0000000000a2","expectedPrice":"180000.00"}]}
```

- 201 trả một bookingId, sessionId, status, expiresAt và items chứa seatId, seatNumber, bookedPrice từng ghế. Giữ seatId và seatNumber của ghế đầu cho tương thích. Với nhóm, dùng items để hiển thị và so khớp.
- 400 khi cùng lúc dùng hai dạng, rỗng, trên 6, lặp mã, thiếu mã hoặc sai giá dự kiến. 404 khi không tìm thấy suất hoặc ghế trong suất. 409 khi dừng, đóng, đổi giá, đang giữ hoặc đã bán. Giữ mã lỗi cũ. Không có đơn tạo một phần.
- GET `/api/v1/bookings` và `/api/v1/bookings/{bookingId}` trả items và bookedPrice tổng dưới dạng chuỗi thập phân. Danh sách có một dòng mỗi đơn và ticketCount thực. Tài khoản khác nhận 404 khi mở trực tiếp.
- POST payments dùng khóa chống lặp cũ và tổng giá chốt từ máy chủ. GET payment-summary trả từng ticketId với đúng sessionId, seatId và seatNumber. Không suy ra vé từ ghế đầu. Không thay đổi hợp đồng cổng mô phỏng.
