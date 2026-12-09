# 006 · Hợp đồng web và API

Các đường dẫn dưới đây nối sau `/api/v1`. Nhóm `/organizer` dùng Bearer của tài khoản hiện tại. Backend kiểm quyền tổ chức và phạm vi chủ ở mỗi lần đọc hoặc ghi, kể cả với ID suất hoặc ảnh. Khi chưa đăng nhập trả 401, tài khoản khách vào khu vực quản lý trả 403, tài nguyên ngoài phạm vi chủ và ID lạ cùng trả 404.

| Phương thức và đường dẫn | Dữ liệu và kết quả |
|---|---|
| GET /me/capabilities | Phiên hợp lệ nhận `canOrganize` để hiện lối vào từ trang chủ. |
| GET, POST /organizer/events | GET trả danh sách của chủ phiên với ID, tên và trạng thái. POST nhận tên, trả 201 cùng bản nháp mới. |
| GET, PATCH /organizer/events/{id} | GET trả nội dung, danh sách `slots` và `coverVersion` của ảnh đã lưu. Khi chưa có ảnh, `coverVersion` là null. PATCH nhận và trả thông tin sự kiện gồm name, description, location cùng ID và trạng thái. Sau xuất bản chỉ chấp nhận description. Gói có cả trường bị khóa bị từ chối toàn bộ. |
| POST /organizer/events/{id}/slots | Thêm một suất soạn với startsAt, seatCount, priceVnd. Trả 201 và ID suất. |
| PATCH, DELETE /organizer/events/{id}/slots/{slotId} | Chỉ thao tác trên suất của sự kiện đang soạn. PATCH trả suất đã lưu, DELETE trả 204. |
| PUT, GET /organizer/events/{id}/cover | PUT nhận byte của file ảnh trong body HTTP với Content-Type image/jpeg hoặc image/png. Trả `{version}` sau khi ghi thành công. GET trả byte và Content-Type để chủ xem bằng yêu cầu đã xác thực, với Cache-Control no-store. Trả 413 khi quá lớn, 415 khi sai định dạng. Nếu lỗi truyền hoặc ghi, lần đọc sau trả phiên bản lưu thành công gần nhất. |
| POST /organizer/events/{id}/publish | Yêu cầu chỉ cần ID sự kiện từ đường dẫn. Backend đọc lại dữ liệu đã lưu. Trả 200 với `{id, state: "PUBLISHED"}` mỗi lần xuất bản thành công hay gửi lại. Trả 422 với `{errors: [{field, slotId?, code}]}` khi thiếu hoặc sai dữ liệu. |
| GET /organizer/events/{id}/stats | Chỉ sự kiện đã xuất bản của chính tài khoản tổ chức. Trả `{asOf, sessions}` với thời điểm UTC và danh sách theo giờ bắt đầu. Mỗi suất gồm sessionId, startsAt, available, held, sold. Không có tên khách, mã đơn, mã vé. |
| GET /catalog/events/{id} | Mở rộng phản hồi 005 bằng description, location và giá VND của từng suất 006. Cho phép thiếu các trường mới trên sự kiện cũ. Quy tắc danh sách, chọn ghế, giữ và mua vé theo 005. |
| GET /catalog/events/{id}/cover?v={version} | Đọc công khai phiên bản hiện tại của ảnh bìa sự kiện PUBLIC đã xuất bản. Thiếu ảnh, dùng phiên bản cũ hoặc truy cập nháp trả 404. URL ảnh cũ của V5 vẫn được các thẻ sự kiện sử dụng. |

Một suất soạn có `id`, `startsAt` (ISO 8601 có độ lệch giờ khi gửi, UTC khi đọc), `seatCount` (số nguyên) và `priceVnd` (chuỗi số nguyên). Ba trường soạn có thể nhận null. PATCH giữ các trường bỏ qua. Khi kiểu dữ liệu hoặc giá trị ngoài phạm vi của trường, API trả 400 kèm `field` để giao diện chỉ đúng ô cần sửa.

Vi phạm trạng thái như sửa lịch đã xuất bản hoặc xem thống kê bản nháp trả 409. POST publish thành công không nhân đôi kho ghế dù hai yêu cầu đến đồng thời.

**Màn hình.** Từ trang chủ, Mai đăng nhập rồi vào **Sự kiện của tôi** (`#/organizer/events`). Chọn sự kiện để soạn hoặc xem các trường đã khóa. Sau khi xuất bản có **Xem trang sự kiện** và **Thống kê ghế** (`#/organizer/events/{id}/stats`). Thống kê đọc lại khi mở màn hình hoặc bấm **Làm mới**. Đổi từ Mai sang An, đăng xuất hoặc dùng Back phải bỏ dữ liệu và phản hồi cũ của Mai. Các URL riêng của demo 004 tiếp tục dùng luồng riêng của demo.
