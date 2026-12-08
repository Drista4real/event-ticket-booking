# 005 · Từ trang chủ đến nhận vé trên điện thoại

![Sáu màn hình đặt vé gồm trang chủ, chọn ghế, đăng nhập, giữ ghế, xem vé và tra cứu đơn](mobile-mockups.png)

Phần đầu trang dùng tên **Đặt vé** xuyên suốt. Nền kem, kiểu chữ, đường viền và màu nút chính dùng chung cho cả sáu màn hình. Các thẻ sự kiện trong bản phác thảo dùng tên, ngày và giá minh họa. Khung màu ngay trên thẻ là bố cục khi sự kiện chưa có ảnh. Khi có công cụ cho nhà tổ chức, ảnh tải lên sẽ xuất hiện ở trang chủ và trang chi tiết.

## 1. Trang chủ

Mở web là thấy sự kiện sắp tới. Khách có thể mở một thẻ sự kiện hoặc bấm **Đăng nhập** ở góc trên. Thẻ cho biết tên, ngày và giá thấp nhất nếu đã có giá công bố. Khách nhận ra workshop, đêm nhạc và hội thảo từ chính tên sự kiện.

## 2. Chọn giờ và ghế

Khách xem được giờ, số ghế, giá và tình trạng trước khi đăng nhập. Dòng ngay trên nút **Giữ ghế** cho thấy ghế đang chọn và số tiền khách sẽ trả.

## 3. Đăng nhập

Nếu bấm **Giữ ghế** khi chưa đăng nhập, khách thấy tiêu đề **Đăng nhập để giữ ghế** cùng tên sự kiện, giờ và ghế đang chọn. Khách có thể quay lại chọn ghế. Đăng nhập xong, khách quay lại lựa chọn để xác nhận. Nếu ghế đã có người giữ, khách chọn ghế khác trong cùng suất. Nếu giá đổi, khách thấy giá mới trước khi xác nhận.

Nếu mở form từ trang chủ, tiêu đề là **Đăng nhập** và lối quay về dẫn tới **Trang chủ**. Cả hai trường hợp dùng nhãn **Email** và **Mật khẩu**, hỗ trợ điền tự động và có nút **Hiện** mật khẩu. Form báo **Đang đăng nhập…** trong lúc chờ. Nếu sai thông tin, khách thấy **Email hoặc mật khẩu chưa đúng.** Nếu mất mạng, trang báo **Không kết nối được. Thử lại.**

## 4. Giữ ghế và thanh toán

Khi hệ thống xác nhận giữ thành công, màn hình hiển thị **Bạn đang giữ ghế A01**, thời gian còn lại và nút **Thanh toán thử**.

Khi tranh ghế, trang báo **Ghế A01 vừa có người giữ. Chọn ghế khác.** Khách ở lại đúng giờ đã chọn. Nếu mất phản hồi, trang báo **Chưa xác nhận được bạn đã giữ ghế A01** và đưa nút **Kiểm tra đơn**. Khi hết hạn, khách thấy **Đơn hết hạn** và nút **Chọn lại ghế**.

## 5. Xác nhận và xem vé

Kết quả có dòng **Thanh toán thử** và dòng **Đơn đặt vé**. Vé hiển thị tên sự kiện, ngày giờ, ghế và mã. Nút **Xem đơn của tôi** dẫn tới nơi khách có thể tìm lại đúng vé sau khi đăng nhập lại.

Nếu hết giờ giữ ghế mà lần thanh toán còn chờ, màn hình hiển thị **Chưa có kết quả thanh toán**, mã tra cứu và **Đơn hết hạn · 0 vé**. Nếu thanh toán đến sau hạn, dùng câu **Đã nhận thanh toán sau giờ giữ ghế** cùng mã tra cứu và tình trạng đơn.

## 6. Đơn của tôi

Mỗi thẻ có tên sự kiện, ngày giờ, ghế và trạng thái nằm ở cùng vị trí. Khách tìm lại vé với nút **Xem vé** ở đơn đã xác nhận. Đơn hết hạn có **Xem đơn** để tra lại chi tiết và kết quả thanh toán.

Thông tin và nút chính cần vừa màn hình 360 px. Khi triển khai, vùng chạm của các thao tác chính tối thiểu 44 × 44 px, dấu focus rõ khi dùng bàn phím và nhãn chữ đi cùng màu trạng thái. [W3C về kích thước vùng chạm](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) · [W3C về focus](https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html) · [W3C về dùng màu](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html)

Lan và Minh dùng đường dẫn riêng trên bản demo để chạy ca mua vé, tranh ghế và hết hạn. Các ca thử và mã lượt nằm trong hướng dẫn nghiệm thu. [Đặc tả 005](spec.md)
