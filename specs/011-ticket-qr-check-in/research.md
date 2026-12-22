# Quyết định kỹ thuật 011

- Tách mã ngẫu nhiên khỏi ID vé. PostgreSQL cấp UUID riêng cho cả vé cũ và mới, có ràng buộc duy nhất. ID vé đã xuất hiện trên biên nhận. Không lấy ID đó làm bằng chứng vào cửa.
- Đọc mã khi khách yêu cầu qua tài nguyên riêng, kiểm quyền chủ đơn. Giữ truy vấn payment-summary chạy được ở V7 trong AdminSchemaTest. Không ghi mã vào URL, log, kho trình duyệt hay gửi sang dịch vụ QR.
- Dùng qrcode.react cho SVG và tải jsQR khi mở camera. Bộ đọc dùng khung hình từ camera hoặc luồng canvas khi thử tự động. Không phụ thuộc BarcodeDetector. Luôn có nhập tay.
- Tái sử dụng hai nhánh định tuyến quản trị và tổ chức, chung một màn hình kiểm vé. Tra quyền bằng sự kiện PUBLIC và quan hệ chủ sở hữu đã xuất bản hoặc tài khoản quản trị. Không lọc theo tình trạng còn bán vì vé vẫn dùng được sau giờ bắt đầu.
- Chọn INSERT ON CONFLICT với khóa chính là vé. Câu đọc kế tiếp ở READ COMMITTED thấy lần ghi đã hoàn tất khi có hai yêu cầu đồng thời. Kiểm rồi ghi hai bước không có ràng buộc sẽ gây đua.
