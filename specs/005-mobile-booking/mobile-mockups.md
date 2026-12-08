# 005 · Ba màn hình đặt vé trên điện thoại

![Ba màn hình của Workshop làm gốm gồm chọn giờ tham dự, giữ ghế A01 trong 02:48, và đơn đã xác nhận có một vé](mobile-mockups.png)

Phần đầu trang dùng tên **Đặt vé** xuyên suốt. Màu tím mận, nền sáng và kiểu nút tạo nhận diện chung. Ảnh minh họa nằm trong thẻ **Workshop làm gốm**. Một buổi hòa nhạc có thể dùng ảnh sân khấu, hội thảo có thể dùng ảnh diễn giả. Khi sự kiện thiếu ảnh, tên và giờ tham dự vẫn đủ để chọn. Tên, giờ và mã trong ảnh là dữ liệu minh họa.

## 1. Chọn sự kiện và giờ tham dự

Khách nhận ra sự kiện bằng tên. Trong bản demo, hai lượt thử cùng ngày có nhãn riêng **D04** và **D05**. Khách chọn lượt và tình huống, rồi chọn giờ tham dự. Khi đã thấy dấu chọn cạnh **19:00**, khách bấm **Xem ghế**.

## 2. Giữ ghế và thanh toán

Trước khi giữ, khách thấy số ghế, giá, tình trạng và giờ đã chọn. Nút lúc này là **Giữ ghế**. Khi hệ thống xác nhận, màn hình hiển thị **Bạn đang giữ ghế A01**, thời gian còn lại và nút **Thanh toán thử**.

Khi tranh ghế, trang báo **Ghế A01 vừa có người giữ. Chọn ghế khác.** Khách ở lại đúng giờ đã chọn. Nếu mất phản hồi, trang báo **Chưa xác nhận được bạn đã giữ ghế A01** và đưa nút **Kiểm tra đơn**. Khi hết hạn, khách thấy **Đơn hết hạn** và nút **Chọn lại ghế**.

## 3. Xác nhận và tìm lại vé

Kết quả có dòng **Thanh toán thử** và dòng **Đơn đặt vé**. Vé hiển thị tên sự kiện, ngày giờ, ghế và mã. Nút **Xem đơn của tôi** dẫn tới nơi khách có thể tìm lại đúng vé sau khi đăng nhập lại.

Nếu hết giờ giữ ghế mà lần thanh toán còn chờ, màn hình hiển thị **Chưa có kết quả thanh toán**, mã tra cứu và **Đơn hết hạn · 0 vé**. Nếu thanh toán đến sau hạn, dùng câu **Đã nhận thanh toán sau giờ giữ ghế** cùng mã tra cứu và tình trạng đơn.

Thông tin và nút chính cần vừa màn hình 360 px. Khi triển khai, vùng chạm của các thao tác chính tối thiểu 44 × 44 px, dấu focus rõ khi dùng bàn phím và nhãn chữ đi cùng màu trạng thái. [W3C về kích thước vùng chạm](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) · [W3C về focus](https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html) · [W3C về dùng màu](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html)

Các trạng thái, tiêu chí nghiệm thu và giả định nghiệp vụ nằm trong [đặc tả 005](spec.md).
