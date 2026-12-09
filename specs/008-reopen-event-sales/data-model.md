# 008 · Dữ liệu quyết định bán

## Nhật ký theo sự kiện

Quan hệ dự kiến `booking_app.event_sales_decisions`. Mỗi lần chuyển trạng thái thêm một dòng. Khóa chính ghép mã sự kiện và số thứ tự cũng phục vụ truy vấn lấy quyết định cuối bằng thứ tự giảm dần trên từng sự kiện.

| Trường | Ý nghĩa và ràng buộc |
|---|---|
| `Decision.event_id` | UUID sự kiện đã xuất bản, bắt buộc, tham chiếu sự kiện hiện có. |
| `Decision.revision` | Số nguyên dương, duy nhất trong sự kiện. Bắt đầu từ 1 và tăng 1 trong giao dịch đã khóa sự kiện. |
| `Decision.kind` | STOP hoặc REOPEN. Dòng đầu là STOP, sau đó hai loại xen kẽ. |
| `Decision.admin_subject` | UUID lấy từ danh tính admin đã xác thực. Giữ được lịch sử kể cả khi quyền admin về sau bị thu hồi. |
| `Decision.decided_at` | Thời điểm máy chủ có múi giờ, bắt buộc. Lưu độ chính xác của bản ghi V7. |
| `Decision.reason` | Văn bản bắt buộc có nội dung sau khi bỏ khoảng trắng hai đầu, áp dụng cùng quy tắc Unicode với lệnh dừng 007. |

V8 đổi cấu trúc bảng V7 trong một giao dịch. Mỗi dòng cũ giữ mã, người, lý do, ánh xạ `stopped_at` sang `decided_at`, loại STOP và revision 1. Sự kiện chưa từng dừng có lịch sử rỗng, revision hiện tại quy ước là 0. Kiểm quyền sau khi đổi bảng và khóa chính. Runtime cần đọc và thêm các cột của quyết định, quyền khóa hàng sự kiện theo 007. Role trình duyệt không có quyền đọc hay ghi nhật ký. Tài khoản runtime không được sửa hoặc xóa quyết định.

## Chuyển trạng thái và quyền mua ghế

| Trạng thái và thao tác | Kết quả |
|---|---|
| Chưa từng dừng hoặc quyết định cuối là REOPEN, admin dừng | Thêm STOP ở revision kế. Mọi suất đóng nhận giữ mới. |
| Quyết định cuối là STOP, admin xác nhận đúng lần và còn suất hợp lệ | Thêm REOPEN ở revision kế. Dùng lịch bán riêng của từng suất. |
| Gửi lại thao tác vừa thành công hoặc gửi xác nhận cũ sau một chu kỳ khác | Áp dụng quy tắc phát lại trong [hợp đồng](contracts/event-sales.md). Nhật ký chỉ tăng khi có chuyển trạng thái thực. |

Suất đủ điều kiện khi trạng thái riêng là OPEN và giờ bắt đầu lớn hơn thời điểm xét. Giá, chủ lượt giữ, thời hạn, mã vé và trạng thái ghế thuộc các bảng nghiệp vụ hiện có. Thống kê dùng `SessionSeatCounts` của 006. Có thể mở lại suất đủ điều kiện dù số ghế trống bằng 0. [Quy tắc đã duyệt](spec.md)
