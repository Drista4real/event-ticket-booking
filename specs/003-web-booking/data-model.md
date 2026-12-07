# 003 · Dữ liệu cho hành trình web

| Đối tượng | Dữ liệu và quy tắc |
|---|---|
| Sự kiện (mới) | UUID và tên bắt buộc, tên hiển thị khác rỗng. Một sự kiện có thể có 0 hoặc nhiều suất. |
| Suất (mở rộng) | Thêm khóa ngoại sự kiện vào `event_sessions` bằng migration V4. Cho phép thiếu liên kết đối với suất cũ. Danh mục chỉ liệt kê suất đã gắn sự kiện, mở bán và chưa bắt đầu; chi tiết đơn cũ vẫn hiển thị ngày giờ, số ghế và nhãn “Suất cũ” nếu thiếu tên sự kiện. |
| Ghế theo suất | Đọc `session_seats` cùng số ghế từ `seats`. Cặp suất–ghế là duy nhất. Một ghế HELD đã đến hạn được trình bày là có thể chọn nếu suất đang bán. Giao dịch giữ vẫn xét lại ngay khi ghi. |
| Đơn và vé | Giá chốt lấy từ `booking_items.booked_price`. Dùng trạng thái đơn có hiệu lực tại lúc đọc, xét cả hạn. Lịch sử chỉ gồm đơn của chủ hiện tại, bao gồm chờ, xác nhận và hết hạn. Vé hiện hữu gắn đúng đơn và ghế của suất. |
| Thanh toán | Tái dùng lần thử, chứng từ, vé và đối soát của 002. Mã lần thử dùng để tra cứu ngay cả khi kết quả còn chờ. Cho khách xem thông tin đối soát được phép qua tổng hợp 002. |

Tách dữ liệu mẫu khỏi migration cấu trúc: tạo sự kiện thử có hai suất 19:00/21:00 với A01 riêng theo suất, thêm A02 để thử chọn lại, một suất kín và một sự kiện chưa có suất. Mỗi lần nghiệm thu dùng ID riêng và chỉ dọn dữ liệu liên quan sau khi đối chiếu.
