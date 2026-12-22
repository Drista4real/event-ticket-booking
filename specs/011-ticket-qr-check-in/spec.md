# Feature Specification · 011 Vé QR và check-in sự kiện

**Nhánh** `feature/011-ticket-qr-check-in` · **Ngày** 23/12/2026 · **Trạng thái** Đã làm rõ phạm vi

Khách trình từng vé tại cửa. Người soát vé kiểm tra đúng suất và biết ngay vé có thể dùng để vào cửa hay đã sử dụng.

## User Scenarios & Testing

### US1 · Khách xuất trình vé của từng ghế (P1)

Lan mở đơn đã xác nhận trong lịch sử. Mỗi người trong nhóm đến riêng nên Lan cần tìm đúng vé từng ghế. Kiểm tra độc lập với một đơn cũ và một đơn sáu ghế.

- AC01. Mỗi vé đã cấp có tên sự kiện, ngày giờ Việt Nam, ghế, mã QR riêng và mã vào cửa để nhập tay. Có thể mở lại cùng mã sau khi tải lại.
- AC02. Chỉ chủ đơn đọc được mã. Không cấp mã cho đơn chờ hoặc hết hạn. Sau khi vào cửa, mở lại thấy thời điểm đã dùng thay cho mã để quét. Các vé còn lại vẫn dùng được.

### US2 · Chủ sự kiện hoặc quản trị viên đón khách (P1)

Người soát vé chọn đúng sự kiện và suất. Thử độc lập bằng một vé hợp lệ, một điện thoại có camera và một thiết bị từ chối camera.

- AC03. Chủ sự kiện đã xuất bản chọn được suất thuộc sự kiện của mình. Quản trị viên chọn được cả sự kiện mẫu không có chủ. Khách mua vé và nhà tổ chức khác không kiểm được vé đó.
- AC04. Cho vào từ đúng hai giờ trước đến hết mốc hai giờ sau giờ bắt đầu, tính theo giờ máy chủ. Ví dụ suất 19 giờ nhận từ 17 giờ đến 21 giờ. Ngoài khoảng này, báo chưa mở hoặc đã đóng và giữ nguyên vé.
- AC05. Quét QR hoặc nhập mã đều kiểm cùng quy tắc. Lần hợp lệ đầu tiên hiển thị được vào cửa, ghế và thời điểm. Ghi nhận vé, người kiểm và thời điểm. Dừng camera khi nhận mã hoặc rời màn hình. Có thao tác rõ để kiểm vé tiếp theo.
- AC06. Không có camera, bị từ chối quyền hoặc mã không đọc được vẫn có thể nhập tay. Khi mất kết nối, không báo thành công và hướng dẫn kiểm tra lại.

### US3 · Ngăn sử dụng lại và nhầm suất (P1)

Hai cửa cùng kiểm một vé. Kiểm tra độc lập bằng hai lần quét đồng thời và một mã khác suất.

- AC07. Chỉ một lần được chấp nhận. Mọi lần lặp đều báo đã vào, kèm giờ vào đầu tiên. Quét vé khác trong cùng đơn vẫn được chấp nhận.
- AC08. Từ chối mã sai, mã không tồn tại, vé sai sự kiện hoặc sai suất. Không tiết lộ thông tin người mua hay vé ở suất khác. Không thay đổi số ghế đã bán, trạng thái đơn hoặc thanh toán.

### Edge Cases

Hai suất cùng số ghế, giờ qua nửa đêm, ảnh chụp mã cũ, mất phản hồi sau khi soát vé, đổi suất khi camera đang bật và thu hồi quyền giữa hai lần quét đều cần xử lý. Ngừng bán không hủy vé đã cấp.

## Requirements

### Functional Requirements

| Mã | Yêu cầu | Nghiệm thu |
| --- | --- | --- |
| FR01 | Mỗi vé cũ hoặc mới có một mã vào cửa riêng, khó đoán, không chứa thông tin cá nhân, đọc được bằng QR và nhập tay. | AC01 |
| FR02 | Bảo vệ quyền đọc của khách và hiển thị trạng thái từng vé khi mở lại. | AC02 |
| FR03 | Kiểm quyền theo người dùng và sự kiện ở mỗi lượt, buộc chọn đúng suất. | AC03, AC08 |
| FR04 | Áp dụng cửa sổ ±2 giờ đã chốt với người dùng, bao gồm hai mốc. | AC04 |
| FR05 | Hỗ trợ camera, nhập tay, soát liên tiếp, lỗi quyền và mất mạng. | AC05–06 |
| FR06 | Mỗi vé chỉ được ghi nhận một lần, lưu người kiểm và giờ đầu tiên ngay cả khi có tranh chấp. | AC05, AC07 |
| FR07 | Phân biệt vé đã dùng, sai mã hoặc sai suất và kết quả chưa rõ. Bảo toàn đơn, ghế, tiền và các vé khác. | AC06–08 |

### Key Entities

- Vé thuộc một ghế của một suất và một đơn đã xác nhận. Mã vào cửa tách biệt với mã đơn và mã vé hiển thị.
- Lượt vào cửa gắn với một vé, người kiểm và thời điểm được chấp nhận. Quyền kiểm theo sự kiện, không theo người mua.

## Success Criteria

### Measurable Outcomes

- SC01. Đơn sáu ghế có sáu mã khác nhau. Sau khi dùng một vé, năm vé khác vẫn trình được.
- SC02. Trong phép thử hai cửa đồng thời, đúng một cửa nhận kết quả được vào và chỉ có một lượt vào được lưu.
- SC03. Toàn bộ ca sai quyền, sai suất, sai mã và ngoài giờ đều không cấp lượt vào. Hai mốc hợp lệ đều nhận vé.
- SC04. Người soát hoàn tất cả bằng camera và nhập tay ở màn hình điện thoại, không cuộn ngang hay cần tải lại giữa hai lượt.

## Assumptions

Dựa vào [006](../006-organizer-publishing/spec.md), [007](../007-admin-events/spec.md) và [010](../010-multi-seat-booking/spec.md). Cần kết nối mạng khi soát vé. Người cầm bản sao mã có thể trình trước nên khách cần giữ kín mã. Không thêm tài khoản nhân viên, soát ngoại tuyến, tái nhập, thu hồi lượt vào, chuyển vé hoặc đối soát doanh thu.
