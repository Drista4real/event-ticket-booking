# 007 · Quản trị sự kiện đã xuất bản

**Đã duyệt đặc tả** · 09/12/2026 · [PR #50](https://github.com/Drista4real/event-ticket-booking/pull/50)

Admin cần dừng bán một workshop trong khi một workshop khác trùng tên vẫn nhận khách. Trên cùng website đặt vé, admin vào `/admin`, đối chiếu mã sự kiện, người tổ chức và lịch, rồi quyết định có ngừng bán hay không. Khách đã giữ ghế có thể trả tiền trong hạn ghi trên đơn. Khách đã mua vé vẫn tìm được vé trong **Đơn của tôi**.

## Tình huống người dùng và nghiệm thu

### 1. Tìm đúng sự kiện và xem số ghế từng suất (P1)

Dùng hai sự kiện đã xuất bản cùng tên **Workshop in tranh nổi**. Mai tổ chức sự kiện thứ nhất, An tổ chức sự kiện thứ hai. Cả hai có suất 19:00. Mai còn có một suất 21:00. Mã sự kiện trong các ca dưới đây là mã mà người dùng có thể đọc và đối chiếu.

| Ca | Thao tác | Kết quả cần thấy |
|---|---|---|
| AC-01 | Admin đăng nhập, tìm theo tên chung rồi tìm lại bằng mã đầy đủ của workshop Mai. | Lần đầu thấy cả hai sự kiện với mã, tên và người tổ chức riêng. Lần sau chỉ thấy workshop Mai. Mở chi tiết thấy đúng mã, người tổ chức, ngày giờ từng suất và tình trạng mở bán. Tìm một mã chưa tồn tại cho danh sách rỗng. Kiểm thêm với sự kiện công khai cũ chưa có chủ thì admin vẫn tìm được theo mã. Bản nháp của Mai và lượt demo riêng không xuất hiện. |
| AC-02 | Suất 19:00 của Mai có 20 ghế, trong đó A01 đang được giữ và A02 đã bán. Suất 21:00 có 12 ghế trống. Admin xem thống kê, rồi mở lại khi lượt giữ A01 hết hạn. | Theo thứ tự **trống / đang giữ / đã bán**, suất 19:00 chuyển từ **18 / 1 / 1** sang **19 / 0 / 1**. Suất 21:00 vẫn là **12 / 0 / 0**. |
| AC-03 | Khách chưa đăng nhập mở đường dẫn quản trị. Lan dùng tài khoản khách, Mai dùng tài khoản tổ chức để thử mở danh sách, đọc chi tiết, lịch sử ngừng bán và gửi yêu cầu ngừng bán trực tiếp. | Khách chưa đăng nhập được yêu cầu đăng nhập. Lan và Mai đều bị từ chối dù Mai là chủ sự kiện. Sau mọi lần thử, các tài khoản này đều không đọc được bản ghi quản trị hay thay đổi trạng thái sự kiện. |

### 2. Ngừng bán một sự kiện trên tất cả các suất (P1)

Admin cần thấy rõ mình sắp tác động đến workshop nào và còn bao nhiêu suất. Có thể kiểm riêng với hai workshop đang mở bán ở ca AC-01 và một đường dẫn đến ghế đã mở sẵn từ phía khách.

| Ca | Thao tác | Kết quả cần thấy |
|---|---|---|
| AC-04 | Admin chọn **Ngừng bán** ở workshop Mai, xem tên và mã sự kiện, rồi lần lượt thử bỏ trống lý do, chỉ nhập khoảng trắng và hủy thao tác. | Muốn xác nhận, admin phải nhập lý do có nội dung. Sau từng lần thử, workshop vẫn xuất hiện trên trang chủ, cả hai suất vẫn mở bán và lịch sử có 0 lần ngừng bán. |
| AC-05 | Admin nhập lý do và xác nhận cho đúng mã của workshop Mai. Mai mở lại sự kiện, sửa mô tả rồi thử xuất bản lại. Khách làm mới trang chủ. Minh thử giữ ghế qua link cũ của sự kiện, của từng suất và từ trang chọn ghế đang mở. | Workshop Mai biến mất khỏi danh sách công khai. Minh được báo sự kiện đã ngừng bán khi thử giữ từ trang cũ. Cả hai suất đều từ chối lượt giữ mới, tạo 0 đơn. Workshop An vẫn xuất hiện và Minh giữ được A01 lúc 19:00 của An. |
| AC-06 | Admin đăng nhập lại, mở workshop Mai theo mã, kiểm tra lịch sử, rồi gửi lại cùng thao tác sau khi mất phản hồi. Cũng kiểm riêng trường hợp hai admin xác nhận đồng thời. | Workshop Mai vẫn tra được trong quản trị với trạng thái **Đã ngừng bán**. Lịch sử có đúng một lần chuyển trạng thái, ghi đúng mã sự kiện, người đã dừng thành công, thời điểm và lý do người đó đã nhập. Gửi lại cho biết sự kiện đã ngừng bán. |

### 3. Thanh toán đơn đang giữ và tìm lại vé (P1)

Kiểm từng ca độc lập với A01 của Mai lúc 19:00, giá 150.000 đ. Ví dụ Lan đã nhận được mã đơn, đồng hồ trên đơn ghi hạn **18:43:00**, admin ngừng bán workshop lúc **18:41:00**. Thời điểm xét thanh toán theo quy tắc 002 là lúc hệ thống xác minh xong kết quả và xét quyền giữ ghế.

| Ca | Thao tác | Kết quả cần thấy |
|---|---|---|
| AC-07 | Sau khi admin ngừng bán, Lan mở đơn, bắt đầu thanh toán và kết quả thu đủ được xác minh lúc 18:42:59. Lặp lại với lần thanh toán đã mở trước khi ngừng bán. Ở lượt thứ ba, lần thử đầu thất bại đã xác minh rồi Lan thử lại trong hạn. | Trong cả ba ca, giá vẫn là 150.000 đ, hạn vẫn là 18:43:00. Đơn được xác nhận, Lan nhận đúng một vé A01 lúc 19:00. Gửi lại kết quả thành công vẫn chỉ có một vé. |
| AC-08 | Lan có lần thanh toán đang chờ kết quả lúc 18:43:00. Lan mở đơn, thử bắt đầu thanh toán lại. Kiểm riêng hai lượt có khoản thu đủ được xác minh đúng 18:43:00 hoặc sau đó. | Từ đúng hạn, đơn hết hạn và có 0 vé. Khi chưa rõ kết quả, Lan thấy mã lần thử để tra cứu. Khoản thu đã xác minh từ đúng hạn trở đi được ghi để đối soát và đơn vẫn có 0 vé. Lan không thể thử thanh toán lại, Minh cũng không thể giữ mới dù A01 đã trống. |
| AC-09 | Lan đã mua vé trước khi admin ngừng bán. Sau khi sự kiện bị ẩn, Lan đăng nhập lại và tìm vé trong **Đơn của tôi**. Minh thử mở đường dẫn đơn của Lan. | Lan mở được đơn đã xác nhận cùng mã vé, sự kiện, giờ và số ghế ban đầu. Minh chỉ tra cứu được đơn thuộc về mình. |
| AC-10 | Từ một suất đang mở, Minh gửi yêu cầu giữ A01 đúng lúc admin xác nhận ngừng bán. Kiểm cả hai thứ tự có thể xảy ra. | Nếu hệ thống ghi nhận lượt giữ trước, Minh nhận đúng một đơn và được thanh toán trong hạn ban đầu. Nếu việc ngừng bán có hiệu lực trước, Minh được báo đã ngừng bán và có 0 đơn mới. |

### Tình huống biên

- Khách chỉ chọn ghế trên màn hình hoặc đang đăng nhập để giữ ghế thì chưa có đơn. Nếu sự kiện đã ngừng bán khi hệ thống nhận giữ, kết quả theo AC-05.
- Một ghế hết hạn giữ sau khi ngừng bán được tính là **trống** trong thống kê. Trạng thái **Đã ngừng bán** của sự kiện vẫn chặn lượt giữ mới cho ghế đó.
- Mai có thể mở lại sự kiện đã xuất bản trong khu vực tổ chức. Gửi lại thao tác xuất bản của 006 hoặc sửa mô tả, ảnh bìa đều phải tôn trọng quyết định ngừng bán.

## Yêu cầu

### Yêu cầu chức năng

| Mã | Quy tắc | Ca kiểm |
|---|---|---|
| FR-01 | Chỉ tài khoản admin được cấp sẵn mới có quyền tra cứu quản trị, xem thống kê quản trị, đọc lý do và ngừng bán. Quyền được kiểm ở mỗi thao tác, kể cả khi có đường dẫn hoặc mã sự kiện. | AC-03, AC-06 |
| FR-02 | Admin tìm sự kiện đã xuất bản theo tên hoặc mã. Kết quả và trang chi tiết có đủ thông tin để phân biệt hai sự kiện trùng tên. Trang chi tiết hiển thị ngày giờ theo giờ Việt Nam, tình trạng bán của từng suất và trạng thái ngừng bán của sự kiện. Sự kiện đã ngừng bán vẫn tìm được trong quản trị. | AC-01, AC-05, AC-06 |
| FR-03 | Mỗi ghế của một suất thuộc đúng một trong ba nhóm theo quy tắc 006. Lượt giữ còn hạn được tính vào **đang giữ**, vé của đơn đã xác nhận vào **đã bán**, ghế còn lại vào **trống**. Tổng ba số bằng sức chứa của chính suất đó. | AC-02, AC-07, AC-08 |
| FR-04 | Admin phải kiểm tra tên và mã sự kiện, nhập lý do có nội dung và xác nhận. Từ lúc ngừng bán có hiệu lực, sự kiện được gỡ khỏi danh sách công khai và mọi suất của sự kiện chặn giữ mới, kể cả từ trang đã mở. Việc ngừng bán chỉ tác động đến mã sự kiện đã chọn và tiếp tục có hiệu lực khi người tổ chức cập nhật sự kiện. | AC-04, AC-05, AC-10 |
| FR-05 | Mỗi lần ngừng bán thành công có một bản ghi gồm mã sự kiện, admin thực hiện, thời điểm và lý do. Admin tra lại được bản ghi sau khi đăng nhập lại. Thử lại hoặc gửi đồng thời cho cùng một sự kiện chỉ ghi nhận lần chuyển trạng thái đầu tiên. | AC-04, AC-06 |
| FR-06 | Lượt giữ đã được hệ thống chấp nhận trước khi ngừng bán giữ nguyên chủ đơn, suất, ghế, giá và hạn. Chủ đơn được bắt đầu hoặc thử lại thanh toán theo 002. Thu đủ, đúng đơn, đúng ghế và xác minh trước hạn thì xác nhận đơn, cấp đúng một vé. Từ đúng hạn, áp dụng quy tắc hết hạn và đối soát của 002. | AC-07, AC-08, AC-10 |
| FR-07 | Ngừng bán bảo toàn đơn đã xác nhận và vé đã cấp. Chủ đơn tiếp tục xem lại vé qua **Đơn của tôi** dù sự kiện đã ẩn trên trang chủ. | AC-07, AC-09 |

### Đối tượng nghiệp vụ

- **Admin** là người có quyền ngừng bán sự kiện của nhiều người tổ chức. **Người tổ chức** vẫn là chủ sự kiện và tự xuất bản theo 006.
- **Sự kiện** được nhận diện bằng mã. Quyết định **ngừng bán** áp dụng cho toàn bộ suất của sự kiện. **Lịch sử ngừng bán** cho phép admin biết ai đưa ra quyết định, khi nào và vì sao.
- **Lượt giữ** gắn một đơn với một ghế của một suất tới hạn đã ghi. **Vé** ghi nhận quyền tham dự của chủ đơn đã xác nhận.

## Tiêu chí thành công

- **SC-01** Từ hai workshop trùng tên, admin tìm theo mã và dừng đúng một workshop. Khách vẫn đặt được A01 ở workshop còn lại. Hai lần đọc thống kê trong AC-02 đều khớp tổng 20 ghế và 12 ghế theo từng suất.
- **SC-02** Sau khi admin xác nhận, cả hai suất của sự kiện đã dừng tạo 0 đơn giữ mới qua các lối vào ở AC-05. Mỗi ca bấm lại hoặc xác nhận đồng thời để lại đúng một bản ghi ngừng bán như AC-06.
- **SC-03** Ba biến thể thanh toán trong hạn ở AC-07 đều cấp đúng một vé cho mỗi đơn. Các biến thể từ đúng hạn ở AC-08 cấp 0 vé. Chủ vé ở AC-09 mở lại được đúng mã vé đã mua.
- **SC-04** Khách chưa đăng nhập, Lan và Mai đều không truy cập được dữ liệu quản trị hoặc ngừng bán sự kiện. Cả hai thứ tự giữ ghế và ngừng bán ở AC-10 cho đúng kết quả theo thứ tự có hiệu lực.

## Giả định và phạm vi

- Phiên bản đầu dùng tài khoản admin cấp sẵn và khu vực `/admin` trên cùng website. Danh sách gồm sự kiện đã xuất bản cho khách và các sự kiện đó sau khi admin ngừng bán. Với sự kiện công khai cũ chưa có chủ, admin nhận diện bằng mã và thấy **Chưa có thông tin người tổ chức**. Bản nháp, lượt thử demo riêng và dữ liệu nội bộ nằm ngoài danh sách này.
- Ngừng bán chặn mọi lượt giữ ghế mới của sự kiện, kể cả khi khách đã từng mua vé. Mở bán trở lại, dừng riêng từng suất, hủy hoặc dời sự kiện, hoàn tiền, quản lý tài khoản, duyệt trước khi xuất bản và màn hình đối soát dành cho phạm vi sau.
- Phiên bản này kế thừa quy tắc đặt ghế, thanh toán, xem đơn và thống kê. [Giữ ghế 001](../001-session-seat-hold/spec.md) · [Thanh toán 002](../002-booking-payment/spec.md) · [Web khách 005](../005-mobile-booking/spec.md) · [Web người tổ chức 006](../006-organizer-publishing/spec.md)
