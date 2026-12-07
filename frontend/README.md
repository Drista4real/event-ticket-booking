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
