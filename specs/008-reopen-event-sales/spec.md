# 008 · Mở bán lại sự kiện

**Đặc tả đã duyệt** · 09/12/2026 · [PR #56](https://github.com/Drista4real/event-ticket-booking/pull/56)

Khi lý do ngừng bán đã được giải quyết, admin có thể cho khách đặt tiếp trên đường dẫn ban đầu. Một quyết định áp dụng cho toàn bộ sự kiện. Mỗi suất vẫn có giờ bắt đầu, trạng thái bán và danh sách ghế riêng.

## Tình huống người dùng và nghiệm thu

### 1. Admin mở lại đúng sự kiện (P1)

Workshop in tranh nổi của Mai và workshop cùng tên của An đều đã ngừng bán. Mai báo có thể nhận khách trở lại. Lúc 18:30, admin tìm theo mã sự kiện đầy đủ của Mai. Workshop này có suất 17:00 đã bắt đầu, suất 19:00 còn mở và suất 21:00 đã đóng riêng. Mỗi ca dưới đây bắt đầu từ dữ liệu nêu trong ca đó.

| Ca | Thao tác | Kết quả cần thấy |
|---|---|---|
| AC-01 | Admin chọn **Mở bán lại**, đối chiếu tên, mã đầy đủ, người tổ chức và giờ của các suất, nhập lý do rồi xác nhận. | Trước khi xác nhận, admin thấy chỉ suất 19:00 có thể nhận khách. Sau đó, trang chủ hiện đúng một workshop của Mai với mã cũ. Khách mở lại link cũ, giữ được một ghế trống lúc 19:00. Hai suất còn lại từ chối giữ mới kể cả qua link cũ. Workshop của An vẫn ẩn và từ chối giữ ghế. |
| AC-02 | Thử riêng từng trường hợp hủy xác nhận, để trống lý do, nhập toàn khoảng trắng. Thử mở lại bằng tài khoản khách, tài khoản tổ chức của Mai và khi chưa đăng nhập, kể cả qua đường dẫn trực tiếp. | Hủy thì quay về chi tiết. Lý do trống được yêu cầu nhập lại. Người chưa đăng nhập được mời đăng nhập, khách và Mai bị từ chối. Sau mỗi lần thử, sự kiện vẫn dừng và có 0 quyết định mở lại. |
| AC-03 | Admin mở màn hình xác nhận lúc 18:59 khi suất cuối đủ điều kiện bắt đầu lúc 19:00, rồi xác nhận đúng 19:00. Kiểm riêng một sự kiện chỉ còn các suất đã đóng. | Cả hai lần, admin thấy lý do không còn suất có thể mở bán. Sự kiện vẫn dừng, trang chủ vẫn ẩn sự kiện và lịch sử có 0 lần mở lại. |

### 2. Lan và Minh đặt tiếp theo tình trạng thật của ghế (P1)

Kiểm từng ca với ghế A01 của cùng một suất 19:00. Thời gian xét quyền giữ là thời gian hệ thống xử lý. Một lần mở bán lại chỉ gỡ quyết định dừng ở cấp sự kiện.

| Ca | Thao tác | Kết quả cần thấy |
|---|---|---|
| AC-04 | Lan đã giữ A01 giá 150.000 đ đến 18:43. Admin dừng rồi mở lại trước hạn đó. Minh thử giữ A01. Lan thanh toán và kết quả thu đủ được xác minh lúc 18:42:59. | Minh thấy ghế đang được giữ và có 0 đơn mới. Lan dùng đúng đơn, giá và hạn ban đầu, nhận đúng 1 vé. Sau khi Lan mua, Minh thấy A01 đã bán. Chủ một vé đã mua từ trước khi dừng vẫn tra được đúng mã vé và số ghế. |
| AC-05 | Lượt giữ A01 của Lan hết hạn lúc 18:43 trong khi sự kiện đang dừng. Minh thử giữ trước khi mở lại, rồi thử lại sau khi mở. Kết quả thu tiền muộn của Lan đến sau khi Minh đã giữ ghế. | Lần đầu Minh được báo sự kiện đã ngừng bán. Lần sau Minh nhận một đơn mới của mình nếu ghế còn trống. Đơn cũ của Lan vẫn hết hạn, có 0 vé. Khoản thu muộn được ghi để đối soát, ghế vẫn thuộc lượt giữ của Minh. |
| AC-06 | Minh đã mở trang ghế từ trước. Minh gửi yêu cầu giữ A01 còn trống đúng lúc admin mở lại. Kiểm riêng hai thứ tự có hiệu lực. | Nếu yêu cầu giữ được xét trước, Minh thấy sự kiện đã ngừng bán và có 0 đơn mới. Nếu việc mở lại có hiệu lực trước, Minh nhận đúng 1 đơn khi suất và ghế còn đủ điều kiện. |

### 3. Admin tra lại từng lần dừng và mở (P1)

| Ca | Thao tác | Kết quả cần thấy |
|---|---|---|
| AC-07 | Dùng một sự kiện đã dừng từ 007. Hai admin cùng xác nhận mở lại với hai lý do khác nhau. Người thao tác thành công gửi lại sau khi mất phản hồi. | Lịch sử có lần dừng cũ và đúng 1 lần mở, ghi người thực sự mở, thời điểm và lý do của người đó. Các yêu cầu còn lại báo sự kiện đã mở bán. Sau khi đăng nhập lại, admin vẫn đọc được cả hai quyết định. |
| AC-08 | Sau lần mở ở AC-07, admin dừng sự kiện lần hai. Thử gửi lại xác nhận mở từ màn hình của lần dừng đầu, rồi xem lần dừng mới và xác nhận mở lại. | Xác nhận cũ yêu cầu admin xem lại trạng thái và sự kiện vẫn dừng. Xác nhận mới mở lại thành công. Lịch sử có đúng bốn quyết định theo thứ tự dừng, mở, dừng, mở. Mỗi quyết định tra được theo đúng sự kiện. |

### Trường hợp biên

Một suất 19:00 còn mở theo lịch có thể đã bán hết ghế hoặc có toàn bộ ghế đang được giữ. Trong cả hai trường hợp, admin vẫn có thể mở lại sự kiện nếu suất chưa bắt đầu. Khách thấy đúng tình trạng từng ghế. Chỉ khi một ghế thực sự trống thì khách mới có thể giữ ghế đó. Thống kê trống, đang giữ và đã bán theo từng suất phải khớp trước và sau lần mở lại nếu chưa có lượt mua, giữ hoặc hết hạn nào xen giữa.

## Yêu cầu

### Quy tắc nghiệp vụ

| Mã | Yêu cầu | Ca kiểm |
|---|---|---|
| FR-01 | Chỉ admin được mở lại sự kiện đã xuất bản và đang ngừng bán. Admin phải đối chiếu đúng sự kiện, xem các suất bị tác động, nhập lý do có nội dung và xác nhận. | AC-01, AC-02 |
| FR-02 | Tại lúc xác nhận phải còn ít nhất một suất có giờ bắt đầu ở tương lai và trạng thái riêng cho phép bán. Một quyết định gỡ lệnh dừng cho toàn sự kiện. Mỗi suất chỉ nhận giữ mới khi cả hai điều kiện vẫn đúng lúc khách giữ. | AC-01, AC-03, AC-06 |
| FR-03 | Trang chủ, chi tiết và link cũ phản ánh cùng tình trạng bán khi khách mở lại trang. Việc giữ ghế từ một trang cũ cũng phải xét tình trạng hiện tại của sự kiện, suất và ghế. | AC-01, AC-05, AC-06 |
| FR-04 | Mở bán lại giữ nguyên mã sự kiện, suất, số ghế, giá và hạn của đơn cũ. Lượt giữ còn hạn, đơn hết hạn, khoản thu muộn và vé đã cấp tiếp tục theo quy tắc thanh toán hiện hành. | AC-04, AC-05, trường hợp biên |
| FR-05 | Mỗi lần chuyển trạng thái thành công ghi một quyết định với mã sự kiện, loại quyết định, admin, thời điểm và lý do. Admin đọc được mọi chu kỳ, kể cả lịch sử 007. Xác nhận trùng hay xác nhận dành cho lần dừng trước đều không tạo quyết định mới. | AC-02, AC-03, AC-07, AC-08 |

### Đối tượng nghiệp vụ

**Sự kiện** được nhận diện bằng mã đầy đủ, kể cả khi trùng tên. **Suất** có giờ bắt đầu và trạng thái bán riêng. **Quyết định dừng hoặc mở** gắn với một sự kiện. **Đơn giữ ghế** và **vé** ghi nhận quyền của một khách đối với một ghế ở một suất cụ thể.

## Tiêu chí thành công

- **SC-01** Trong AC-01 chỉ một trong hai workshop trở lại trang chủ. Trong ba suất của Mai, chỉ suất 19:00 tạo được đơn giữ mới. AC-02 và AC-03 tạo 0 quyết định mở.
- **SC-02** AC-04 cho Lan đúng 1 vé và Minh 0 đơn mới. AC-05 cho Lan 0 vé và Minh đúng 1 đơn. Hai thứ tự ở AC-06 lần lượt tạo 0 và 1 đơn.
- **SC-03** Hai admin xác nhận đồng thời ở AC-07 chỉ tạo 1 lần mở. Sau hai chu kỳ ở AC-08, cả bốn quyết định còn đầy đủ và đúng thứ tự.

## Giả định và phạm vi

- Giờ trong các ví dụ là giờ Việt Nam. Điều kiện của suất và tình trạng còn ghế được xét riêng. Một suất còn mở theo lịch có thể đã bán hết ghế.
- 008 dùng tài khoản admin cấp sẵn và phạm vi sự kiện đã xuất bản của 007. Việc dừng riêng từng suất, đổi lịch, hoàn tiền hoặc cho người tổ chức tự gỡ lệnh dừng thuộc các quyết định sản phẩm sau.
- Các quy tắc nền được mô tả trong [giữ ghế theo suất](../001-session-seat-hold/spec.md), [thanh toán](../002-booking-payment/spec.md), [đặt vé trên web](../005-mobile-booking/spec.md), [xuất bản và thống kê](../006-organizer-publishing/spec.md) và [ngừng bán sự kiện](../007-admin-events/spec.md).
