# Nghiệm thu 011

1. Với Java 25 và Node theo package.json, trong backend chạy `.\mvnw.cmd test-compile`. Đẩy PR để CI chạy `mvn verify` với PostgreSQL. Trong frontend chạy `npm ci`, `npm run test:unit`, `npm run build` và `npm run test:e2e`.
2. Dùng tài khoản nhà tổ chức có sự kiện đã xuất bản, một quản trị viên và khách có đơn sáu ghế đã thanh toán. Đặt suất trong hai giờ tới. Khách mở Đơn của tôi, chọn vé và mở từng QR. Kiểm tra sáu mã khác nhau, thử lại sau tải lại và bằng khách khác.
3. Trên HTTPS hoặc localhost, vào sự kiện, chọn Check-in, chọn suất và quét QR. Dùng hai cửa quét cùng mã, nhập lại bằng tay và thử vé kế tiếp. Đối chiếu [hợp đồng](contracts/check-in.md). Thử sai suất, mất mạng và từ chối camera. Đối chiếu hai biên giờ bằng đồng hồ kiểm thử.
4. Trước khi lên demo chạy Flyway V13 riêng. Tài khoản runtime cần SELECT(entry_code) trên booking_app.tickets và SELECT, INSERT trên booking_app.ticket_check_ins. Không cấp quyền cho trình duyệt. Không dùng vé khách thật để nghiệm thu.
