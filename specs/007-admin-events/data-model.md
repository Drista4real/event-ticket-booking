# 007 · Dữ liệu quản trị sự kiện

## Thay đổi dự kiến trong Flyway V7

Các bảng thuộc schema `booking_app`. V7 bổ sung hai bảng và một cột tùy chọn. Một lần ngừng bán thành công tương ứng với một bản ghi lịch sử.

| Thuộc tính nghiệp vụ | Cột | Ràng buộc và nguồn dữ liệu |
|---|---|---|
| `AdminAccount.subject` | `admin_accounts.subject` | UUID, khóa chính. Người vận hành thêm tài khoản Supabase Auth đã cấp bằng đúng User UID. Chỉ sự hiện diện trong bảng này cấp quyền admin. |
| `OrganizerAccount.displayName` | `organizer_accounts.display_name` | Văn bản tùy chọn. Nếu nhập phải có ký tự ngoài khoảng trắng. Bản ghi V6 có thể để trống giá trị bằng NULL. |
| `EventSalesStop.eventId` | `event_sales_stops.event_id` | UUID, khóa chính đồng thời tham chiếu `events.id`. Chỉ nhận sự kiện thuộc phạm vi công khai. Một sự kiện có tối đa một quyết định. |
| `EventSalesStop.adminSubject` | `event_sales_stops.admin_subject` | UUID bắt buộc, lấy từ phiên admin đã được kiểm quyền. Lịch sử lưu danh tính tại lúc thực hiện kể cả sau khi tài khoản bị rút quyền. |
| `EventSalesStop.stoppedAt` | `event_sales_stops.stopped_at` | Thời điểm có múi giờ, bắt buộc, lấy từ đồng hồ backend sau khi giành được khóa. Quyết định có hiệu lực khi giao dịch commit. |
| `EventSalesStop.reason` | `event_sales_stops.reason` | Văn bản bắt buộc. Bỏ khoảng trắng ở hai đầu, từ chối chuỗi rỗng hoặc chỉ có khoảng trắng cả ở tầng nghiệp vụ và ràng buộc lưu trữ. Chỉ admin được đọc. |

V7 bắt đầu với danh sách admin và lịch sử rỗng. Suất cũ có `event_id` bằng NULL vẫn theo quy tắc giữ ghế của 001. Đơn, vé, giá và phạm vi hiển thị sẵn có phục vụ bài kiểm nâng cấp từ V6.

## Trạng thái và số liệu dẫn xuất

| Nơi đọc | Quy tắc |
|---|---|
| Danh sách admin | Bắt đầu từ sự kiện `PUBLIC`, kể cả sự kiện cũ thiếu chủ hoặc đã hết suất tương lai. Nối tùy chọn sang bản tổ chức đã xuất bản và người tổ chức. Nếu có mã chủ, hiển thị tên đã cấp hoặc mã chủ đầy đủ. Nếu thiếu cả chủ, hiển thị **Chưa có thông tin người tổ chức**. |
| Tình trạng sự kiện | Có quyết định ngừng bán → `STOPPED`. Còn ít nhất một suất `OPEN` chưa bắt đầu → `OPEN`. Các trường hợp khác → `CLOSED`. `CLOSED` tự nó không phát sinh lịch sử ngừng bán. |
| Tình trạng suất | Suất của sự kiện đã ngừng bán, suất đã đóng hoặc đã đến giờ bắt đầu đều hiển thị `CLOSED`. Với suất còn lại dùng `OPEN`. Dùng cùng mốc giờ khi đọc danh sách suất và tính thống kê chi tiết. |
| Ghế theo suất | Đang giữ khi ghế là `HELD`, đơn hiện tại là `PENDING_PAYMENT` và hạn lớn hơn `asOf`. Đã bán khi ghế là `SOLD` và đơn hiện tại là `CONFIRMED`. Trống bằng sức chứa trừ hai nhóm trên. Một ghế trống của suất đã đóng vẫn được tính trong thống kê. |

## Thứ tự giao dịch

1. **Ngừng bán.** Kiểm quyền admin và lý do, tìm đúng sự kiện công khai bằng UUID, khóa hàng sự kiện để ghi. Đọc lại lịch sử trong câu SQL kế tiếp. Nếu đã dừng, trả bản ghi đầu tiên. Nếu chưa, thêm quyết định với người thực hiện, lý do và giờ máy chủ, rồi commit. Lỗi trước commit phải trả toàn bộ giao dịch về trạng thái ban đầu.
2. **Giữ mới.** Tra sự kiện của suất. Nếu có sự kiện, lấy khóa chia sẻ trên hàng đó rồi đọc lại quyết định đã commit bằng câu SQL riêng. Nếu đã dừng, kết thúc trước bước tạo đơn. Nếu được giữ, tiếp tục theo thứ tự khóa suất rồi ghế và giữ các khóa tới cuối giao dịch. Với suất cũ thiếu sự kiện, đi thẳng tới bước khóa suất.
3. **Trả tiền hoặc mở vé.** Dùng mã đơn để tìm ghế của chủ đơn. Khoản thu đủ được xác minh trước hạn có thể xác nhận đơn còn giữ đúng ghế và cấp một vé. Từ đúng hạn, khoản thu thành công đến muộn đưa vào đối soát. Các thao tác đọc đơn, trả tiền và hết hạn không cần khóa hàng sự kiện.

Quyền của role JDBC cho hai bảng mới gồm đọc danh sách admin, đọc và thêm quyết định ngừng bán. Bảng quyền chỉ được ghi khi vận hành cấp tài khoản. Trình duyệt gọi API ứng dụng. Khi kiểm V7, đối chiếu quyền của `PUBLIC`, `anon`, `authenticated` và role JDBC với các bảng mới, kể cả default grants của Supabase. [Hướng dẫn nghiệm thu](quickstart.md)
