# 003 · Kế hoạch đặt vé trên web

**Đã duyệt · 07/12/2026** · [Đặc tả đã duyệt](spec.md) · [Danh sách task](tasks.md)

Kết quả cần demo là Lan đi từ trang đăng nhập đến vé A01, đóng trình duyệt rồi tìm lại đúng vé. Minh có thể mở cùng suất bằng tài khoản khác để thử tranh ghế. Triển khai lần lượt năm mốc, mỗi mốc có thể duyệt qua PR riêng vào `develop`.

| Mốc | Backend | Frontend | Điều kiện kết thúc mốc |
|---|---|---|---|
| 1 · Đăng nhập và chọn suất | Bổ sung sự kiện, liên kết suất, API danh mục có xác thực và dữ liệu thử | Dựng web, đăng nhập từ trang đầu, chọn sự kiện và suất | Lan thấy đúng ngày giờ của hai suất. Sự kiện chưa có suất mở bán có thông báo riêng. |
| 2 · Chọn và giữ ghế | Đọc tồn ghế theo suất, giá chốt của đơn và thời gian máy chủ. Dùng lại giao dịch giữ ghế 001 | Danh sách số ghế, giá, tình trạng; mở đơn và hiển thị thời gian còn lại | Lan giữ A01 lúc 19:00. Minh chọn từ danh sách cũ thấy xung đột và chọn được ghế khác. A01 lúc 21:00 độc lập. |
| 3 · Thanh toán trên web | Nối thao tác trả thử với cổng mô phỏng và luồng xác minh 002 | Mở hoặc tiếp tục lần thử, hiển thị kết quả tiền, đơn và vé | Chạy được ca thành công, thử lại trong hạn và thu tiền muộn sau khi Minh giữ ghế. |
| 4 · Tìm lại vé | Danh sách đơn theo chủ, gồm đơn hết hạn, thông tin suất và ghế | Mục Đơn/vé của tôi, mở chi tiết, đăng xuất và đổi tài khoản | Lan đăng nhập lại tìm được vé từ trang đầu. Minh dùng cùng trình duyệt xem được 0 đơn của Lan. |
| 5 · Nghiệm thu | Hồi quy 001–002 và đối chiếu dữ liệu đã commit trên Supabase dev | Chạy kiểm thử trình duyệt với hai khách và kiểm tra trạng thái sau tải lại | Có kết quả AC-01–AC-10 và bằng chứng SC-01–SC-04; dọn dữ liệu của lần chạy. |

## Nền tảng và cấu trúc

Tiếp tục Spring Boot, Java 25, Flyway và PostgreSQL trên Supabase. Migration V4 bổ sung sự kiện và phải bảo đảm khách vẫn đọc được đơn của các suất cũ, kể cả khi suất chưa liên kết với sự kiện. Trong `backend/src/main/java/vn/eventbooking/`, chức năng đọc danh mục thuộc `catalog/`; thay đổi liên quan đến đơn và thanh toán đặt cùng `booking/` và `payment/`. Quyền giữ, xác nhận đơn và cấp vé đi qua các service của 001–002.

Repo dành `frontend/` cho React và TypeScript. Dùng Vite cho ứng dụng trình duyệt, Supabase Auth cho tài khoản có sẵn, Vitest và Testing Library cho component, Playwright cho hành trình nhiều tài khoản. Tách `frontend/src/auth/`, `catalog/`, `bookings/`, `payments/` và `api/` theo chức năng. Dùng proxy cùng origin cho đường dẫn API lúc phát triển. Môi trường demo chia sẻ thuộc chặng 4.

## Căn cứ và kiểm tra phạm vi

Hiến chương trong repo hiện là mẫu chưa phê duyệt. Trước và sau thiết kế, đối chiếu với đặc tả 003 và hợp đồng 001–002: một đơn giữ một ghế, giá VND và hạn do backend quyết định, mọi truy vấn cá nhân lấy chủ từ danh tính đăng nhập. Chỉ thêm phương thức đọc và cầu nối cho cổng mô phỏng ở môi trường dev/test. Bản đầu dùng danh sách ghế, dữ liệu sự kiện được chuẩn bị sẵn.

Xem [quyết định thiết kế](research.md), [mô hình dữ liệu](data-model.md), [hợp đồng web](contracts/web-booking.md) và [kịch bản nghiệm thu](quickstart.md).
