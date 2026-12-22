# 010 · Đặt nhiều ghế trong một đơn

**Nhánh** `feature/010-multi-seat-booking` · **Ngày** 22/12/2026 · **Trạng thái** Đã làm rõ giới hạn
**Yêu cầu** Khách có thể đặt tối đa 6 ghế cho một lần đặt.

## Kịch bản người dùng và kiểm thử

### US1 · Chọn ghế cho cả nhóm (P1)

Lan muốn biết nhóm sẽ ngồi ở đâu và cần trả bao nhiêu trước khi quyết định giữ ghế. Kiểm thử độc lập bằng một suất có bảy ghế trống.

- AC01. Lan chọn A01 giá 150.000 đ và A03 giá 180.000 đ. Màn hình hiện hai số ghế và 330.000 đ. Bỏ A01 còn 180.000 đ. Bỏ hết thì chưa thể giữ.
- AC02. Lan chọn đủ sáu ghế, thấy giới hạn và có thể bỏ một ghế để chọn ghế khác. Đổi suất xóa lựa chọn. Dùng bàn phím hoặc chạm đều cho cùng kết quả.
- AC03. Khi cần đăng nhập, Lan quay lại đúng suất, thấy lựa chọn đã kiểm tra lại và tự xác nhận. Nếu một ghế đổi giá hoặc hết chỗ, Lan biết cần xem lại trước khi gửi.

### US2 · Giữ nguyên nhóm trong một đơn (P1)

Lan muốn cả nhóm cùng mua được vé. Kiểm thử độc lập bằng hai khách tranh ghế trên cùng suất.

- AC04. Giữ A01 và A02 thành công tạo một đơn chờ, một hạn chung và giá chốt từng ghế. Cả hai đều hiển thị đang được giữ.
- AC05. Lan giữ A01, A02 trong lúc Minh giữ A02, A03. Chỉ một nhóm thành công, ghế riêng của bên thua vẫn trống. Thử lại với thứ tự ghế đảo ngược.
- AC06. Một ghế sai suất, đã bán, đang giữ hoặc có giá mới khiến cả yêu cầu thất bại. Nếu mất phản hồi, tra lại theo đúng suất và toàn bộ nhóm ghế trước khi gửi lại.
- AC07. Đúng hạn, cả nhóm hết hiệu lực. Minh có thể giữ riêng A01. Lần thu muộn của Lan không ảnh hưởng tới A01 của Minh hay cấp vé cho Lan.

### US3 · Thanh toán một lần và xem đủ vé (P1)

Lan muốn trả tiền cả nhóm và mở lại từng vé sau khi đăng nhập. Kiểm thử độc lập bằng đơn chờ có các mức giá khác nhau.

- AC08. Thanh toán đủ trước hạn xác nhận một đơn, bán toàn bộ ghế và cấp một vé riêng cho mỗi ghế. Gửi lại kết quả không sinh thêm vé.
- AC09. Thất bại cho phép thử lại trong hạn gốc. Thu sai số tiền, thu thừa lần hoặc thu muộn đi đối soát theo quy tắc 002. Không bán một phần.
- AC10. Lịch sử có một dòng cho cả đơn, đủ số ghế, tổng tiền, số vé. Mở lại đơn thấy đúng từng mã vé gắn với ghế. Người khác không đọc được. Đơn một ghế cũ vẫn xem và thanh toán được theo trạng thái.

### Trường hợp biên

Đơn rỗng, trùng ghế, trên sáu ghế hoặc trộn suất bị từ chối. Ghế cùng số ở suất khác độc lập. Khi ngừng bán hoặc suất đã bắt đầu, chặn giữ mới. Đơn còn hạn trước khi ngừng bán tiếp tục theo 007–008. Tải lại trang, đổi tài khoản, gửi lặp và dọn đơn hết hạn đồng thời không được làm mất vé hoặc giải phóng nhầm ghế.

## Yêu cầu

### Yêu cầu chức năng

| Mã | Quy tắc | Nghiệm thu |
|---|---|---|
| FR01 | Cho chọn và bỏ chọn từ 1 đến 6 ghế khác nhau trong một suất. Hiển thị đầy đủ số ghế, số lượng và tổng tiền chính xác. | AC01–02 |
| FR02 | Kiểm lại toàn bộ lựa chọn khi trở về sau đăng nhập hoặc khi ghế thay đổi. Không tự đặt nhóm ít ghế hơn. | AC03, AC06 |
| FR03 | Chỉ giữ khi cả nhóm hợp lệ và còn bán. Tạo đúng một đơn, một hạn và chốt giá từng ghế. | AC04–06 |
| FR04 | Khôi phục kết quả chưa rõ theo chủ đơn, suất và đúng tập ghế. Không gửi lại tự động. | AC06 |
| FR05 | Hết hạn đồng thời cho cả nhóm, bảo toàn lượt giữ mới. | AC07 |
| FR06 | Thu tổng giá chốt một lần, bán trọn nhóm và cấp một vé mỗi ghế. Áp dụng quy tắc thử lại và đối soát hiện có. | AC08–09 |
| FR07 | Hiển thị một đơn cùng đủ thông tin vé cho đúng chủ. Giữ nguyên hành vi đơn một ghế và thống kê theo ghế. | AC04, AC10 |

### Đối tượng nghiệp vụ

- Lựa chọn gồm các ghế cùng suất và giá đang xem. Đơn giữ gồm chủ đơn, các ghế đã chốt giá, hạn chung và trạng thái.
- Mỗi lần thanh toán gắn với cả đơn. Mỗi vé xác định đúng một ghế của một suất và thuộc về chủ đơn.

## Tiêu chí thành công

- SC01. Khách hoàn tất một lượt giữ 2 hoặc 6 ghế bằng một lần xác nhận sau đăng nhập. Tổng hiển thị khớp mọi mức giá thử.
- SC02. Trong các ca tranh chấp chỉ có một người giữ ghế chung và không có đơn dở dang. Mọi ca hết hạn trả đủ ghế chưa bán.
- SC03. Với 1, 2 và 6 ghế, một khoản thu hợp lệ tạo đúng 1, 2 và 6 vé tương ứng. Phát lại không đổi số vé. Thu muộn tạo 0 vé.
- SC04. Sau khi tải lại, khách xác định được ghế, tổng tiền và vé từ một dòng lịch sử cho mỗi đơn. Không thể xem đơn của người khác.

## Giả định và phạm vi

Mỗi lần đặt thuộc một suất, không yêu cầu ghế liền kề. Giới hạn 6 áp dụng từng đơn. Giữ thời hạn, đăng nhập, đơn vị VND và cổng mô phỏng hiện có. QR, chuyển vé, hoàn tiền, thanh toán thật và gộp nhiều suất thuộc phạm vi khác.
