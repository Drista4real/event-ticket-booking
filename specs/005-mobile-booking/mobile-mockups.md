# 005 · Ba màn hình đặt vé trên điện thoại

![Ba bản phác thảo mobile gồm chọn suất diễn, A01 đã giữ và còn 02:48, và đơn đã xác nhận có một vé](mobile-mockups.png)

Ảnh sân khấu và tông tím mận tạo điểm nhấn ở bước chọn suất. Nền sáng, chữ tối và một nút chính ở cuối mỗi màn hình giúp tìm thao tác cần làm. Các nhãn trạng thái vẫn đọc được khi bỏ màu. Ảnh, tên sự kiện, nhãn D04/D05 và mã vé là dữ liệu minh họa.

## 1. Chọn sự kiện và suất

Khách nhận ra sự kiện bằng tên. Hai lượt demo cùng ngày có nhãn riêng **D04** và **D05**. Khi chọn D05, các tình huống **Mua vé**, **Tranh ghế** và **Hết hạn** thuộc lượt đó hiện bên dưới. Dấu chọn cho biết khách đang xem **Mua vé, suất 19:00**. Nút **Xem ghế suất 19:00** lặp lại giờ để khách kiểm tra trước khi đi tiếp.

## 2. Giữ ghế và thanh toán

Trước khi giữ, khách thấy số ghế, giá, tình trạng và suất đang chọn. Nút lúc này là **Giữ ghế**. Bản phác thảo minh họa trạng thái sau xác nhận. Khách nhìn thấy **Ghế A01 đã được giữ**, đồng hồ, giờ hết hạn và nút **Thanh toán mô phỏng**.

Khi ghế vừa được người khác giữ, thông báo nằm cạnh khu vực chọn ghế và khách ở lại đúng suất. Nếu chưa rõ kết quả do mất phản hồi, thao tác ưu tiên là **Kiểm tra đơn của tôi**. Khi hết hạn, khách thấy **Đơn hết hạn** và có thể quay về suất để xem ghế hiện tại.

## 3. Xác nhận và tìm lại vé

Kết quả dùng hai dòng **Thanh toán mô phỏng** và **Tình trạng đơn**. Vé hiển thị tên sự kiện, ngày giờ, ghế và mã. Nút **Mở Đơn/vé của tôi** dẫn tới nơi khách có thể tìm lại đúng vé sau khi đăng nhập lại.

Nếu đơn hết hạn khi lần thanh toán còn chờ, vị trí kết quả hiển thị **Chưa rõ kết quả thanh toán** và mã lần thử, bên dưới là **Đơn hết hạn · 0 vé**. Nếu đã thu tiền muộn, khách thấy tình trạng thu muộn và mã tra cứu, cùng thông tin đơn hết hạn và 0 vé.

Thông tin và nút chính cần vừa màn hình 360 px. Khi triển khai, vùng chạm của các thao tác chính tối thiểu 44 × 44 px, dấu focus rõ khi dùng bàn phím và nhãn chữ đi cùng màu trạng thái. [W3C về kích thước vùng chạm](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) · [W3C về focus](https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html) · [W3C về dùng màu](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html)

Các trạng thái, tiêu chí nghiệm thu và giả định nghiệp vụ nằm trong [đặc tả 005](spec.md).
