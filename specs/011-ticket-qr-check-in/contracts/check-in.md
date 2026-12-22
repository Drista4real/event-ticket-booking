# Hợp đồng 011

Dưới `/api/v1`, dùng Bearer hiện có. Không trả dữ liệu khách mua cho người soát. Không lưu đệm. Thiếu đăng nhập trả 401.

- GET `/tickets/{ticketId}/entry` chỉ cho chủ đơn. 200 trả `{code, checkedInAt}`, có đúng một giá trị khác null. Mã là UUID riêng. Vé không thuộc người gọi hoặc chưa hợp lệ trả 404.
- GET `/check-in/events/{eventId}` trả `{name, sessions:[{sessionId, startsAt}]}` gồm cả suất đã bắt đầu. Hai thao tác soát chỉ dành cho quản trị viên với sự kiện PUBLIC hoặc chủ sự kiện đã xuất bản. Sai quyền hoặc không tìm thấy trả 404.
- POST `/check-in/events/{eventId}/sessions/{sessionId}` nhận `{"code":"UUID"}`. QR chứa cùng mã. 200 trả `{status, seatNumber, checkedInAt}`. Chỉ CHECKED_IN được vào. ALREADY_USED kèm giờ gốc. 409 trả `{code}` với TOO_EARLY, TOO_LATE hoặc INVALID_TICKET (gồm sai suất). Sai định dạng trả 400. Lỗi mạng không suy ra kết quả.
- Mở từ `#/organizer/events/{id}/check-in` hoặc `#/admin/events/{id}/check-in`. Chỉ bắt đầu quét sau thao tác của người dùng. Khóa gửi khi đang chờ và dừng camera khi có kết quả hay rời màn hình.
