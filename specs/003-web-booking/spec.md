# 003 · Đặt vé trên web

**Bản nháp chờ duyệt · 07/12/2026**
**Mục tiêu:** Lan có thể tự mua một ghế từ trang đầu và tìm lại vé sau khi đóng trình duyệt. Đây là chặng 3 của [lộ trình MVP](../../docs/mvp-roadmap.md). Quyền giữ ghế và kết quả thanh toán tuân theo [001](../001-session-seat-hold/spec.md) và [002](../002-booking-payment/spec.md).

## Tình huống người dùng và nghiệm thu

### 1. Chọn đúng sự kiện, suất và ghế (P1)

Lan đăng nhập bằng tài khoản khách, chọn một sự kiện đã lên lịch rồi mở các suất 19:00 và 21:00. Mỗi suất có một ghế mang số A01.

| Mã | Thao tác | Kết quả quan sát được |
|---|---|---|
| AC-01 | Mở sự kiện và chọn suất 19:00. | Lan thấy tên sự kiện, ngày, giờ, các số ghế, giá VND và ghế nào còn có thể chọn. Khi đổi suất, danh sách ghế phản ánh suất mới. |
| AC-02 | Giữ A01 còn trống ở suất 19:00. | Lan thấy một đơn chờ thanh toán với đúng sự kiện, suất, ghế, giá đã chốt và thời gian giữ còn lại. A01 của suất 21:00 vẫn có thể đặt nếu đang trống. |
| AC-03 | Minh đã mở sơ đồ 19:00 trước khi Lan giữ A01, sau đó bấm giữ ghế này. | Minh thấy A01 vừa hết chỗ, thấy tình trạng ghế cập nhật và có thể chọn ghế khác. Minh có 0 đơn mới từ yêu cầu này. |
| AC-04 | Mở sự kiện chưa có suất mở bán hoặc suất đã kín chỗ. | Trang cho biết tình trạng tương ứng và cho phép quay lại chọn sự kiện hoặc suất khác. |

### 2. Trả tiền và hiểu kết quả ngay trên web (P1)

Mỗi ca bắt đầu từ một đơn giữ ghế độc lập. Đồng hồ đếm ngược giúp khách biết còn bao lâu để trả tiền. Thời điểm xét quyền mua tuân theo hạn của đơn.

| Mã | Thao tác | Kết quả quan sát được |
|---|---|---|
| AC-05 | Lan trả đủ qua cổng mô phỏng trong hạn, rồi tải lại trang kết quả. | Trang hiển thị đã thu tiền, đơn đã xác nhận và đúng 1 vé A01 suất 19:00. Tải lại vẫn mở được cùng vé. |
| AC-06 | Cổng báo thất bại khi còn hạn giữ. Lan thử lại. | Lan thấy lần đầu thất bại và được mở lần mới trong hạn gốc. Khi một lần còn chờ kết quả, bấm lại hoặc tải lại vẫn cho xem lần đang chờ. |
| AC-07 | Hạn giữ kết thúc trong lúc cổng chưa trả kết quả. Minh giữ lại A01. Sau đó cổng báo đã thu tiền của Lan. | Trước thông báo, Lan thấy đơn hết hạn, kết quả thanh toán chưa rõ, mã lần thử và 0 vé. Sau thông báo, trang thể hiện đã thu tiền, đang đối soát, đơn hết hạn và 0 vé. Minh vẫn giữ A01. |
| AC-08 | Lan đóng trang khi đang giữ ghế rồi trở lại, trước hoặc từ đúng hạn giữ. | Trước hạn, Lan tiếp tục đơn với thời gian thực còn lại. Từ đúng hạn, đơn còn chờ chuyển sang hết hạn, dừng nhận thanh toán mới. |

### 3. Tìm lại vé và đơn của mình (P1)

| Mã | Thao tác | Kết quả quan sát được |
|---|---|---|
| AC-09 | Sau khi mua thành công, Lan đóng trình duyệt, đăng nhập lại và vào mục đơn/vé của mình từ trang đầu. | Lan tìm được vé theo sự kiện, ngày giờ suất và số ghế mà không cần lưu đường dẫn hoặc nhớ mã đơn. Đơn hết hạn cũng tra lại được để xem kết quả tiền. |
| AC-10 | Minh đăng nhập trên cùng trình duyệt sau khi Lan đăng xuất, kể cả khi mở đường dẫn cũ của Lan. | Minh chỉ thấy đơn/vé của Minh. Đường dẫn cũ không tiết lộ thông tin đơn, vé hoặc khoản thanh toán của Lan. |

### Trường hợp biên

Nếu mất kết nối sau khi bấm trả tiền, khi kết nối lại khách tra được trạng thái đã ghi của đơn. Khi kết quả còn chưa rõ, trang cho phép kiểm tra lại và tránh mở thêm lần thanh toán. Nếu phiên đăng nhập hết hạn, khách đăng nhập lại và có thể tìm đơn từ mục đơn/vé của mình. Khi một khách chưa có đơn, mục này hiển thị trạng thái trống và đường quay lại chọn suất.

## Yêu cầu

| Mã | Quy tắc chức năng | Nghiệm thu |
|---|---|---|
| FR-01 | Khách chọn sự kiện, suất và một ghế có số; trạng thái và giá ghế gắn với đúng suất. | AC-01, AC-02, AC-04 |
| FR-02 | Chỉ thông báo giữ thành công sau khi hệ thống xác nhận quyền giữ. Nếu ghế vừa đổi chủ, khách được chọn lại. | AC-02, AC-03 |
| FR-03 | Đơn thể hiện giá đã chốt và hạn giữ gốc. Mở lại trang hoặc thử trả lần nữa giữ nguyên hạn. | AC-02, AC-06, AC-08 |
| FR-04 | Khách thấy riêng kết quả thu tiền, tình trạng đơn và vé. Chỉ đơn đã xác nhận mới có vé. Khoản cần đối soát hiển thị theo kết quả của 002. | AC-05–AC-07 |
| FR-05 | Khách tìm lại được các đơn, lần thanh toán và vé của mình sau khi đăng nhập lại. Các lần mở lại cùng đơn cho cùng kết quả đã ghi. | AC-05–AC-10 |
| FR-06 | Chức năng giữ, trả tiền và tra đơn/vé cá nhân yêu cầu danh tính khách. Việc đổi tài khoản bảo toàn quyền riêng tư của chủ đơn. | AC-03, AC-09, AC-10 |

**Đối tượng nghiệp vụ.** Sự kiện có các suất theo ngày giờ. Ghế theo suất có số, giá và tình trạng riêng. Mỗi đơn gắn một khách với một ghế của một suất. Các lần thanh toán và vé liên kết với đơn theo quy tắc 002.

## Tiêu chí thành công

- **SC-01** · Từ trang đầu, một khách dùng trình duyệt hoàn thành AC-01, AC-02, AC-05 và AC-09, tìm lại đúng 1 vé mà không cần thao tác quản trị.
- **SC-02** · Hai khách cùng chọn A01 suất 19:00 theo AC-03 cho đúng 1 chủ ghế; trạng thái A01 ở suất 21:00 độc lập.
- **SC-03** · AC-06–AC-08 thể hiện đúng quyền thử lại, hạn gốc, mã tra cứu và số vé ở từng thời điểm, kể cả sau khi đóng trang.
- **SC-04** · Trong AC-10, Minh xem được 0 đơn và 0 vé của Lan, kể cả khi biết đường dẫn.

## Giả định để duyệt và phạm vi

Đề xuất dùng tài khoản khách thử có sẵn và yêu cầu đăng nhập từ trang đầu. Dữ liệu sự kiện, suất và ghế được chuẩn bị sẵn. Chỉ cần chọn ghế theo số và tình trạng; bố cục rạp theo tọa độ chưa cần cho bản đầu. Mỗi yêu cầu giữ một ghế; thanh toán dùng cổng mô phỏng VND.

Chặng 4 phụ trách đưa bản demo lên đường dẫn chia sẻ. Đăng ký tài khoản mới, quản trị sự kiện, cổng thanh toán thật, hoàn tiền và QR soát vé nằm ngoài phạm vi đặc tả này.
