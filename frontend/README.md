# Web đặt vé sự kiện

Khách đăng nhập, chọn sự kiện và suất theo giờ Việt Nam, xem số ghế, giá và tình trạng, rồi giữ một ghế. Trang đơn hiển thị giá đã chốt và đếm ngược theo giờ backend, kết quả thanh toán và vé đã cấp. Khách dùng mục **Đơn/vé của tôi** để tìm lại các đơn của tài khoản sau khi đăng nhập lại.

## Chạy ở máy phát triển

Dùng Node.js 22 từ 22.12 hoặc Node.js 24 trở lên. Trong thư mục `frontend/` chạy:

```powershell
npm ci
Copy-Item .env.example .env.local
```

Điền URL project vào `VITE_SUPABASE_URL` và khóa publishable (hoặc anon) của cùng project vào `VITE_SUPABASE_PUBLISHABLE_KEY`. Hai giá trị này sẽ được đóng gói cho trình duyệt. Khởi động backend với bộ xác minh JWT tương ứng, sau đó chạy `npm run dev` và mở địa chỉ Vite in ra.

Vite chuyển tiếp `/api` đến `http://127.0.0.1:8080`. Nếu backend dùng cổng khác, đặt `$env:BACKEND_URL='http://127.0.0.1:8081'` trong shell trước khi chạy Vite. Khi triển khai bản build, cấu hình web server chuyển tiếp `/api` đến backend cùng origin.

## Đăng ký và khôi phục mật khẩu

Ứng dụng dùng Supabase Auth của cùng dự án với backend. Tài khoản mới là khách mua vé. Tên hiển thị được lưu trong `user_metadata.full_name`. Quyền tổ chức và quản trị vẫn do backend kiểm tra theo tài khoản được cấp.

1. Trong Supabase Authentication, bật Email và cho phép đăng ký. Bật Confirm email để yêu cầu xác nhận hộp thư. Nếu tắt, Supabase có thể trả phiên đăng nhập ngay sau khi đăng ký.
2. Đặt Site URL trỏ tới website và thêm URL gốc chính xác của từng môi trường vào [Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls), ví dụ `http://localhost:5173/` hoặc `http://127.0.0.1:5173/`. Dùng HTTPS cho website công khai. Các mẫu thư xác nhận và khôi phục cần dùng liên kết xác nhận của Supabase (`{{ .ConfirmationURL }}`). Cấu hình [SMTP](https://supabase.com/docs/guides/auth/auth-smtp) của dự án để gửi thư tới khách.
3. Thử `/#/register`, xác nhận email rồi đăng xuất. Tại `/#/forgot-password`, gửi yêu cầu và mở liên kết trong thư. Trang đặt mật khẩu chỉ cho phép cập nhật sau sự kiện [PASSWORD_RECOVERY](https://supabase.com/docs/reference/javascript/auth-resetpasswordforemail). Sau khi đổi thành công, phiên khôi phục được đóng. Kiểm tra đăng nhập bằng mật khẩu mới và thử lại liên kết đã dùng.
4. Muốn hiện nút Google, cấu hình nhà cung cấp Google trên Supabase, đặt `VITE_ENABLE_GOOGLE_AUTH=true` khi chạy Vite hoặc truyền build argument cùng tên khi dựng Docker. Mặc định nút này ẩn. Khi đăng nhập để giữ ghế, dùng email để giữ lựa chọn trong tab hiện tại.

Danh sách yêu thích lưu cục bộ theo trình duyệt và tài khoản. Danh mục được suy ra từ tiêu đề, bộ lọc thành phố dựa vào địa điểm công khai. Các suất hiển thị theo giờ Việt Nam.

## Tìm kiếm và tài khoản

Nhấn `/` để đưa con trỏ vào ô tìm sự kiện. Có thể nhập tên, địa điểm hoặc thể loại bằng tiếng Việt có dấu hoặc không dấu. Nhấn `Enter` để đến kết quả và `Esc` khi đang nhập để xóa từ khóa.

Trang web dùng giao diện sáng hoặc tối theo thiết bị cho đến khi người dùng chọn bằng nút mặt trời hoặc mặt trăng. Lựa chọn được lưu trên trình duyệt. Trong **Tài khoản**, người dùng cũng có thể đổi giao diện và đăng xuất.

Nhấn biểu tượng máy ảnh trên thẻ tài khoản để chọn ảnh JPG, PNG hoặc WebP tối đa 5 MB. Kéo ảnh, chạm vào điểm muốn đưa vào giữa hoặc dùng phím mũi tên khi khung ảnh có tiêu điểm. Thanh trượt cho phép phóng to từ 100% đến 400%. **Đặt lại** đưa ảnh về giữa ở mức 100%. Khi nhấn **Lưu ảnh**, trình duyệt chỉ gửi phần ảnh vuông 256 × 256 px đến [API ảnh đại diện V10](../backend/README.md#ảnh-đại-diện-v10). Khung tròn cho biết phần sẽ hiển thị trên hồ sơ.

## Kiểm tra

```powershell
npm run test:unit
npm run build
npx playwright install chromium
npm run test:e2e
```

Để dùng Edge hoặc Chrome đã cài, đặt `$env:PLAYWRIGHT_CHANNEL='msedge'` hoặc `'chrome'` rồi chạy `npm run test:e2e`. Playwright tự mở Vite trên cổng 4177. Smoke test dùng Supabase SDK thật với phản hồi Auth và danh mục giả lập, gồm đăng nhập sai/đúng, phục hồi sau tải lại, chọn suất, đăng xuất và 401.

Dữ liệu để demo phần chọn suất với backend thật nằm trong [hướng dẫn mốc 1](../specs/003-web-booking/quickstart.md).

Xem [cách thử Lan và Minh cùng giữ A01](../specs/003-web-booking/quickstart.md#mốc-2--hai-khách-cùng-chọn-a01) với hai phiên trình duyệt và backend thật.

Xem [cách bật và thử thanh toán mô phỏng](../specs/003-web-booking/quickstart.md#mốc-3--thanh-toán-mô-phỏng-và-nhận-vé) trên backend phát triển.

Xem [cách thử tìm lại vé và đổi tài khoản](../specs/003-web-booking/quickstart.md#mốc-4--tìm-lại-đơn-và-vé) trên cùng trình duyệt.
