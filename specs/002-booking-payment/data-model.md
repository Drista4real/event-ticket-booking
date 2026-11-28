# 002 · Dữ liệu thanh toán và vé

Đề xuất một migration V2 bổ sung vào schema `booking_app`. Giữ lịch sử V1 và các đơn đã tồn tại. Đơn cũ chưa có dữ liệu thanh toán hiển thị lịch sử rỗng. Việc đọc đơn cũ đã xác nhận không tạo giả giao dịch hay vé hồi tố.

| Trường | Ý nghĩa và ràng buộc cần kiểm chứng |
|---|---|
| `Attempt.id`, `Attempt.booking`, `Attempt.requestKey` | Mã lần thử duy nhất do hệ thống cấp, thuộc một đơn có thật. Khóa gửi lại bắt buộc, duy nhất trong phạm vi đơn. Hai yêu cầu cùng khóa trả cùng lần thử. |
| `Attempt.amount`, `Attempt.currency`, `Attempt.status` | Chụp giá dòng đơn theo V1, dùng số thập phân chính xác và loại tiền VND trong mô phỏng. Trạng thái PENDING, FAILED hoặc SUCCESS. Tối đa một PENDING cho một đơn. Một sự kiện chưa xác minh không đóng lần thử. |
| `Receipt.reference`, `Receipt.attempt`, `Receipt.outcome` | Một kết quả cuối có căn cứ cho mỗi mã giao dịch của cổng mô phỏng. Liên kết lần thử khi khớp được. Lưu nguyên định danh lần thử và đơn mà cổng báo để kiểm tra sai lệch. Kết quả ban đầu được bảo toàn khi thông báo mâu thuẫn. |
| `Receipt.amount`, `Receipt.currency`, `Receipt.appliedBooking` | Lưu số tiền, loại tiền thực tế cổng báo, giờ cổng và giờ hệ thống xét. Chỉ gắn khoản thu đủ điều kiện vào đơn được xác nhận. Mỗi đơn có tối đa một khoản thu được dùng để bán ghế. Một đơn có thể có nhiều khoản thu thực tế. |
| `Ticket.booking`, `Ticket.sessionSeat` | Mỗi vé có mã riêng, tham chiếu đúng cặp đơn và ghế theo dòng đơn V1. Cả đơn và ghế theo suất đều duy nhất trong danh sách vé. Chủ vé lấy từ đơn. |
| `Review.reference`, `Review.reason` | Hồ sơ đối soát dẫn đến chứng từ thu hoặc bằng chứng mâu thuẫn có nguồn đã xác minh. Có thể chưa xác định được đơn. Khử trùng theo mã giao dịch, lý do và nội dung sai lệch chuẩn hóa. Lưu dữ kiện cần so sánh để truy vết. |

## Các chuyển đổi

- Khi mở lần thử, đơn vẫn `PENDING_PAYMENT`, ghế vẫn `HELD`. FAILED cho phép thử mới bằng khóa mới nếu đơn còn quyền giữ. PENDING chặn thử mới. Thành công muộn vẫn có thể kết thúc lần thử bằng SUCCESS.
- Với kết quả đúng và trong hạn, ghi khoản thu được áp dụng, bán ghế, xác nhận đơn và cấp vé trong một lần commit. Với thu muộn, ghi SUCCESS và hồ sơ đối soát. Chỉ giải phóng A01 khi còn do đúng đơn cũ giữ. Callback lặp sau hạn trả kết quả đã ghi.
- Với khoản thu đã xác thực nhưng sai số tiền, loại tiền hay tham chiếu, ghi bằng chứng và đối soát. Chưa đủ căn cứ để đổi lần thử sang SUCCESS hoặc mở lần thử mới. Thông báo chưa xác thực không tạo chứng từ nghiệp vụ.
- Hai mã giao dịch khác nhau cho cùng lần thử vẫn được lưu riêng. Khoản thu thứ hai đi đối soát. Một mã đã ghi mà nội dung thay đổi tạo bằng chứng sai lệch, giữ nguyên kết quả ban đầu.
