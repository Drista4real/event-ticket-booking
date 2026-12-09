# 008 · Hợp đồng quản trị và đặt vé

Tiền tố API là `/api/v1`. Phạm vi admin, dữ liệu công khai, dữ liệu thử riêng và dữ liệu của chủ đơn kế thừa 007. Cả đọc và ghi quản trị đều kiểm quyền ở server. Trả 401 nếu thiếu phiên, 403 nếu thiếu quyền, 404 với mã sự kiện ngoài phạm vi. Dữ liệu quản trị dùng `Cache-Control: no-store`.

## Xem trước ở trang chi tiết

`GET /admin/events/{eventId}` bổ sung `revision` (0 nếu chưa có quyết định), `sessions[].eligibleIfReopened` tại `asOf` và `history` theo revision tăng dần. Mỗi phần tử lịch sử có `eventId, revision, kind, adminSubject, decidedAt, reason`. Trường `stop` của 007 trả lần STOP đang hiệu lực theo định dạng cũ hoặc null. `saleStatus` của suất tiếp tục mô tả khả năng bán hiện tại. Dùng cùng một ảnh chụp dữ liệu cho revision, lịch sử, suất và số ghế. Danh sách tìm kiếm chỉ trả tóm tắt.

Web hiện tên, UUID đầy đủ, người tổ chức, giờ từng suất và trạng thái sau khi mở. Khi mọi suất đều không đủ điều kiện, giải thích tại trang chi tiết. Hủy xác nhận trả về chi tiết. Đổi phiên hoặc đổi sự kiện phải bỏ lý do, revision và phản hồi đang chờ của màn hình trước.

## Ghi quyết định

`POST /admin/events/{eventId}/reopen-sales` nhận `reason` và `expectedRevision` của lần STOP đang hiển thị. Chẳng hạn admin đã xem lần dừng 1 và gửi `{"reason":"Địa điểm đã sẵn sàng","expectedRevision":1}`. Thành công trả 201 cùng quyết định REOPEN số 2. Danh tính và giờ được lấy ở server.

| Điều kiện sau khi lấy khóa sự kiện | Phản hồi và cách web xử lý |
|---|---|
| Lý do thiếu, trắng, sai kiểu hoặc revision thiếu/sai định dạng | 400 có tên trường lỗi. Web giữ form để sửa. |
| Revision khớp STOP hiện tại nhưng không còn suất có thể bán | 409 `NO_ELIGIBLE_SESSION`. Thông báo lý do và tải lại chi tiết. |
| Revision đúng lần STOP và còn ít nhất một suất hợp lệ | 201. Web tải lại từ server, hiển thị các suất thực sự nhận khách. |
| Quyết định cuối là REOPEN ngay sau revision được gửi | 200 với chính quyết định đã ghi, kể cả người thứ hai gửi lý do khác. Hiện **Sự kiện đã mở bán**. |
| Revision của chu kỳ khác, kể cả revision 1 khi quyết định cuối là STOP số 3, hoặc sự kiện chưa từng dừng | 409 `SALES_STATE_CHANGED`. Tải lại dữ liệu, yêu cầu admin xem và xác nhận lại. |

Nếu mất phản hồi, đọc lại chi tiết. Chỉ gửi lại với revision gốc khi người dùng thử lại thao tác đó. Form mới sau khi xem trạng thái mới dùng revision mới. Lịch sử và kết quả cuối chỉ hiển thị cho admin.

`POST /admin/events/{eventId}/stop-sales` giữ kết quả 201/200 và trường phản hồi của 007. Web 008 gửi thêm `expectedRevision` khi dừng. Lệnh hợp lệ tạo STOP khi revision khớp trạng thái đang bán. Gửi lại ngay sau lần STOP của revision đó trả 200. Lệnh cũ của web 007 chỉ có `reason` được hiểu là revision 0 để tương thích lần dừng đầu tiên và lần gửi lại ngay sau đó. Khi có chu kỳ mới, thao tác cũ trả 409 yêu cầu đọc lại. Kiểm quyền và dữ liệu nhập trước khi trả quyết định.

## Đường dẫn khách

Sau REOPEN, danh sách, chi tiết, trường `eventSalesStopped` của đơn, ảnh bìa và các đường dẫn cũ đọc quyết định mới nhất. Suất hết giờ hoặc có trạng thái riêng CLOSED vẫn từ chối giữ với `SESSION_CLOSED`. Khi STOP lại, áp dụng 410 ở danh mục và 409 `EVENT_SALES_STOPPED` khi giữ như 007. Dùng phản hồi hiện có cho ghế đang giữ, ghế đã bán, giá thay đổi và đơn của chủ vé. Mỗi lần khách giữ, server xét lại sự kiện, suất và ghế. [Hợp đồng 007](../../007-admin-events/contracts/admin-events.md)
