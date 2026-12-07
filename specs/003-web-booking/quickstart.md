# 003 · Kịch bản kiểm thử sau triển khai

Chuẩn bị hai tài khoản thử và hai ngữ cảnh trình duyệt độc lập. Đồng hồ kiểm thử điều khiển được trong backend test để chạm đúng hạn. Lượt Supabase dev dùng một backend thử riêng, tắt lịch quét nền của tiến trình thử, seed theo ID của lượt chạy và dọn theo quan hệ phụ thuộc. Dùng proxy web cùng origin và bí mật cổng ở phía backend.

| Kịch bản | Kiểm tra trên web và đối chiếu sau thao tác |
|---|---|
| SC-01 · AC-01, 02, 05, 09 | Đăng nhập từ đầu, chọn sự kiện, suất và A01, trả đủ rồi tải lại. Đóng trình duyệt, đăng nhập lại từ trang đầu và tìm vé bằng tên sự kiện, giờ và số ghế. Đếm đúng 1 vé, 1 chứng từ áp dụng và chủ ghế khớp. |
| SC-02 · AC-02, 03, 04 | Minh mở danh sách trước khi Lan giữ. Minh chọn A01 rồi thấy ghế đã bận, có thể giữ A02. Trước khi chọn lại, yêu cầu thất bại tạo 0 đơn. A01 suất còn lại vẫn trống. Kiểm riêng sự kiện chưa mở bán và suất đã kín. |
| SC-03 · AC-06, 07, 08 | Thử FAILED rồi trả lại trước hạn cũ; PENDING rồi tải lại, mất mạng và kết nối lại. Đúng hạn thấy EXPIRED, mã lần thử và 0 vé. Minh giữ lại ghế; gửi kết quả thu muộn, Lan thấy SUCCESS, đối soát, 0 vé; chủ ghế vẫn là Minh. |
| SC-04 · AC-09, 10 | Lan đăng xuất, Minh dùng lại trình duyệt, thử Back và mở đường dẫn của Lan. Danh sách và trang chi tiết không hiện dữ liệu Lan. Cho JWT hết hạn, đăng nhập lại và tìm đơn từ đầu. Thử thêm tài khoản chưa có đơn. |

Các lệnh dự kiến sau khi hoàn thành task: trong `backend/` chạy `.\mvnw.cmd '-Dtest.postgres.image=postgres:17.12-alpine' clean verify`; trong `frontend/` chạy `npm ci`, `npm run test:unit`, `npm run build` và `npm run test:e2e`. Chạy lại T018 cho hồi quy 002. Ghi môi trường, mã commit, kết quả từng SC, số đơn/vé và kết quả dọn trước khi duyệt chặng 3. Tài liệu này là kịch bản dự kiến.

## Mốc 1 · Chạy web với backend thật

1. Khởi động backend với PostgreSQL phát triển và cấu hình JWT của project Supabase dành cho khách thử. Flyway áp dụng V4 khi khởi động. [Hướng dẫn backend](../../backend/README.md)
2. Khi dùng database thử trống, có thể thêm một sự kiện có hai suất ngày mai và một sự kiện chưa mở bán bằng đoạn SQL dưới đây. Chạy một lần cho mỗi bộ dữ liệu mẫu. Dữ liệu này phục vụ demo danh mục tại mốc 1.
3. Khởi động Vite, đăng nhập bằng tài khoản khách có sẵn và chọn sự kiện. Với bộ mẫu, chọn được 19:00 hoặc 21:00 theo giờ Việt Nam. Chọn sự kiện còn lại để kiểm tra trạng thái chưa mở bán. [Hướng dẫn frontend](../../frontend/README.md)

```sql
WITH concert AS (
    INSERT INTO booking_app.events (id, name)
    VALUES (gen_random_uuid(), 'Đêm nhạc mùa hạ')
    RETURNING id
), tomorrow AS (
    SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + 1 AS day
)
INSERT INTO booking_app.event_sessions (id, event_id, starts_at, sale_status)
SELECT gen_random_uuid(), concert.id,
       (tomorrow.day + slot.local_time) AT TIME ZONE 'Asia/Ho_Chi_Minh', 'OPEN'
FROM concert CROSS JOIN tomorrow CROSS JOIN (VALUES (TIME '19:00'), (TIME '21:00')) AS slot(local_time);

INSERT INTO booking_app.events (id, name) VALUES (gen_random_uuid(), 'Chương trình sắp mở bán');
```

### Bằng chứng mốc 1

Trên PostgreSQL 17.12 cục bộ, một lần chạy qua hai bản Spring Boot đã tạo đơn A01 bằng API của bản V3, nâng cùng database lên V4 rồi đọc lại mã đơn cũ qua HTTP. Chủ đơn nhận 200 với đúng A01 và trạng thái PENDING_PAYMENT. Bài hồi quy tự động còn kiểm tra đơn đã xác nhận trước V4.

Trên Edge, trình duyệt đã đăng nhập với nhà cung cấp Auth thử cục bộ, gọi Vite proxy và backend thật, chọn được hai suất theo giờ Việt Nam, chọn sự kiện chưa mở bán, tải lại phiên rồi đăng xuất. Hai bài kiểm tra dùng database Docker riêng cho lượt chạy. Migration trên Supabase dev thuộc bước nghiệm thu môi trường ở mốc 5.
