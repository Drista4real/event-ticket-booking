# 003 · Căn cứ thiết kế

| Vấn đề | Hiện trạng và quyết định đề xuất |
|---|---|
| Tên sự kiện và hai suất | V1 đã có thời điểm, trạng thái bán của suất và tồn từng ghế; chưa có thực thể sự kiện. Bổ sung quan hệ sự kiện–suất ở V4. Duy trì các suất tạo trước V4 và các fixture 001–002. |
| Ghế vừa được người khác giữ | Danh sách ghế là ảnh chụp tại lúc đọc. Kiểm tra giữ ghế cuối cùng thuộc giao dịch 001. Sau xung đột, đọc lại danh sách đúng suất. |
| Hết hạn khi đóng tab | Dùng hạn và mốc thời gian của server để đếm ngược; khi tab mở lại, mạng hồi phục hoặc đồng hồ về 0 thì đọc lại đơn. Chỉ server quyết định trạng thái. |
| Thanh toán từ trình duyệt | Backend 002 có API mở lần thử, đọc tổng hợp và tiếp nhận thông báo có chữ ký. Bổ sung hành động mô phỏng trả tiền cho chủ đơn ở dev/test. Khóa ký và dữ liệu định giá ở phía server. |
| Mất phản hồi | Sau gián đoạn đọc lại tổng hợp trước khi cho phép thao tác. Khi gửi lại lệnh mở đã mất phản hồi, dùng lại khóa của yêu cầu đó. Chỉ tạo khóa mới cho lần thử mới được phép. |
| Tìm lại sau đăng nhập | Tải danh sách theo chủ đơn từ backend. Dữ liệu cá nhân trong bộ nhớ giao diện được xóa khi đăng xuất, đổi danh tính hoặc hết phiên. Kết quả đến muộn từ phiên cũ phải bị bỏ qua. |
