# 006 · Dữ liệu soạn và mở bán

Flyway V6 bổ sung bảng trong `booking_app`. Bản ghi từ V1–V5 tiếp tục dùng các khóa hiện có. Không suy ra chủ sở hữu từ người mua, tên sự kiện hay nhóm demo.

| Trường nghiệp vụ | Quy tắc |
|---|---|
| `Organizer.subject` | UUID của tài khoản Supabase được cấp quyền, duy nhất. Phần vận hành thêm Mai và An trong đúng môi trường. |
| `Event.id` | UUID ổn định từ lúc tạo, là khóa của bản soạn và của sự kiện công khai sau khi xuất bản. |
| `Event.owner` | Một chủ, tham chiếu Organizer, lấy từ phiên lúc tạo. Sau đó chỉ đọc. |
| `Event.state` | DRAFT → PUBLISHED đúng một lần. Mọi thay đổi sự kiện, suất, ảnh và thao tác xuất bản đều khóa cùng bản ghi sự kiện trước khi kiểm trạng thái. |
| `Event.name` | Phải có chữ sau khi bỏ khoảng trắng ở hai đầu, kể cả khi tạo nháp. Khóa sau xuất bản. |
| `Event.description`, `Event.location` | Văn bản có thể trống trong nháp. Phải có nội dung khi mở bán. Sau đó chỉ mô tả còn sửa được, vẫn phải có nội dung. Địa điểm là chữ do người tổ chức nhập. |
| `Cover.content` | Tối đa một ảnh hiện hành cho một sự kiện, có thể thiếu. Đề xuất JPEG/PNG tối đa 2 MiB, xác thực nội dung và giới hạn byte trước khi lưu. Mỗi lần thay thành công có phiên bản mới để trình duyệt tải đúng ảnh. |
| `Slot.id` | UUID ổn định thuộc một sự kiện. Khi xuất bản dùng chính ID này cho suất bán. |
| `Slot.startsAt` | Có thể bỏ trống trong nháp. Khi xuất bản phải muộn hơn giờ máy chủ lúc kiểm lại dưới khóa. Lưu thời điểm tuyệt đối, nhập và hiển thị theo giờ Việt Nam. |
| `Slot.seatCount` | Số lượng có thể thiếu khi soạn. Điều kiện mở bán là số nguyên lớn hơn 0. Sinh nhãn A01, A02, …, A99, A100 theo thứ tự số. |
| `Slot.priceVnd` | Có thể thiếu khi soạn. Khi mở bán phải là số nguyên dương biểu diễn được trong phần nguyên 17 chữ số của giá V1. Truyền chuỗi thập phân để giữ độ chính xác, từ chối giá lẻ trước mọi phép ép kiểu có thể làm tròn. |

**Ghi nháp.** Quan hệ một chủ có nhiều sự kiện, mỗi sự kiện có nhiều suất soạn. API nhận giá và số lượng thiếu dưới dạng null. Giá trị sai kiểu, lẻ hoặc ngoài miền biểu diễn trả lỗi tại ô nhập. Nếu form còn lỗi chưa lưu, nút xuất bản không được dùng cấu hình cũ để mở bán. Xem trước số ghế từ số lượng hợp lệ của từng suất.

**Xuất bản.** Khóa sự kiện theo chủ, đọc lại toàn bộ suất và đồng hồ. Nếu đã PUBLISHED, trả sự kiện hiện tại. Nếu hợp lệ, tạo một dòng PUBLIC trong `events`, các dòng OPEN trong `event_sessions`, bộ số ghế riêng của sự kiện và tồn AVAILABLE cho từng suất với giá đã chốt. Đánh dấu PUBLISHED trong cùng giao dịch. Lỗi ở bất kỳ suất nào phải rollback toàn bộ. Dùng khóa duy nhất sẵn có của V1 cho ghế và tồn theo suất. Mọi yêu cầu sửa đang chờ khóa kiểm lại trạng thái mới.

**Đọc sau xuất bản.** Danh mục đọc tên, giá và giờ từ các bảng bán vé, lấy thêm mô tả và địa điểm theo ID qua liên kết tùy chọn. Khi chủ thay ảnh, cập nhật URL phiên bản trên sự kiện công khai trong cùng giao dịch. Dữ liệu cũ có thể thiếu liên kết tới bản soạn. Thống kê là phép đọc theo suất, nhóm trên từng dòng tồn ghế với đơn hiện tại, dùng một thời điểm cho toàn bộ kết quả.
