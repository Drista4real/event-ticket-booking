# 005 · Từ trang chủ đến nhận vé trên điện thoại

![Bốn màn hình gồm trang chủ có ba sự kiện, chọn giờ và ghế, A01 đã được giữ, và đơn đã xác nhận có một vé](mobile-mockups.png)

Phần đầu trang dùng tên **Đặt vé** xuyên suốt. Màu tím mận, nền sáng và kiểu nút tạo nhận diện chung. Ảnh minh họa nằm trong thẻ **Workshop làm gốm**. Một buổi hòa nhạc có thể dùng ảnh sân khấu, hội thảo có thể dùng ảnh diễn giả. Khi sự kiện thiếu ảnh, tên và giờ tham dự vẫn đủ để chọn. Tên, giờ và mã trong ảnh là dữ liệu minh họa.

## 1. Trang chủ

Mở web là thấy sự kiện sắp tới. Khách có thể mở một thẻ sự kiện hoặc bấm **Đăng nhập** ở góc trên. Thẻ cho biết tên, ngày và giá từ khi có giá công bố. Trang chủ minh họa workshop, đêm nhạc và hội thảo, trong đó hội thảo dùng thẻ chỉ có chữ.

## 2. Chọn giờ và ghế

Khách xem được giờ, số ghế, giá và tình trạng trước khi đăng nhập. Nếu bấm **Giữ ghế** khi chưa đăng nhập, màn hình đăng nhập hiện lời nhắc **Đăng nhập để giữ ghế**. Đăng nhập xong, khách quay lại đúng sự kiện, giờ và ghế nếu còn trống để xác nhận. Nếu ghế đã có người giữ, khách chọn ghế khác trong cùng suất. Nếu giá đổi, khách thấy giá mới trước khi xác nhận.

## 3. Giữ ghế và thanh toán

Khi hệ thống xác nhận giữ thành công, màn hình hiển thị **Bạn đang giữ ghế A01**, thời gian còn lại và nút **Thanh toán thử**.

Khi tranh ghế, trang báo **Ghế A01 vừa có người giữ. Chọn ghế khác.** Khách ở lại đúng giờ đã chọn. Nếu mất phản hồi, trang báo **Chưa xác nhận được bạn đã giữ ghế A01** và đưa nút **Kiểm tra đơn**. Khi hết hạn, khách thấy **Đơn hết hạn** và nút **Chọn lại ghế**.

## 4. Xác nhận và tìm lại vé

Kết quả có dòng **Thanh toán thử** và dòng **Đơn đặt vé**. Vé hiển thị tên sự kiện, ngày giờ, ghế và mã. Nút **Xem đơn của tôi** dẫn tới nơi khách có thể tìm lại đúng vé sau khi đăng nhập lại.

Nếu hết giờ giữ ghế mà lần thanh toán còn chờ, màn hình hiển thị **Chưa có kết quả thanh toán**, mã tra cứu và **Đơn hết hạn · 0 vé**. Nếu thanh toán đến sau hạn, dùng câu **Đã nhận thanh toán sau giờ giữ ghế** cùng mã tra cứu và tình trạng đơn.

Thông tin và nút chính cần vừa màn hình 360 px. Khi triển khai, vùng chạm của các thao tác chính tối thiểu 44 × 44 px, dấu focus rõ khi dùng bàn phím và nhãn chữ đi cùng màu trạng thái. [W3C về kích thước vùng chạm](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) · [W3C về focus](https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html) · [W3C về dùng màu](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html)

Lan và Minh dùng đường dẫn riêng trên bản demo để chạy ca mua vé, tranh ghế và hết hạn. Các ca thử và mã lượt nằm trong hướng dẫn nghiệm thu. [Đặc tả 005](spec.md)
