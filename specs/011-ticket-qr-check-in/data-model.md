# Mô hình dữ liệu 011

- Ticket.entryCode là UUID ngẫu nhiên bắt buộc và duy nhất của từng hàng tickets, sinh khi nâng cấp hoặc cấp vé. Chỉ trả chủ đơn CONFIRMED khi ghế SOLD vẫn thuộc đơn và vé chưa dùng.
- CheckIn.ticketId là khóa chính đồng thời tham chiếu vé, dọn theo vé khi xóa dữ liệu thử. CheckIn.checkedBy là UUID chủ sự kiện PUBLISHED còn quyền tổ chức hoặc quản trị viên tại lúc kiểm. Lưu giá trị lịch sử khi thay đổi quyền. CheckIn.checkedAt là thời điểm máy chủ có múi giờ trong đoạn đóng [startsAt − 2 giờ, startsAt + 2 giờ].
- Vé chưa sử dụng chuyển sang đã sử dụng bằng cách tạo một bản ghi. Không sửa đơn, vé, ghế hay tiền. Phát lại trong giờ trả giờ và ghế lần đầu. Lượt ngoài giờ luôn bị từ chối.
