# 005 · Đặt vé dễ dùng trên điện thoại

**Chờ duyệt** · 09/12/2026 · `feature/005-mobile-booking`

Khách có thể mua và tìm lại vé cho nhiều loại sự kiện, chẳng hạn buổi hòa nhạc, workshop và hội thảo. Khi đặt vé trên điện thoại, khách biết mình đã chọn giờ nào, có giữ được ghế chưa và vé đã được cấp hay chưa.

Căn cứ nghiệp vụ và hình ảnh để duyệt. [Lộ trình MVP](../../docs/mvp-roadmap.md) · [Giữ ghế 001](../001-session-seat-hold/spec.md) · [Thanh toán 002](../002-booking-payment/spec.md) · [Đặt vé trên web 003](../003-web-booking/spec.md) · [Demo dùng chung 004](../004-shared-demo/spec.md) · [Bản phác thảo mobile](mobile-mockups.md)

## Tình huống người dùng và nghiệm thu

### 1. Chọn đúng sự kiện và giờ tham dự (P1)

Lan thử ca **Mua vé** ở một lượt demo cụ thể. Có thể kiểm riêng với hai lượt demo cùng tên ca, mỗi lượt có một suất 19:00. Dùng thêm một buổi hòa nhạc, một workshop và một hội thảo có ghế theo số để kiểm phần giao diện dùng chung.

| Ca | Thao tác | Kết quả quan sát được |
|---|---|---|
| AC-01 | Mở danh sách có hai lượt demo cùng ba ca **Mua vé**, **Tranh ghế** và **Hết hạn**. | Lan phân biệt hai lượt bằng nhãn ngắn, chọn đúng **Mua vé** của lượt được giao và nhận ra đúng ngày giờ của suất, kể cả khi cả hai lượt đều có suất 19:00. |
| AC-02 | Mở một sự kiện thường, chọn suất 19:00 rồi đổi sang suất 21:00 có cùng số ghế A01. | Tên sự kiện, ngày giờ và danh sách ghế phản ánh suất đang chọn. Mỗi ghế thể hiện số ghế, giá và tình trạng bằng chữ. |
| AC-03 | Mở một sự kiện chưa có suất mở bán, một suất kín chỗ hoặc một danh sách tải lỗi. | Mỗi tình huống có thông báo riêng. Khách có thể đổi sự kiện hoặc suất khi thiếu lựa chọn, và thử lại khi tải lỗi. |
| AC-12 | Lần lượt mở buổi hòa nhạc, workshop và hội thảo. Một sự kiện không có ảnh. | Cả ba dùng chung nhận diện **Đặt vé** và các nhãn **Chọn giờ tham dự**, **Xem ghế**. Tên và ảnh nếu có thuộc đúng sự kiện. Khách chọn được giờ bằng thông tin chữ ở sự kiện không có ảnh. |

### 2. Biết ghế đã được giữ và còn bao lâu (P1)

Lan muốn biết ghế A01 của suất 19:00 có thực sự được giữ cho mình hay chưa. Có thể kiểm riêng với hai tài khoản đã mở cùng danh sách ghế và một suất còn ít nhất hai ghế trống.

| Ca | Thao tác | Kết quả quan sát được |
|---|---|---|
| AC-04 | Chọn A01 rồi bấm **Giữ ghế**. | Trước khi gửi, Lan thấy tên sự kiện, ngày giờ, A01 và giá. Khi gửi, trang báo đang giữ. Sau xác nhận, Lan thấy **Bạn đang giữ ghế A01**, hạn giữ, thời gian còn lại và nút **Thanh toán thử**. |
| AC-05 | Lan và Minh cùng bấm giữ A01 của một suất. | Đúng một người thấy đơn giữ ghế. Người còn lại thấy thông báo ghế vừa được giữ hoặc đã bán, thấy tình trạng mới và có thể chọn ghế khác trong cùng suất. Lượt thua tạo 0 đơn mới. |
| AC-06 | Phản hồi mất sau khi yêu cầu giữ ghế đã gửi. | Trang báo chưa rõ kết quả và cho kiểm tra đơn của mình. Nếu tìm được đơn còn hiệu lực đúng suất và ghế thì mở lại đơn đó. Trong lúc kết quả còn chưa rõ, trang chặn gửi lại yêu cầu cho cùng ghế. |
| AC-07 | Để hết hạn giữ rồi quay lại chọn ghế. | Trang hiển thị **Đơn hết hạn**, dừng đếm ngược và ngừng cho thanh toán đơn đó. Khách có thể quay lại đúng suất để xem danh sách ghế hiện tại. |

### 3. Hiểu kết quả thanh toán và tìm lại vé (P1)

Lan cần biết khoản thanh toán và quyền nhận vé của mình. Có thể kiểm riêng bằng các đơn đã chuẩn bị tương ứng với từng tình trạng, sau đó đăng nhập lại bằng Lan và đổi sang Minh.

| Ca | Thao tác | Kết quả quan sát được |
|---|---|---|
| AC-08 | Lan trả đúng hạn, đóng trang rồi đăng nhập lại. | Trang kết quả hiển thị riêng **Đã thanh toán** và **Đã xác nhận · 1 vé**. Lan tìm đúng vé theo tên sự kiện, ngày giờ và số ghế trong **Đơn của tôi**. |
| AC-09 | Hạn giữ kết thúc khi lần thử vẫn chưa có kết quả. | Trang hiển thị **Đơn hết hạn · 0 vé**, **Chưa có kết quả thanh toán** và mã tra cứu của lần thử. Đơn hết hạn không có thao tác thanh toán lại. |
| AC-10 | Thanh toán thất bại trong hạn hoặc khoản thu được xác nhận sau hạn. | Khi thất bại đã được xác minh và lượt giữ còn hạn, Lan thấy **Thử thanh toán lại** với hạn giữ ban đầu. Nếu thu tiền sau hạn, Lan thấy kết quả thu muộn và mã tra cứu, đơn hết hạn và 0 vé. |
| AC-11 | Đổi từ Lan sang Minh và mở đường dẫn đơn của Lan. | Lịch sử và dữ liệu chi tiết chỉ thuộc tài khoản hiện tại. Minh không thấy vé, mã tra cứu hoặc nội dung đơn của Lan. |

### Tình huống biên

- Khi đổi suất hoặc tải lại trang, thời gian còn lại và khả năng đặt ghế phản ánh đúng suất và lượt giữ hiện tại.
- Khi có dữ liệu cũ thiếu nhãn lượt demo, khách vẫn mở được sự kiện, suất và đơn bằng tên cùng ngày giờ hiện có.
- Khi tên sự kiện hoặc mã tra cứu dài, nội dung xuống dòng hoặc nằm trong vùng có thể mở để đọc đủ.

## Yêu cầu

### Yêu cầu chức năng

| Mã | Yêu cầu | Ca kiểm |
|---|---|---|
| FR-01 | Danh sách thể hiện tên sự kiện và ngày giờ khi chọn suất. Các ca demo thuộc cùng lượt được nhóm dưới một nhãn ngắn phân biệt được với lượt khác trong cùng danh sách. | AC-01–03 |
| FR-02 | Danh sách ghế hiển thị số, giá VND và nhãn trạng thái. Thông tin trước khi giữ và trên đơn đã giữ đều xác định sự kiện, ngày giờ, số ghế và giá tương ứng. | AC-02, AC-04 |
| FR-03 | Giao diện phân biệt **đã chọn**, **đang gửi** và **đã giữ**. Đồng hồ và thao tác thanh toán xuất hiện khi đơn đã được xác nhận giữ thành công và còn hạn. | AC-04, AC-06–07 |
| FR-04 | Khi tranh ghế, khách thấy thông báo và có thể tiếp tục chọn ghế trong suất hiện tại. Khi chưa rõ kết quả giữ, khách có cách kiểm tra đơn và mở lượt giữ đã tìm được. | AC-05–06 |
| FR-05 | Kết quả thanh toán, tình trạng đơn và số vé có nhãn riêng. Trường hợp chưa rõ kết quả hoặc thu muộn có mã tra cứu phù hợp với trạng thái. Quyền thử lại tuân theo hạn giữ ban đầu. | AC-07–10 |
| FR-06 | Chủ đơn tìm lại đơn hoặc vé bằng thông tin sự kiện, suất và ghế sau khi đăng nhập lại. Khách khác không xem được nội dung đơn qua lịch sử, Back hoặc đường dẫn cũ. | AC-08, AC-11 |
| FR-07 | Ba màn hình dùng thứ tự thông tin, nút chính và nhãn điều hướng nhất quán. Các thao tác chính có vùng chạm tối thiểu 44 × 44 px trên mobile. Trạng thái có chữ, thao tác được bằng bàn phím và có dấu hiệu focus dễ thấy. | SC-05 |
| FR-08 | Tên, biểu tượng và nhãn điều hướng dùng chung phù hợp với nhiều loại sự kiện. Ảnh sự kiện là phần minh họa tùy dữ liệu. Nút gọi đúng thao tác, như **Giữ ghế** hoặc **Xem đơn của tôi**. Khi gặp sự cố, giao diện nêu tình trạng và chỉ cách đi tiếp nếu có. | AC-04–09, AC-12 |

### Đối tượng nghiệp vụ

- **Sự kiện, suất và ghế** mang tên, ngày giờ, số ghế, giá và tình trạng bán tương ứng. **Lượt demo** gom ba ca thử dưới một nhãn nhận biết chung.
- **Đơn** gắn với một khách và một ghế của một suất. **Lần thanh toán** có kết quả và mã tra cứu. **Vé** được cấp cho đơn đã xác nhận theo quy tắc 002.

## Tiêu chí thành công

- **SC-01** Hai người lần đầu dùng cùng URL demo nhận tài khoản và tên tình huống. Cả hai tự tìm đúng lượt và suất được giao trong danh sách có ít nhất hai lượt demo, không cần người hướng dẫn chỉ vị trí.
- **SC-02** Trong ca mua và tra cứu, người mua tự thấy đúng một vé và tìm lại được vé đó sau khi đăng nhập lại. Trong ca tranh ghế, chỉ một người giữ được A01 và người kia biết cách chọn tiếp trong cùng suất.
- **SC-03** Ca hết hạn khi thanh toán còn chờ cho thấy đủ bốn dữ kiện trên màn hình của chủ đơn gồm đơn hết hạn, kết quả chưa rõ, mã lần thử và 0 vé. Sau khi hết hạn, khách khác có thể giữ A01 của đúng suất nếu ghế vẫn trống.
- **SC-04** Các ca thanh toán thất bại trong hạn, thu muộn và đổi tài khoản đều đạt kết quả AC-10–11.
- **SC-05** Ở bề rộng 360 px, xem được tên, thời gian, giá, trạng thái và nút chính mà không cuộn ngang. Trên desktop, dùng bàn phím đi hết luồng mua và tìm lại vé với focus nhìn thấy được. Các trạng thái ghế vẫn phân biệt được khi bỏ màu.

## Giả định và phạm vi

- Khách dùng tài khoản demo đã có và bắt đầu từ trang đăng nhập hiện tại. Mỗi yêu cầu giữ một ghế theo số của một suất. Ngày giờ hiển thị theo giờ Việt Nam.
- Đợt 005 áp dụng cho các sự kiện có ghế đánh số. Vé tự do chỗ ngồi hoặc vé bán theo số lượng chỗ cần một mô hình tồn vé riêng ở phiên bản sau.
- Bản phác thảo dùng tên, giá, mã và thời gian còn lại minh họa. Giá, hạn giữ và vé hiển thị khi triển khai lấy theo đơn thực tế.
- 005 tập trung vào luồng khách đặt và tra cứu vé với cổng mô phỏng. Sơ đồ rạp, thu tiền thật, hoàn tiền, QR soát vé và quản trị sự kiện thuộc các phiên bản sau.
