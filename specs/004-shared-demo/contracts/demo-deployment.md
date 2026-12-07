# 004 · Hợp đồng triển khai và kiểm thử

## URL và quyền truy cập

| Bề mặt | Quy tắc |
|---|---|
| `https://<dịch-vụ>.onrender.com/` và đường dẫn `/#/bookings/...` | Một origin cho web/API. Khách chưa đăng nhập xem được trang đăng nhập, tệp tĩnh đã định danh và phần kiểm tra sức khỏe tối thiểu. URL sâu mở lại được sau tải lại, rồi kiểm tra quyền qua API. |
| `GET /healthz` | Probe công khai trong profile demo. Trả 200 khi ứng dụng sẵn sàng nhận yêu cầu. Body chỉ báo trạng thái tối thiểu, giữ thông tin database và cấu hình ở phía vận hành. Smoke đăng nhập và đọc danh mục kiểm riêng kết nối Auth/PostgreSQL. |
| Danh mục, giữ ghế, lịch sử và thanh toán `/api/v1` | Dùng [hợp đồng 003](../../003-web-booking/contracts/web-booking.md). API yêu cầu JWT Supabase demo, kiểm issuer, chữ ký, audience và chủ đơn. JWT thiếu/sai trả 401. Truy cập đơn hoặc lần thanh toán của người khác trả 404. |
| `POST /api/v1/bookings/{bookingId}/payments/{attemptId}/simulate` | Bật trong profile demo riêng với bí mật ký phía server, và chỉ chủ đơn thực hiện được. Demo mô phỏng kết quả thành công qua luồng đã xác minh. Gửi lại cùng lần thử giữ đúng kết quả đã ghi và đúng 1 vé. |
| `POST /api/v1/payment-gateway/results` | Endpoint callback bên ngoài chỉ dùng cho các môi trường kiểm thử đã có của 002–003. Profile demo công khai sẽ trả 404 cho đường dẫn này. Hồi quy thu muộn dùng môi trường riêng có đồng hồ thử, callback có chữ ký và dữ liệu độc lập. |

## Các nhóm cấu hình dự kiến

| Nơi dùng | Cấu hình | Kiểm trước khi dùng |
|---|---|---|
| Vite build | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_ENABLE_MOCK_CHECKOUT=true` | URL và khóa publishable thuộc Supabase demo. Dockerfile chỉ khai báo build args cho đúng ba biến này. Build demo thiếu cấu hình công khai phải báo lỗi. |
| Render runtime | `PORT`, `SPRING_PROFILES_ACTIVE=demo`, `DB_POOL_SIZE`, `BOOKING_JWT_ISSUER`, `BOOKING_JWT_JWKS_URI` | Bind `0.0.0.0:$PORT`, issuer/JWKS từ project demo và audience `authenticated`. Giá trị giữ ghế 3 phút và lịch quét tắt thuộc profile demo. |
| Render runtime | `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME`, `SPRING_DATASOURCE_PASSWORD`, `BOOKING_MOCK_GATEWAY_SECRET` | JDBC Session pooler 5432 với `sslmode=verify-full` và `sslrootcert` trỏ tới CA Supabase trong image. User chạy ứng dụng có quyền nghiệp vụ, giới hạn khỏi tạo/sửa schema. Mật khẩu và bí mật chỉ dùng ở runtime, không xuất hiện trong checkout, bundle, log hoặc báo cáo. |
| Phiên vận hành | `SPRING_FLYWAY_ENABLED=true`, JDBC/Flyway đủ quyền và cấu hình của đúng project demo, manifest theo run | Flyway chạy từ image đã duyệt ở lượt riêng trước khi deploy. Profile demo mặc định tắt Flyway khi chạy trên Render. Không dùng mật khẩu migration trong Render. |
| Shell chạy Playwright | `BOOKING_WEB_BASE_URL`, `BOOKING_WEB_LAN_EMAIL`, `BOOKING_WEB_LAN_PASSWORD`, `BOOKING_WEB_MINH_EMAIL`, `BOOKING_WEB_MINH_PASSWORD`, `BOOKING_DEMO_MANIFEST_PATH` | URL dùng đúng HTTPS Render, tên sự kiện lấy từ manifest. Cấp bí mật trực tiếp cho tiến trình. Vô hiệu hóa hoặc lược bỏ trace và ảnh ở bước nhập mật khẩu trước khi chia sẻ bằng chứng. |

## Giao diện chuẩn bị dữ liệu

Công cụ ở `scripts/demo/Invoke-DemoData.ps1`, gọi `psql` bên ngoài ứng dụng. Phiên vận hành chọn project cho phép qua `BOOKING_DEMO_PROJECT_REF` và dùng `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD`, `PGSSLMODE=verify-full` và `PGSSLROOTCERT` cho kết nối.

| Chế độ | Đầu vào | Kết quả |
|---|---|---|
| `Seed` | `-ProjectRef`, `-ManifestPath`. Dùng file mới cùng `-LanUserId` và `-MinhUserId` để sinh run và ghi ID trước giao dịch. | In nhãn và ba tên sự kiện để tìm trên web. Nếu chạy lại cùng manifest, xác nhận dữ liệu đã có và giữ lại trạng thái đơn/ghế. |
| `Verify` | Cùng project ref và manifest | In số đơn theo ca, vai chủ ghế, số chứng từ, số vé và các mã cần đối chiếu. Dữ liệu ngoài manifest phục vụ đối chứng được kiểm riêng bằng truy vấn chỉ đọc. |
| `Cleanup` | Cùng project ref và manifest, mặc định xem trước. Thêm `-Apply` sau khi xác nhận preview của lượt cần dọn. | Preview có kết quả JSON trong giao dịch chỉ đọc. Apply dọn theo ID và quan hệ khóa ngoại của fixture đó trong một giao dịch. Kiểm số hàng còn lại và ghi đối chứng ngoài fixture. |

Từ chối thao tác khi manifest thuộc project khác, project bằng dev đã dùng cho 003, TLS thiếu xác minh, hoặc danh sách ID không khớp quan hệ fixture. Mọi bước chuẩn bị diễn ra trước buổi thử hoặc giữa hai lượt. Lan và Minh dùng giao diện khách cho ba ca chính.
