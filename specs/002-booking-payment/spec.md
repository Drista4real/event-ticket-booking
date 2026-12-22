# Đặc tả 002 · Thanh toán đơn giữ ghế

**Nhánh** `feature/002-booking-payment` · **Ngày** 29/11/2026 · **Trạng thái** [Đã nghiệm thu](quickstart.md)

Khách đã giữ một ghế cần biết cổng thanh toán đã thu tiền chưa và mình đã mua được ghế chưa. Một giao dịch có thể thành công sau khi quyền mua ghế đã hết. Khi đó khách cần thấy cả tình trạng khoản tiền lẫn tình trạng đơn.

## Tình huống người dùng và nghiệm thu

Các ca dưới đây độc lập. Linh giữ A01 suất 19:00 từ 18:00:00 đến **trước 18:10:00**. Mốc quyết định là lúc hệ thống xác minh xong kết quả và xét quyền giữ theo đồng hồ của hệ thống. Bấm trả tiền, đóng trang hay nhận thông báo trên điện thoại đều không kéo dài hạn. Quy tắc kế thừa từ [đặc tả 001, BR-04 đến BR-06](../001-session-seat-hold/spec.md).

### 1. Linh trả tiền trong hạn và nhận vé (P1)

| Mã | Điều kiện và hành động | Kết quả nghiệm thu |
|---|---|---|
| AC-01 | Lúc 18:04, hệ thống xác minh cổng mô phỏng đã thu đúng số tiền của đơn Linh. Đơn đang chờ và vẫn giữ A01. | Giao dịch `SUCCESS`. Đơn chuyển sang `CONFIRMED` đồng thời với A01 sang `SOLD` cho Linh. Linh nhận đúng một vé A01 suất 19:00. |
| AC-02 | Trong một lần thử độc lập, hệ thống xác minh ở 18:09:59 với cùng điều kiện. Tác vụ hết hạn chạy lúc 18:10:00. | Đơn đã xác nhận tiếp tục có hiệu lực, ghế thuộc Linh và vé vẫn dùng được. |
| AC-03 | Linh quay lại từ trang thanh toán hoặc đóng trang khi cổng chưa trả kết quả xác minh được. | Trước hạn, Linh xem đơn thấy đang chờ kết quả, có 0 vé. Nếu kết quả đến sau, hệ thống vẫn xử lý dù Linh đã đóng trang. |

### 2. Cổng đã thu tiền khi lượt giữ hết hạn (P1)

| Mã | Điều kiện và hành động | Kết quả nghiệm thu |
|---|---|---|
| AC-04 | Cổng ghi giờ thu tiền 18:09:58. Đến đúng 18:10:00 hệ thống mới xác minh xong. Chưa ai giữ lại A01. | Giao dịch `SUCCESS` được đưa vào đối soát. Đơn Linh `EXPIRED`, có 0 vé. A01 có thể được giữ lại. Kết quả này áp dụng cả khi tác vụ dọn ghế chưa chạy. |
| AC-05 | Minh đã giữ A01 bằng đơn mới. Lúc 18:11 hệ thống xác minh cổng đã thu đủ tiền cho đơn cũ của Linh. | Linh thấy “Đã thanh toán · Đơn hết hạn · Khoản tiền đang được đối soát”. Đơn Linh có 0 vé. Minh tiếp tục giữ A01 đến hạn của mình. Nếu Minh đã mua ghế, vé của Minh vẫn có hiệu lực. |
| AC-06 | Đến hạn vẫn chưa có khoản thu được xác minh. Linh thử bắt đầu thanh toán cho đơn cũ. | Đơn hiển thị hết hạn, yêu cầu thanh toán mới bị từ chối. Nếu có lần thử đang PENDING, khách thấy “Đơn hết hạn · Chưa rõ kết quả thanh toán”, mã lần thử để tra cứu và 0 vé. Linh muốn mua tiếp thì phải giữ ghế bằng đơn mới. |

### 3. Thanh toán lỗi hoặc kết quả gửi nhiều lần (P2)

| Mã | Điều kiện và hành động | Kết quả nghiệm thu |
|---|---|---|
| AC-07 | Cổng xác nhận lần thanh toán đầu bị từ chối lúc 18:03. | Linh thấy lần thử thất bại. Đơn vẫn chờ đến hạn ban đầu. Linh có thể thử lại trong hạn khi ghế vẫn thuộc đơn. Lần thất bại cấp 0 vé. |
| AC-08 | Cổng gửi cùng một kết quả thành công hai lần, kể cả đồng thời hoặc gửi lại sau hạn. | Nếu lần đầu đã xác nhận đơn thì tổng cộng có một giao dịch thành công mang mã đó và một vé. Nếu lần đầu ghi nhận thu tiền muộn thì vẫn có một khoản cần đối soát và 0 vé. |
| AC-09 | Kết quả thiếu căn cứ xác thực, sai đơn, sai số tiền hoặc sai loại tiền. | Kết quả đó không chứng minh đơn đã được thanh toán. Không xác nhận đơn hay cấp vé từ kết quả này. Khoản thu có căn cứ nhưng không khớp được chuyển cho người phụ trách đối soát. |
| AC-10 | Minh biết mã đơn của Linh và thử trả tiền hoặc xem kết quả của đơn đó. | Cả hai yêu cầu đều bị từ chối. Minh không thấy thông tin đơn và không tạo được lần thanh toán nào cho Linh. |

**Hai tình huống biên khác.** Nếu có hai mã giao dịch khác nhau cùng báo thu đủ tiền cho một đơn, ghi nhận từng khoản thu đã xác minh. Chỉ một khoản được dùng để xác nhận đơn. Khoản thu thêm cần đối soát. Nếu cùng mã giao dịch xuất hiện với nội dung mâu thuẫn, bảo toàn kết quả đã xác minh và đánh dấu sai lệch để kiểm tra. Cả hai tình huống đều cấp tối đa một vé.

## Yêu cầu

### Quy tắc nghiệp vụ

| Mã | Điều kiện để hệ thống xử lý đúng |
|---|---|
| FR-01 | Chỉ chủ đơn mới có thể bắt đầu thanh toán và tra cứu kết quả của mình. Khi bắt đầu, đơn phải đang `PENDING_PAYMENT`, còn hạn và đang giữ đúng ghế của suất. Số tiền phải thu lấy từ giá đã chốt khi giữ ghế. |
| FR-02 | Chỉ ghi `SUCCESS` cho giao dịch của đơn sau khi xác minh nguồn kết quả là cổng mô phỏng, kết quả cuối là đã thu tiền, mã giao dịch hợp lệ và khớp đơn, số tiền, loại tiền. Kết quả chưa rõ vẫn chờ xác minh. Khách không được mời trả tiếp khi lần trước còn chưa rõ. |
| FR-03 | Để xác nhận đơn, phải có giao dịch thành công và tại thời điểm xét, đơn vẫn đang chờ, thời điểm xét nhỏ hơn hạn giữ, ghế của đúng suất vẫn do đơn đó giữ. Xác nhận đơn và bán ghế là một quyết định duy nhất. Mỗi đơn được xác nhận cấp đúng một vé. |
| FR-04 | Từ đúng hạn giữ, đơn còn chờ có hiệu lực là `EXPIRED`. Khoản thu hợp lệ đến muộn được ghi nhận để đối soát, kể cả khi ghế còn trống. Nếu ghế đã thuộc đơn khác, mọi xử lý trên đơn cũ phải bảo toàn quyền giữ hoặc quyền mua của chủ mới. |
| FR-05 | Xử lý lặp, xử lý đồng thời và thông báo thất bại đến sau một thành công đã xác minh phải bảo toàn kết quả cuối. Một khoản thu chỉ được tính một lần theo mã giao dịch. Một ghế trong một suất chỉ có thể được bán cho một đơn. |
| FR-06 | Chủ đơn xem được kết quả thanh toán, trạng thái đơn và vé được cấp. Nếu đã thu tiền nhưng không thể giao vé, chủ đơn thấy khoản tiền đang đối soát. Người phụ trách tra được mã giao dịch, đơn liên quan nếu xác định được, số tiền và lý do cần xử lý. |

### Đối tượng nghiệp vụ

- **Giao dịch thanh toán** đại diện cho một lần trả tiền, có mã tham chiếu, đơn, số tiền, loại tiền và kết quả từ cổng.
- **Đơn và ghế theo suất** xác định ai còn quyền mua ghế nào, đến khi nào. Trạng thái “đã thanh toán” thuộc giao dịch. Trạng thái “đã xác nhận” thuộc đơn.
- **Vé** là quyền vào đúng suất với đúng ghế từ một đơn đã xác nhận. **Khoản cần đối soát** giúp người phụ trách lần lại khoản thu không thể dùng để giao vé.

## Tiêu chí thành công

- **SC-01** · AC-01 và AC-02 đều cho đúng một đơn xác nhận, một ghế đã bán và một vé khớp suất, ghế, chủ đơn.
- **SC-02** · AC-04 đến AC-06 cấp 0 vé cho đơn hết hạn. Mọi khoản thu muộn đã xác minh đều tra được để đối soát. Có thể phân biệt ghế đang trống, do Minh giữ hoặc đã bán cho Minh.
- **SC-03** · Trong AC-03, AC-07 và AC-09, số vé cấp từ kết quả chưa đủ điều kiện bằng 0. Khách khác thử thanh toán hoặc tra đơn của Linh đều bị từ chối và không thấy thông tin thanh toán của Linh.
- **SC-04** · Với AC-08 và các tình huống biên, số vé của đơn xác nhận luôn bằng 1, kể cả khi khách tải lại trang hoặc cổng gửi lại kết quả. Đơn vị vận hành có thể lần ra từng khoản thu thêm qua mã giao dịch riêng.

## Giả định và phạm vi

MVP dùng cổng mô phỏng và mỗi đơn có một ghế của một suất như tính năng 001. Đề xuất cho phép thử lại sau một lần thất bại đã xác minh, trong hạn giữ ban đầu. Với khoản thu muộn hoặc thu thừa, phạm vi 002 dừng ở ghi nhận và thông báo đối soát. Quy trình hoàn tiền, thời hạn hoàn và tích hợp cổng thu tiền thật sẽ được đặc tả riêng. Vé trong 002 chỉ cần đủ thông tin để khách nhận biết quyền mua. Tạo mã QR và soát vé tại cửa thuộc giai đoạn sau.
