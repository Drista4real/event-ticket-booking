# 005 · Đặt vé dễ dùng trên điện thoại

**[Đã nghiệm thu](quickstart.md)** · Đặc tả ngày 09/12/2026 · `feature/005-mobile-booking`

Khách mở trang chủ để xem các sự kiện sắp tới như buổi hòa nhạc, workshop và hội thảo. Khách có thể đăng nhập ngay hoặc xem sự kiện rồi chọn giờ và ghế trước. Hệ thống yêu cầu đăng nhập để giữ ghế. Sau khi đặt, khách biết mình còn bao lâu để thanh toán và có thể tìm lại vé trong **Đơn của tôi**.

Căn cứ nghiệp vụ và hình ảnh để duyệt. [Lộ trình MVP](../../docs/mvp-roadmap.md) · [Giữ ghế 001](../001-session-seat-hold/spec.md) · [Thanh toán 002](../002-booking-payment/spec.md) · [Đặt vé trên web 003](../003-web-booking/spec.md) · [Demo dùng chung 004](../004-shared-demo/spec.md) · [Bản phác thảo mobile](mobile-mockups.md)

## Tình huống người dùng và nghiệm thu

### 1. Chọn đúng sự kiện và giờ tham dự (P1)

Lan mở trang chủ bằng trình duyệt chưa đăng nhập và tìm một workshop. Có thể kiểm riêng với một buổi hòa nhạc, một workshop, một hội thảo có ghế theo số và dữ liệu của hai lượt kiểm thử.

| Ca | Thao tác | Kết quả quan sát được |
|---|---|---|
| AC-01 | Mở trang chủ khi chưa đăng nhập, trên dữ liệu có cả sự kiện công khai và lượt kiểm thử. | Lan thấy danh sách sự kiện sắp tới và nút **Đăng nhập**. Mỗi thẻ hiện tên, ngày và giá nếu đã mở bán có giá. Lan mở được chi tiết sự kiện. Mã lượt, nút ca thử và sự kiện dùng riêng cho nghiệm thu không xuất hiện trong luồng khách. |
| AC-02 | Mở một sự kiện thường, chọn suất 19:00 rồi đổi sang suất 21:00 có cùng số ghế A01. | Tên sự kiện, ngày giờ và danh sách ghế phản ánh suất đang chọn. Mỗi ghế thể hiện số ghế, giá và tình trạng bằng chữ. |
| AC-03 | Mở một sự kiện chưa có suất mở bán, một suất kín chỗ hoặc một danh sách tải lỗi. | Mỗi tình huống có thông báo riêng. Khách có thể đổi sự kiện hoặc suất khi thiếu lựa chọn, và thử lại khi tải lỗi. |
| AC-12 | Lần lượt mở buổi hòa nhạc, workshop và hội thảo. Kiểm cả khi thiếu ảnh và khi ảnh không tải được. | Cả ba dùng chung nhận diện **Đặt vé** và cách chọn giờ tham dự. Tên và ảnh tải được thuộc đúng sự kiện. Khi thiếu ảnh hoặc ảnh tải lỗi, tên và ngày giờ vẫn đủ để khách chọn. |
| AC-13 | Bấm **Đăng nhập** từ trang chủ rồi chọn sự kiện, giờ và A01. | Lan dùng được trang chủ sau khi đăng nhập và có thể gửi yêu cầu giữ ghế mà không bị hỏi lại khi phiên còn hiệu lực. |
| AC-16 | Đăng nhập từ trang chủ rồi thử lại từ nút **Giữ ghế**. Dùng trình quản lý mật khẩu để điền và thử nút **Hiện**. | Hai đường dẫn mở cùng một form có nhãn **Email** và **Mật khẩu**. Mật khẩu được che lúc đầu và có thể hiện hoặc ẩn bằng bàn phím. Trình duyệt có thể điền thông tin đã lưu. Ở bước giữ ghế, Lan thấy tên sự kiện, giờ và ghế đang chọn. |
| AC-17 | Thử sai mật khẩu, thử khi mất kết nối rồi đăng nhập đúng. | Mỗi lỗi có thông báo ngắn ngay trong form. Email đã nhập vẫn hiển thị để khách sửa hoặc thử lại. Khi đang gửi, nút báo **Đang đăng nhập…** và một lần nhấn tiếp không gửi thêm yêu cầu. Đăng nhập đúng đưa khách về trang xuất phát. |

### 2. Biết ghế đã được giữ và còn bao lâu (P1)

Lan muốn biết ghế A01 của suất 19:00 có thực sự được giữ cho mình hay chưa. Có thể kiểm riêng với hai tài khoản đã mở cùng danh sách ghế và một suất còn ít nhất hai ghế trống.

| Ca | Thao tác | Kết quả quan sát được |
|---|---|---|
| AC-04 | Khi đã đăng nhập, chọn A01 rồi bấm **Giữ ghế**. | Trước khi gửi, Lan thấy tên sự kiện, ngày giờ, A01 và giá. Khi gửi, trang báo đang giữ. Sau xác nhận, Lan thấy **Bạn đang giữ ghế A01**, hạn giữ, thời gian còn lại và nút **Thanh toán thử**. |
| AC-05 | Lan và Minh cùng bấm giữ A01 của một suất. | Đúng một người thấy đơn giữ ghế. Người còn lại thấy thông báo ghế vừa được giữ hoặc đã bán, thấy tình trạng mới và có thể chọn ghế khác trong cùng suất. Lượt thua tạo 0 đơn mới. |
| AC-06 | Phản hồi mất sau khi yêu cầu giữ ghế đã gửi. | Trang báo chưa rõ kết quả và cho kiểm tra đơn của mình. Nếu tìm được đơn còn hiệu lực đúng suất và ghế thì mở lại đơn đó. Trong lúc kết quả còn chưa rõ, trang chặn gửi lại yêu cầu cho cùng ghế. |
| AC-07 | Để hết hạn giữ rồi quay lại chọn ghế. | Trang hiển thị **Đơn hết hạn**, dừng đếm ngược và ngừng cho thanh toán đơn đó. Khách có thể quay lại đúng suất để xem danh sách ghế hiện tại. |
| AC-14 | Chưa đăng nhập, chọn A01 và bấm **Giữ ghế**. Thử hủy rồi lặp lại và đăng nhập thành công. | Khi bấm, Lan thấy màn hình đăng nhập. Nếu hủy hoặc đăng nhập lỗi, Lan có 0 đơn mới và A01 vẫn trống nếu chưa ai giữ. Sau đăng nhập thành công, Lan trở lại sự kiện, giờ và ghế đã chọn nếu còn hợp lệ. Lan xác nhận giữ ghế từ đó. Đồng hồ chỉ bắt đầu khi lượt giữ được xác nhận. |
| AC-15 | Trong lúc Lan đăng nhập, Minh giữ A01 hoặc giá ghế thay đổi. Thử gửi yêu cầu giữ khi chưa có phiên hợp lệ. | Khi quay lại, Lan thấy tình trạng hoặc giá hiện tại. Lan chọn ghế khác nếu A01 đã có người giữ, hoặc xác nhận lại nếu giá đổi. Hệ thống từ chối yêu cầu giữ với phiên thiếu hoặc hết hạn và không tạo đơn. |

### 3. Hiểu kết quả thanh toán và tìm lại vé (P1)

Lan cần biết khoản thanh toán và quyền nhận vé của mình. Có thể kiểm riêng bằng các đơn đã chuẩn bị tương ứng với từng tình trạng, sau đó đăng nhập lại bằng Lan và đổi sang Minh.

| Ca | Thao tác | Kết quả quan sát được |
|---|---|---|
| AC-08 | Lan trả đúng hạn, đóng trang rồi đăng nhập lại. | Trang kết quả hiển thị riêng **Đã thanh toán** và **Đã xác nhận · 1 vé**. Lan tìm đúng vé theo tên sự kiện, ngày giờ và số ghế trong **Đơn của tôi**. |
| AC-09 | Hạn giữ kết thúc khi lần thử vẫn chưa có kết quả. | Trang hiển thị **Đơn hết hạn · 0 vé**, **Chưa có kết quả thanh toán** và mã tra cứu của lần thử. Đơn hết hạn không có thao tác thanh toán lại. |
| AC-10 | Thanh toán thất bại trong hạn hoặc khoản thu được xác nhận sau hạn. | Khi thất bại đã được xác minh và lượt giữ còn hạn, Lan thấy **Thử thanh toán lại** với hạn giữ ban đầu. Nếu thu tiền sau hạn, Lan thấy kết quả thu muộn và mã tra cứu, đơn hết hạn và 0 vé. |
| AC-11 | Đổi từ Lan sang Minh và mở đường dẫn đơn của Lan. | Lịch sử và dữ liệu chi tiết chỉ thuộc tài khoản hiện tại. Minh không thấy vé, mã tra cứu hoặc nội dung đơn của Lan. |
| AC-18 | Mở **Đơn của tôi** với một đơn đã xác nhận và một đơn hết hạn. | Mỗi thẻ cho biết tên sự kiện, giờ, số ghế và trạng thái. Lan chọn **Xem vé** ở đơn đã xác nhận hoặc **Xem đơn** để đọc chi tiết đơn hết hạn. |

### Tình huống biên

- Khi đổi suất hoặc tải lại trang, thời gian còn lại và khả năng đặt ghế phản ánh đúng suất và lượt giữ hiện tại.
- Khách chưa đăng nhập có thể đọc lịch và tình trạng ghế công khai. Nội dung đơn, vé, thông tin người giữ ghế và mã tra cứu thuộc về tài khoản tương ứng.
- Lượt thử cũ vẫn tra cứu được theo hướng dẫn nghiệm thu. Trong bản dùng thử, Lan và Minh nhận đường dẫn của ca cần chạy.
- Khi tên sự kiện hoặc mã tra cứu dài, nội dung xuống dòng hoặc nằm trong vùng có thể mở để đọc đủ.
- Khi sự kiện chưa có ảnh hoặc ảnh tải lỗi, thẻ và trang chi tiết vẫn hiển thị đủ tên, ngày giờ và giá đã công bố để khách chọn và đặt vé.

## Yêu cầu

### Yêu cầu chức năng

| Mã | Yêu cầu | Ca kiểm |
|---|---|---|
| FR-01 | Trang chủ mở được trước khi đăng nhập. Thẻ sự kiện công khai có tên, ngày, ảnh nếu có và giá nếu đã công bố. Khách mở được sự kiện, chọn giờ và xem ghế. Điều khiển và dữ liệu dành riêng cho kiểm thử dùng đường dẫn riêng trên bản demo. | AC-01–03, AC-12 |
| FR-02 | Danh sách ghế hiển thị số, giá VND và nhãn trạng thái. Thông tin trước khi giữ và trên đơn đã giữ đều xác định sự kiện, ngày giờ, số ghế và giá tương ứng. | AC-02, AC-04 |
| FR-03 | Giao diện phân biệt **đã chọn**, **đang gửi** và **đã giữ**. Đồng hồ và thao tác thanh toán xuất hiện khi đơn đã được xác nhận giữ thành công và còn hạn. | AC-04, AC-06–07 |
| FR-04 | Khi tranh ghế, khách thấy thông báo và có thể tiếp tục chọn ghế trong suất hiện tại. Khi chưa rõ kết quả giữ, khách có cách kiểm tra đơn và mở lượt giữ đã tìm được. | AC-05–06 |
| FR-05 | Kết quả thanh toán, tình trạng đơn và số vé có nhãn riêng. Trường hợp chưa rõ kết quả hoặc thu muộn có mã tra cứu phù hợp với trạng thái. Quyền thử lại tuân theo hạn giữ ban đầu. | AC-07–10 |
| FR-06 | Chủ đơn tìm lại đơn hoặc vé bằng thông tin sự kiện, suất và ghế sau khi đăng nhập lại. Thao tác trên mỗi thẻ phản ánh tình trạng đơn và quyền xem vé. Khách khác không xem được nội dung đơn qua lịch sử, Back hoặc đường dẫn cũ. | AC-08, AC-11, AC-18 |
| FR-07 | Trang chủ, chi tiết, đăng nhập, giữ ghế, kết quả và lịch sử đơn dùng cùng hệ chữ, màu, nút và cách báo trạng thái. Các thao tác chính có vùng chạm tối thiểu 44 × 44 px trên mobile. Trạng thái có chữ, thao tác được bằng bàn phím và có dấu hiệu focus dễ thấy. | SC-05 |
| FR-08 | Tên, biểu tượng và nhãn điều hướng dùng chung phù hợp với nhiều loại sự kiện. Thẻ dùng ảnh của sự kiện khi có, hoặc bố cục chữ khi chưa có ảnh. Nút gọi đúng thao tác, như **Giữ ghế** hoặc **Xem đơn của tôi**. Khi gặp sự cố, giao diện nêu tình trạng và chỉ cách đi tiếp nếu có. | AC-04–09, AC-12 |
| FR-09 | Khách có thể đăng nhập từ trang chủ. Khi khách chưa đăng nhập bấm **Giữ ghế**, hệ thống yêu cầu đăng nhập trước khi nhận thao tác giữ. Sau đăng nhập, khách trở lại lựa chọn trước đó, với giá và tình trạng mới nhất, rồi xác nhận giữ. Thao tác giữ, thanh toán và truy cập đơn riêng yêu cầu phiên đăng nhập hợp lệ. | AC-04, AC-11, AC-13–15 |
| FR-10 | Form đăng nhập dùng nhãn chữ rõ ràng, cho trình duyệt điền tự động và có nút hiện hoặc ẩn mật khẩu. Form hiển thị lỗi hoặc tiến độ gần nút gửi. Khi mở form từ **Giữ ghế**, khách thấy sự kiện, giờ và ghế đang chọn cùng lối quay về lựa chọn. | AC-13–17, SC-05 |

### Đối tượng nghiệp vụ

- **Sự kiện, suất và ghế** mang tên, ngày giờ, số ghế, giá và tình trạng bán tương ứng. **Lượt nghiệm thu** gom các ca thử và nhận biết được trong hướng dẫn chạy thử.
- **Đơn** gắn với một khách và một ghế của một suất. **Lần thanh toán** có kết quả và mã tra cứu. **Vé** được cấp cho đơn đã xác nhận theo quy tắc 002.

## Tiêu chí thành công

- **SC-01** Hai người lần đầu dùng cùng URL có thể tìm đúng một sự kiện và giờ tham dự từ trang chủ trước khi đăng nhập. Trang chủ có ít nhất ba loại sự kiện để thử, kể cả trường hợp thiếu ảnh.
- **SC-02** Trong ca mua và tra cứu, người mua tự thấy đúng một vé và tìm lại được vé đó sau khi đăng nhập lại. Trong ca tranh ghế, chỉ một người giữ được A01 và người kia biết cách chọn tiếp trong cùng suất.
- **SC-03** Ca hết hạn khi thanh toán còn chờ cho thấy đủ bốn dữ kiện trên màn hình của chủ đơn gồm đơn hết hạn, kết quả chưa rõ, mã lần thử và 0 vé. Sau khi hết hạn, khách khác có thể giữ A01 của đúng suất nếu ghế vẫn trống.
- **SC-04** Các ca thanh toán thất bại trong hạn, thu muộn và đổi tài khoản đều đạt kết quả AC-10–11.
- **SC-05** Ở bề rộng 360 px, khách đọc được thông tin sự kiện, giờ, giá và trạng thái, dùng được form đăng nhập và thấy nút chính mà không cuộn ngang. Trên desktop, dùng bàn phím đi hết luồng đăng nhập, mua và tìm lại vé với focus nhìn thấy được. Các trạng thái ghế vẫn phân biệt được khi bỏ màu.
- **SC-06** Đăng nhập từ trang chủ hoặc lúc bấm **Giữ ghế** đều đi đến cùng một kết quả khi ghế còn trống. Trước khi đăng nhập và xác nhận giữ, có 0 đơn mới cho lựa chọn đó. Trong ca ghế bị người khác giữ khi đang đăng nhập, khách có thể chọn lại ghế còn trống trong đúng suất.

## Giả định và phạm vi

- Khách dùng tài khoản demo đã có khi đăng nhập. Mỗi yêu cầu giữ một ghế theo số của một suất. Ngày giờ hiển thị theo giờ Việt Nam.
- Đợt 005 áp dụng cho các sự kiện có ghế đánh số. Vé tự do chỗ ngồi hoặc vé bán theo số lượng chỗ cần một mô hình tồn vé riêng ở phiên bản sau.
- Bản phác thảo minh họa các sự kiện chưa có ảnh. Ảnh sự kiện sẽ do nhà tổ chức tải lên trong phiên bản quản lý sự kiện. Giá, hạn giữ và vé hiển thị khi triển khai lấy theo đơn thực tế.
- 005 tập trung vào giao diện khách từ trang chủ tới tra cứu vé với cổng mô phỏng. Sơ đồ rạp, thu tiền thật, hoàn tiền, QR soát vé, quản trị nền tảng và công cụ cho nhà tổ chức thuộc các phiên bản sau.
