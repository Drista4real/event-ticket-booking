# 006 · Người tổ chức tự xuất bản sự kiện

**[Đã nghiệm thu](quickstart.md)** · Đặc tả ngày 09/12/2026 · `feature/006-organizer-publishing`

Người tổ chức đăng nhập bằng tài khoản được cấp sẵn, vào **Sự kiện của tôi**, chuẩn bị lịch và giá vé rồi tự xuất bản. Khách thấy sự kiện trên trang chủ và đặt ghế qua luồng 005. Người tổ chức theo dõi được từng suất còn bao nhiêu ghế.

## Tình huống người dùng và nghiệm thu

### 1. Chuẩn bị sự kiện riêng của mình (P1)

Mai tổ chức một workshop làm gốm. Mai muốn lưu bản nháp hôm nay rồi bổ sung giờ tổ chức và ảnh bìa sau. Để kiểm riêng, dùng hai tài khoản tổ chức của Mai và An, một tài khoản khách của Lan và một trình duyệt chưa đăng nhập.

| Ca | Thao tác | Kết quả cần thấy |
|---|---|---|
| AC-01 | Mai đăng nhập, vào **Sự kiện của tôi**, tạo “Workshop làm gốm” chỉ với tên rồi mở lại sau khi đăng nhập lại. | Mai thấy một bản nháp đúng tên và có thể sửa tiếp. Danh sách của An không có bản nháp này. |
| AC-02 | Mai thêm mô tả, địa điểm và tải ảnh bìa từ máy. Thử thay ảnh khi việc tải lên bị gián đoạn rồi mở lại bản nháp. | Lần tải thành công cho thấy ảnh của workshop. Lần tải lỗi báo để Mai thử lại, các thông tin đã lưu và ảnh đã lưu trước đó vẫn còn. |
| AC-03 | An mở đường dẫn quản lý của Mai rồi thử xem, sửa ảnh, đổi suất và xuất bản. Lan và người chưa đăng nhập cũng thử mở khu vực quản lý và tạo sự kiện. | Chỉ Mai truy cập và thay đổi được bản nháp của mình. Các lần thử còn lại không tiết lộ nội dung quản lý, không tạo sự kiện và không làm bản nháp đổi trạng thái. |
| AC-04 | Mai tạo hai suất vào một ngày sắp tới, lúc 19:00 có 20 ghế giá 150.000 đ và lúc 21:00 có 10 ghế giá 180.000 đ. Mai đổi suất 21:00 thành 12 ghế rồi thêm và bỏ một suất thử lúc 22:00. | Lần mở lại hiển thị đúng giờ, giá và số ghế đã lưu. Suất 19:00 có đúng 20 số ghế riêng biệt từ A01 đến A20. Suất 21:00 có A01 đến A12, còn suất 22:00 đã được bỏ. |

### 2. Tự mở bán và để khách mua được vé (P1)

Mai muốn chủ động mở bán khi đã chốt lịch. Có thể kiểm riêng bằng một bản nháp đủ thông tin như AC-04, một bản nháp thiếu thông tin và tài khoản khách của Lan.

| Ca | Thao tác | Kết quả cần thấy |
|---|---|---|
| AC-05 | Khi workshop còn là bản nháp, khách tìm trên trang chủ, mở đường dẫn sự kiện hoặc suất, rồi Lan thử giữ A01 bằng đường dẫn đã biết. | Khách không thấy nội dung bản nháp, lịch hay danh sách ghế. Yêu cầu giữ bị từ chối và tạo 0 đơn. |
| AC-06 | Mai bấm **Xuất bản** khi thiếu mô tả hoặc địa điểm, chưa có suất, hoặc một trong hai suất có giờ đã đến, số ghế bằng 0 hay không nguyên, giá bỏ trống, bằng 0 hoặc lẻ đồng. Kiểm riêng từng trường hợp. | Mai biết mục nào cần sửa. Sự kiện vẫn là bản nháp, tất cả các suất vẫn đóng với khách. |
| AC-07 | Mai hoàn tất thông tin, xuất bản rồi bấm lại sau khi mất phản hồi. Một khách chưa đăng nhập mở lại trang chủ. Thử cả sự kiện có ảnh và sự kiện chưa có ảnh. | Mai thấy **Đã xuất bản** ngay khi thành công. Trang chủ có đúng một mục cho sự kiện. Khách mở được mô tả, địa điểm, từng giờ và giá ghế tương ứng. Ảnh bìa đã tải xuất hiện đúng sự kiện. Nếu thiếu ảnh, khách vẫn đọc được nội dung và chọn giờ. Bấm lại không nhân đôi suất hay ghế. |
| AC-08 | Lan chọn A01 lúc 19:00 từ trang công khai, đăng nhập để giữ ghế, rồi trả đủ 150.000 đ qua cổng mô phỏng trong hạn. Mở lại đơn và xem A01 lúc 21:00. | Đơn của Lan được xác nhận với đúng một vé A01 lúc 19:00. A01 lúc 21:00 vẫn trống và có giá 180.000 đ. |
| AC-09 | Ngay sau khi xuất bản, khi chưa có ai giữ ghế, Mai thử đổi tên, địa điểm, lịch, số ghế và giá. Sau khi có vé, Mai cập nhật mô tả và ảnh bìa. | Các thông tin đã chốt bị khóa ngay lần thử đầu. Mô tả và ảnh mới xuất hiện trong chi tiết công khai. Vé đã cấp vẫn thuộc đúng sự kiện, giờ và ghế, đơn vẫn giữ nguyên giá. |
| AC-10 | Sau khi Mai xuất bản workshop, Lan mở lại một vé đã mua từ trước 006. Mai và An vào **Sự kiện của tôi**, còn một khách chưa đăng nhập mở trang chủ. | Lan đọc được vé cũ. Sự kiện cũ không tự được gán cho Mai hay An. Sự kiện nội bộ và các lượt demo vẫn nằm ngoài danh sách công khai. |

### 3. Theo dõi ghế theo từng suất (P2)

Mai cần biết còn bao nhiêu ghế để trả lời người hỏi vé. Có thể kiểm riêng với hai suất đã xuất bản cùng có A01 và hai khách Lan, Minh. Thứ tự ba số bên dưới là **còn trống / đang giữ / đã bán**.

| Ca | Thao tác | Kết quả cần thấy |
|---|---|---|
| AC-11 | Với 20 ghế ban đầu còn trống lúc 19:00, lần lượt xem lại thống kê sau khi Lan giữ A01, khi lượt giữ hết hạn, khi Minh giữ lại rồi trả đủ trong hạn. | Mai lần lượt thấy **19 / 1 / 0**, **20 / 0 / 0**, **19 / 1 / 0**, **19 / 0 / 1**. Suất 21:00 giữ nguyên số ban đầu. Nếu sau đó cổng xác minh khoản thu muộn của Lan, số ghế đã bán vẫn là 1 và vé vẫn thuộc Minh. |
| AC-12 | An mở lại đường dẫn thống kê của Mai sau khi sự kiện đã công khai. Lan mở cùng đường dẫn. Mai mở bảng thống kê của mình. | An và Lan chỉ có quyền xem thông tin dành cho khách của sự kiện này. Mai đọc được số ghế của từng suất. Bảng thống kê không hiển thị danh tính, đơn hay mã vé của khách. |

### Tình huống biên

- Một suất có thể qua giờ bắt đầu trong lúc Mai đang soạn. Điều kiện mở bán được kiểm lại tại thời điểm xuất bản. Mai có thể sửa giờ hoặc bỏ suất đó khỏi bản nháp.
- Nếu trong hai suất có một suất chưa hợp lệ, Mai thấy suất cần sửa. Sự kiện chỉ mở bán sau khi các suất đã khai báo đều hợp lệ.
- Ở đúng hạn giữ, ghế hết hạn được tính vào nhóm còn trống nếu chưa có lượt giữ mới. Một ghế đã bán có đúng một chỗ trong thống kê dù khách có nhiều lần thử thanh toán.

## Yêu cầu

### Yêu cầu chức năng

| Mã | Quy tắc | Ca kiểm |
|---|---|---|
| FR-01 | Khu vực **Sự kiện của tôi** trên cùng website dành cho tài khoản tổ chức được cấp sẵn. Mỗi sự kiện mới có một chủ là người tạo. Quyền liệt kê, xem chi tiết quản lý, sửa, xuất bản và đọc thống kê được kiểm theo người đang đăng nhập cho từng sự kiện, kể cả khi mở thẳng bằng đường dẫn. | AC-01, AC-03, AC-12 |
| FR-02 | Bản nháp lưu được khi đã có tên. Chủ sự kiện có thể sửa tên, mô tả, địa điểm dạng văn bản và tải ảnh bìa tùy chọn. Ảnh do chủ sự kiện cung cấp. | AC-01, AC-02, AC-07 |
| FR-03 | Trong bản nháp, chủ sự kiện thêm, sửa hoặc bỏ suất. Mỗi suất có ngày giờ, số ghế nguyên dương, một giá VND chung cho các ghế và một bộ số ghế được cấp tự động. Cùng số ghế ở hai suất là hai chỗ đặt độc lập. | AC-04, AC-06, AC-08 |
| FR-04 | Bản nháp chỉ dành cho chủ sự kiện. Xuất bản yêu cầu tên, mô tả, địa điểm và ít nhất một suất. Mọi suất phải có giờ bắt đầu trong tương lai, có ghế và có giá hợp lệ. Khi đủ điều kiện, chủ sự kiện tự mở bán toàn bộ sự kiện trong một lần, không có bước chờ duyệt. | AC-03, AC-05–07 |
| FR-05 | Sự kiện đã xuất bản xuất hiện một lần trong danh sách công khai của 005. Khách xem thông tin và chọn suất trước khi đăng nhập. Khi giữ ghế, thanh toán và tra cứu vé, khách dùng cùng quy tắc như các sự kiện công khai hiện có. Đơn và vé cũ vẫn tra cứu được. | AC-07, AC-08, AC-10 |
| FR-06 | Từ khi xuất bản, chủ sự kiện chỉ sửa được mô tả và ảnh bìa. Tên, địa điểm, danh sách suất, ngày giờ, ghế và giá được cố định ngay cả khi chưa bán vé. | AC-09 |
| FR-07 | Chủ sự kiện xem ba số theo từng suất đã xuất bản. **Còn trống** là ghế chưa bán và không thuộc lượt giữ còn hạn, **đang giữ** là ghế thuộc lượt giữ còn hạn, **đã bán** là ghế của đơn đã xác nhận. Khi mở lại thống kê, tổng ba nhóm bằng số ghế của suất. | AC-11, AC-12 |

### Đối tượng nghiệp vụ

- **Người tổ chức** sở hữu các sự kiện mình tạo. **Sự kiện** có hai trạng thái trong khu vực này, **Bản nháp** và **Đã xuất bản**.
- **Suất** xác định thời điểm tham dự, giá và số ghế của một sự kiện. **Ghế theo suất** là đơn vị được giữ, bán và đếm. **Đơn** và **vé** thuộc về khách đã đặt.

## Tiêu chí thành công

- **SC-01** Với hai tài khoản tổ chức, một tài khoản khách và một khách chưa đăng nhập, mọi lần truy cập quản lý trái quyền trong AC-03 và AC-12 đều bị từ chối. Số bản nháp bị lộ và số đơn giữ được từ bản nháp đều bằng 0.
- **SC-02** Một người tổ chức có thể tự đi từ bản nháp tới một sự kiện xuất hiện trên trang chủ mà không cần người thứ hai duyệt. Xuất bản lại cùng sự kiện vẫn cho đúng một sự kiện và đúng số suất, số ghế đã khai báo. Ca thiếu ảnh vẫn mở bán được.
- **SC-03** Khách có thể chọn giờ, giữ ghế, thanh toán và tìm lại vé của sự kiện mới. Ca AC-08 cho đúng một vé của suất 19:00 và 0 thay đổi về giá, tình trạng của ghế A01 suất 21:00.
- **SC-04** Cả bốn lần đọc thống kê trong AC-11 khớp số ghế của từng nhóm, tổng luôn bằng 20. Ca cập nhật nội dung sau xuất bản trong AC-09 giữ nguyên thông tin đặt chỗ của vé đã cấp.

## Giả định và phạm vi

- Tài khoản tổ chức được cấp trước. Mỗi sự kiện có một chủ. Màn hình cấp tài khoản, chuyển chủ, cộng tác nhiều người và giao diện quản trị nền tảng dành cho phiên bản sau.
- Phiên bản này dành cho sự kiện có ghế đánh số như workshop, hội thảo hoặc buổi hòa nhạc. Giả định cho bản đầu là mỗi suất mới có giá vé nguyên dương theo VND. Ngày giờ hiển thị theo giờ Việt Nam như 005. Vé miễn phí, vé đứng, hạng giá, sơ đồ chỗ ngồi và lịch địa điểm dùng chung để sau.
- Luồng quản lý áp dụng cho sự kiện do người tổ chức tạo từ 006. Dữ liệu cũ giữ phạm vi hiển thị hiện có và khách vẫn tìm lại được đơn, vé cũ. Các sự kiện demo hoặc nội bộ không tự xuất hiện trong **Sự kiện của tôi** hay trên trang chủ công khai khi triển khai 006.
- Hoãn hoặc hủy sự kiện đã mở bán, thu tiền thật, hoàn tiền, báo cáo doanh thu và quét vé tại cửa là các phạm vi riêng. Quy tắc giữ ghế, xác nhận đơn và cấp vé tiếp tục theo các đặc tả đã duyệt. [Giữ ghế 001](../001-session-seat-hold/spec.md) · [Thanh toán 002](../002-booking-payment/spec.md) · [Demo 004](../004-shared-demo/spec.md) · [Web khách 005](../005-mobile-booking/spec.md) · [Lộ trình](../../docs/mvp-roadmap.md)
