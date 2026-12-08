# 006 · Quyết định thiết kế

| Câu hỏi | Phương án đề xuất và căn cứ |
|---|---|
| Nhận diện Mai và An thế nào? | Dùng bảng danh sách người tổ chức trong schema `booking_app`, tra bằng `sub` đã được Spring xác thực. Cách này phù hợp tài khoản cấp sẵn và có hiệu lực ngay khi thay đổi quyền. `BookingSecurity` hiện tạo principal không có authorities. Email, tên trên form và dữ liệu hồ sơ khách tự sửa đều không quyết định quyền. |
| Khi nào bản nháp trở thành hàng để bán? | Lưu bản soạn riêng đến lúc xuất bản. `CatalogQuery.legacyEvents()` hiện liệt kê cả sự kiện INTERNAL, nên gán INTERNAL cho bản nháp sẽ lộ tên qua luồng cũ. Chỉ lúc xuất bản mới ghi sang các bảng V1/V4/V5 trong một giao dịch và giữ cùng ID để lần bấm lại tìm đúng sự kiện. |
| Tạo ghế A01 cho hai suất ra sao? | Dùng ID sự kiện làm phạm vi `venue_id` cho bộ số ghế tự sinh của sự kiện đó. Mỗi suất tham chiếu đúng số ghế đã khai báo qua `session_seats`. Giữ hợp đồng 005 dùng cặp sessionId và seatId. |
| Lưu ảnh ở đâu? | Đề xuất bảng ảnh riêng trong PostgreSQL Supabase cho bản đầu, nhận JPEG/PNG tối đa 2 MiB mỗi ảnh. Một ảnh nhỏ cho mỗi sự kiện có thể thay cùng giao dịch với thông tin ảnh. Đọc danh sách chỉ lấy URL. Phương án Supabase Storage thích hợp khi cần nhiều ảnh hoặc CDN, nhưng phải quản lý cả vòng đời object và bản ghi sự kiện. Disk Render không phù hợp với ảnh cần tồn tại sau deploy. |
| Dữ liệu nào quyết định số ghế? | Dùng trạng thái ghế, đơn đang sở hữu ghế và cùng một mốc thời gian như danh mục 005. Đếm từ lần thanh toán sẽ đếm thừa khi thử lại hoặc thu muộn. Không chờ tác vụ dọn ghế hết hạn mới cập nhật thống kê. |

Căn cứ trong repo. [CatalogQuery](../../backend/src/main/java/vn/eventbooking/catalog/CatalogQuery.java) · [BookingSecurity](../../backend/src/main/java/vn/eventbooking/booking/api/BookingSecurity.java) · [Tồn ghế V1](../../backend/src/main/resources/db/migration/V1__create_seat_inventory.sql) · [Phạm vi hiển thị V5](../../backend/src/main/resources/db/migration/V5__add_event_visibility.sql)
