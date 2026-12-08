# 005 · Các quyết định kỹ thuật

## Danh mục công khai và đường dẫn thử

**Quyết định.** Thêm namespace GET chỉ đọc `/api/v1/catalog`. Kiểm tra phạm vi sự kiện qua quan hệ sự kiện–suất tại từng truy vấn. Mặc định dữ liệu cũ là nội bộ. Nhận diện các sự kiện nghiệm thu 004 để phục vụ qua đường dẫn riêng trên bản demo, có đăng nhập. Dùng API đang có cho bên gọi cũ.

**Căn cứ.** `EventCatalogController` hiện trả mọi sự kiện ở danh sách có xác thực. `SessionSeatsController` nhận ID suất trực tiếp và tính trạng thái giữ đã hết hạn từ đồng hồ máy chủ. Mở danh mục cũ cho khách vãng lai sẽ lộ dữ liệu thử hoặc suất không thuộc danh mục công khai. Lọc ở trình duyệt chỉ thay đổi phần hiển thị. Tái sử dụng phép chiếu trạng thái/giá hiện tại ở cả hai luồng và áp phạm vi ở truy vấn.

## Ảnh, giá và ngày hiển thị

**Quyết định.** Tạo dữ liệu công khai kiểm thử bằng seed riêng có ID xác định và ngày tương lai, gồm workshop, đêm nhạc, hội thảo. Giữ ảnh tùy chọn. Ngày trên thẻ là ngày của suất tương lai gần nhất. Giá “Từ” là giá niêm yết thấp nhất của ghế trong các suất tương lai đang mở bán. Khi thiếu giá, giao diện bỏ dòng giá. Khi thiếu ảnh hoặc ảnh tải lỗi, dùng thẻ chữ trong bản đã duyệt.

**Căn cứ.** V4 có tên sự kiện và quan hệ với suất. Giá gốc nằm ở tồn ghế. Tổng hợp một lần cho danh sách giúp tránh tải ghế của từng sự kiện trước khi khách chọn. Tách seed khỏi migration để Flyway có thể chạy trên database hiện có mà không đưa dữ liệu mẫu vào danh mục.

## Đăng nhập, tiếp tục giữ ghế và giá đổi

**Quyết định.** Dùng router hash và Supabase Auth hiện có. Lưu lựa chọn đang chờ trong bộ nhớ của tab bằng ID sự kiện, suất, ghế và giá đã xem. Sau đăng nhập, đọc mới tồn ghế rồi yêu cầu khách xác nhận bằng một lần bấm nữa. Chỉ sau phản hồi giữ thành công mới mở đơn và đồng hồ. Tách trạng thái riêng theo tài khoản khi hết phiên, đăng xuất hoặc đổi người dùng.

**Căn cứ.** `App.tsx` hiện chỉ dựng khu vực đặt vé khi có phiên. `Seats.tsx` giữ ghế qua POST và khôi phục bằng tra đơn cùng suất và ghế. Tự gửi POST sau đăng nhập khiến khách có thể vô tình giữ ghế trước khi thấy giá hoặc tình trạng mới. Với khách 005, gửi giá đã thấy để máy chủ đối chiếu dưới khóa hiện tại, xử lý cả khoảng thời gian giữa lúc đọc và lúc bấm.

## Giao diện và triển khai

**Quyết định.** Dùng React, TypeScript và CSS sẵn có cho sáu màn hình. Chia sẻ kiểu nút, input, thẻ, nhãn trạng thái và focus. Giữ form email/mật khẩu, auto-fill, điều khiển hiện mật khẩu và nhãn lỗi theo [hướng dẫn form](https://web.dev/articles/sign-in-form-best-practices). Đặt [tiêu chí focus](https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html) và vùng chạm theo đặc tả.

**Căn cứ.** Bản phác thảo đủ cho việc dùng chung các thành phần nhỏ trong repo. Flow Vite/Spring Boot cùng origin, Supabase Auth/PostgreSQL, Playwright và Docker Render đã chạy ở 003–004. Kiểm trên môi trường cục bộ trước, rồi dùng Supabase dev và URL demo cho nghiệm thu các mốc cuối theo SHA tương ứng.
