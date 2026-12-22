# 010 · Quyết định thiết kế

| Quyết định | Cơ sở | Phương án đã xét |
|---|---|---|
| Một yêu cầu cho cả nhóm, tiếp tục nhận yêu cầu đơn lẻ | Gọi giữ từng ghế có thể tạo nhiều đơn và để sót ghế khi tranh chấp. | Lặp yêu cầu 001 từ trình duyệt. |
| Khóa chia sẻ sự kiện theo 007, khóa suất khi giữ mới, sau đó khóa ghế theo mã tăng dần | Giữ mới cần nhìn thấy tất cả ghế của đơn cũ kể cả khi chỉ lấy lại một ghế. Khóa suất tuần tự hóa lượt giữ cùng suất, vẫn cho phép suất khác tiến hành. Đọc giờ sau khi chờ khóa. | Khóa theo thứ tự khách bấm gây vòng chờ. Chỉ khóa các ghế được yêu cầu có thể bỏ sót ghế cùng đơn hết hạn. |
| Dọn theo mã đơn, kiểm lại chủ sau khóa | Giới hạn cũ theo hàng ghế có thể cắt đôi một đơn. Khóa đồng nhất với thanh toán tránh bán và nhả đồng thời. | Dọn riêng từng ghế. |
| Lưu giá từng ghế, cộng chính xác và nới cột tổng tiền | Sáu mức giá tối đa 17 chữ số có thể cần 18 chữ số nguyên. Giữ chuỗi thập phân và tính bằng số nguyên phần trăm ở web. | Làm tròn theo số thực hoặc giới hạn giá thấp hơn 006. |
| Hộp chọn cho ghế, nút chọn đơn cho giờ | Khách thấy và bỏ chọn từng ghế bằng bàn phím. So khớp cả tập ghế sau mất phản hồi. | So theo ghế đầu có thể mở nhầm đơn. |
