# Đặc tả 001 · Giữ ghế theo suất diễn

**Trạng thái:** Đã duyệt · **Ngày:** 28/11/2026  
**Cơ sở dữ liệu đã chọn:** PostgreSQL trên Supabase là nguồn dữ liệu chính cho trạng thái ghế và đơn.

## Mục tiêu và phạm vi

Linh muốn mua ghế A01 của suất 19:00. Khi giữ ghế thành công, Linh cần biết mình đang giữ ghế nào, cho suất nào và đến mấy giờ. Minh có thể nhìn thấy sơ đồ ghế cũ trên màn hình, nhưng chỉ một trong hai người có thể nhận được quyền mua A01 cho cùng suất diễn.

Phần triển khai đầu tiên tập trung vào **một ghế trong một yêu cầu** của khách hàng, cho một suất đang mở bán. Kết quả có thể kiểm tra độc lập gồm giữ ghế, tạo đơn, báo ghế đã có người giữ và cho đặt lại khi hết hạn. Các tiêu chí liên quan đến thanh toán mô phỏng và vé mô tả kết quả cần đạt khi tích hợp các phần đó. Đặt nhiều ghế trong một đơn và xử lý hoàn tiền chi tiết thuộc các đặc tả sau.

## Quy tắc nghiệp vụ

| Mã | Quy tắc |
|---|---|
| BR-01 | Ghế được nhận diện theo cả suất diễn và ghế tại địa điểm. A01 suất 19:00 và A01 suất 21:00 có thể thuộc hai khách khác nhau. Chỉ ghế thuộc suất đang mở bán mới có thể được giữ. |
| BR-02 | Khi giữ một ghế trống (`AVAILABLE`), hệ thống đồng thời tạo đơn `PENDING_PAYMENT` và chuyển ghế sang `HELD` cho đơn đó. Khách nhận thông tin đơn, suất diễn, ghế và hạn giữ. Nếu ghế đã có người giữ hoặc mua, khách nhận thông báo tương ứng và yêu cầu kết thúc với 0 đơn mới, 0 vé mới. |
| BR-03 | Mỗi ghế của một suất chỉ thuộc tối đa một lượt giữ còn hiệu lực hoặc một đơn đã xác nhận. Hai yêu cầu hợp lệ đồng thời tranh một ghế trống chỉ có đúng một yêu cầu thành công. |
| BR-04 | Thời hạn giữ tính từ lúc backend xác nhận giữ ghế. Với thời hạn 10 phút dùng trong ví dụ, lượt giữ lúc 18:00:00 có hiệu lực đến trước 18:10:00 theo đồng hồ backend. Từ đúng 18:10:00, đơn còn chờ chuyển sang `EXPIRED` và ghế có thể đặt lại. Quy tắc này áp dụng cả khi khách đã đóng trang. |
| BR-05 | Backend chỉ ghi nhận giao dịch `SUCCESS` sau khi xác minh kết quả thành công từ cổng thanh toán mô phỏng, mã giao dịch, đơn và số tiền. Chỉ khi đơn còn chờ, còn hạn và vẫn giữ đúng ghế thì hệ thống mới đồng thời xác nhận đơn (`CONFIRMED`) và bán ghế (`SOLD`). Sau đó hệ thống cấp đúng một vé cho ghế trong đơn. Gửi lại cùng kết quả thanh toán phải cho cùng kết quả nghiệp vụ. |
| BR-06 | Nếu backend xác minh được giao dịch thành công khi lượt giữ đã hết hạn, giao dịch được ghi nhận để đối soát. Đơn cũ vẫn `EXPIRED`, số vé của đơn cũ là 0. Quyền giữ hoặc mua ghế của khách tiếp theo được bảo toàn. |

## Tình huống và tiêu chí nghiệm thu

Mỗi tiêu chí là một phép thử độc lập. Ghế mặc định là A01 của suất 19:00 đang mở bán. Các mốc giờ bên dưới thuộc cùng ngày và theo đồng hồ backend.

### 1. Linh giữ ghế và nhận vé sau khi thanh toán

| Mã | Điều kiện và hành động | Kết quả cần quan sát |
|---|---|---|
| AC-01 | A01 đang trống. Linh đặt ghế lúc 18:00:00. | Linh có đúng một đơn `PENDING_PAYMENT`. A01 là `HELD` cho đơn đó đến hạn 18:10:00. Linh thấy đúng suất, ghế và hạn giữ. Số vé của đơn là 0. |
| AC-02 | A01 vẫn do đơn Linh giữ. Lúc 18:04 backend xác minh thanh toán thành công, đúng đơn và đủ tiền. | Giao dịch là `SUCCESS`, đơn là `CONFIRMED`, A01 là `SOLD`. Linh nhận đúng một vé ghi A01 của suất 19:00. |
| AC-03 | Đơn ở AC-02 đã được xác nhận. Cổng gửi lại kết quả cho cùng mã giao dịch. | Vẫn có đúng một giao dịch thành công mang mã đó và đúng một vé đã cấp cho A01 trong đơn. |

### 2. Lượt giữ hết hạn, kể cả khi khách đã đóng trang

| Mã | Điều kiện và hành động | Kết quả cần quan sát |
|---|---|---|
| AC-04 | Linh giữ A01 từ 18:00:00, đóng trang lúc 18:02 và chưa thanh toán. Kiểm tra lúc 18:09:59. | Đơn vẫn `PENDING_PAYMENT`, A01 vẫn `HELD` cho Linh. Số vé là 0. |
| AC-05 | Cùng điều kiện trên. Đến đúng 18:10:00, đơn vẫn chưa được xác nhận. | Đơn Linh là `EXPIRED`, số vé là 0. Nếu chưa ai đặt lại, A01 là `AVAILABLE`. Ngay từ mốc này, một yêu cầu mới hợp lệ của Minh có thể giữ A01. |
| AC-06 | Đơn Linh đã hết hạn và Minh đang giữ A01 bằng đơn mới. Lúc 18:11 backend xác minh giao dịch thành công cho đơn Linh. | Giao dịch Linh là `SUCCESS` và được đưa vào đối soát. Đơn Linh vẫn `EXPIRED`, có 0 vé. A01 vẫn `HELD` cho đơn Minh. |

### 3. Hai khách cùng chọn A01

| Mã | Điều kiện và hành động | Kết quả cần quan sát |
|---|---|---|
| AC-07 | A01 còn trống. Linh và Minh cùng gửi yêu cầu giữ A01 của suất 19:00. | Đúng một người nhận đơn `PENDING_PAYMENT` và hạn giữ. A01 là `HELD` cho đúng đơn đó. Người kia nhận thông báo ghế đang được giữ, có 0 đơn mới và 0 vé từ yêu cầu này. Cả hai thứ tự thắng đều hợp lệ. |
| AC-08 | Người giữ A01 đã được xác nhận đơn và nhận vé. Người kia thử đặt lại A01 của cùng suất. | Khách được báo ghế đã bán, có 0 đơn mới. A01 vẫn `SOLD` cho đơn ban đầu và chỉ có một vé cho A01 của suất 19:00. |
| AC-09 | A01 suất 19:00 đã bán. A01 suất 21:00 còn trống và suất đó đang mở bán. Khách đặt A01 suất 21:00. | Tạo được đơn `PENDING_PAYMENT` riêng cho suất 21:00. A01 suất 21:00 là `HELD` cho đơn mới. A01 suất 19:00 vẫn thuộc đơn đã mua. |

**Mốc nghiệm thu đầu tiên** gồm AC-01, AC-04, AC-05, AC-07, AC-08 và AC-09. Với AC-08 và AC-09 có thể chuẩn bị sẵn một ghế đã bán. AC-02, AC-03 và AC-06 được nghiệm thu khi tích hợp thanh toán và vé.

Nguồn nghiệp vụ: [Quy trình đặt vé sự kiện và ba tình huống minh họa với ghế A01](https://chatgpt.com/space/page_f70004418ee48191a5395e681261ac47).
