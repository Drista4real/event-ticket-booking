# Nghiệm thu 011

1. Với Java 25 và Node theo package.json, trong backend chạy `.\mvnw.cmd test-compile`. Đẩy PR để CI chạy `mvn verify` với PostgreSQL. Trong frontend chạy `npm ci`, `npm run test:unit`, `npm run build` và `npm run test:e2e`.
2. Dùng tài khoản nhà tổ chức có sự kiện đã xuất bản, một quản trị viên và khách có đơn sáu ghế đã thanh toán. Đặt suất trong hai giờ tới. Khách mở Đơn của tôi, chọn vé và mở từng QR. Kiểm tra sáu mã khác nhau, thử lại sau tải lại và bằng khách khác.
3. Trên HTTPS hoặc localhost, vào sự kiện, chọn Check-in, chọn suất và quét QR. Dùng hai cửa quét cùng mã, nhập lại bằng tay và thử vé kế tiếp. Đối chiếu [hợp đồng](contracts/check-in.md). Thử sai suất, mất mạng và từ chối camera. Đối chiếu hai biên giờ bằng đồng hồ kiểm thử.
4. Trước khi lên demo chạy Flyway V13 riêng. Tài khoản runtime cần SELECT(entry_code) trên booking_app.tickets và SELECT, INSERT trên booking_app.ticket_check_ins. Không cấp quyền cho trình duyệt. Không dùng vé khách thật để nghiệm thu.

## Kiểm tra lặp lại

- Trong frontend, đặt biến môi trường `BOOKING_QR_SCREENSHOTS` thành thư mục ảnh cục bộ rồi chạy `npm run test:e2e -- check-in.spec.ts`. Các ảnh gồm vé, cửa kiểm, kết quả được vào, vé lặp, vé đã dùng và hai lối vào theo vai trò ở 390, 768, 1440 px. Trang vé và cửa kiểm có thêm giao diện tối.
- Bài Playwright dùng dữ liệu thử và camera mô phỏng bằng video từ chính SVG trên vé. Bộ đọc giải mã ảnh thật, xác nhận dừng luồng sau khi đọc và thử nhập tay khi bị từ chối quyền. Khi nghiệm thu thiết bị cần thử thêm camera vật lý trên HTTPS.
- AdmissionTest dùng PostgreSQL để mua sáu vé, kiểm hai tài khoản tại cửa, ranh giới thời gian, quyền nhà tổ chức, quyền quản trị với sự kiện mẫu, sai suất và hai yêu cầu đồng thời. EventSalesDecisionSchemaTest kiểm vé cũ giữ nguyên ID sau khi nâng cấp và tách quyền trình duyệt. Xem kết quả CI trên commit mới nhất của PR 011.
