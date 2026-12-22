# 010 · Nghiệm thu

Dùng môi trường kiểm thử theo [README](../../README.md). Hai tài khoản thử Lan và Minh có quyền mua, suất tương lai có bảy ghế. Kiểm tra các ca sau bằng dữ liệu riêng.

1. Chọn hai giá khác nhau, bỏ chọn, chọn đủ 6, thử chọn ghế thứ 7, đổi giờ. Đăng nhập sau khi chọn, xem lại nhóm và xác nhận một lần. Kiểm tra bàn phím, giao diện sáng và tối, vùng chạm và không tràn.
2. Gửi yêu cầu theo [hợp đồng](contracts/holds.md). Đảo thứ tự khi tranh ghế giữa hai khách. Một đơn thắng, ghế riêng bên thua vẫn trống. Kiểm tra trường hợp giá đổi, trùng mã, sai suất và mất phản hồi.
3. Thanh toán đủ trong hạn cho 1, 2 và 6 ghế. Kiểm tổng, số ghế đã bán, mã vé riêng từng ghế, phát lại, tải lại, lịch sử và quyền chủ đơn. Thử thất bại rồi trả lại trong hạn. Thử thu sai và thu muộn.
4. Ở đúng hạn giữ lại một ghế bằng Minh. Kiểm ghế còn lại được giải phóng, đơn cũ có 0 vé và kết quả cũ không thay đổi lượt giữ mới. Thử dọn nền với đơn nhiều ghế.
5. Chạy `npm run test:unit`, `npm run build`, `npm run test:e2e` trong frontend. Chạy `.\mvnw.cmd test-compile` trong backend. GitHub Actions chạy `mvn verify` với PostgreSQL. Không khởi động Docker cục bộ.
6. Trước lần triển khai demo tiếp theo, tạm dừng ghi, sao lưu và kiểm tra V11, áp dụng Flyway V12 riêng vì profile demo tắt Flyway. Đối chiếu số đơn và mã vé cũ trước khi mở lại. Không chạy ứng dụng cũ trên dữ liệu đã có đơn nhiều ghế.
## Kết quả cục bộ

Ngày 23/12/2026 theo giờ Việt Nam, 83 kiểm thử Vitest, build và 43 kiểm thử Playwright đạt. Ca đăng xuất trong OrganizerArea có lúc hết thời gian chờ vì màn hình tài khoản đang tải. Bộ kiểm thử nạp trước mô-đun tài khoản thật và giữ nguyên điều kiện kiểm tra đăng xuất. Đã chạy lại đủ 83 ca đạt. Backend biên dịch và 6 kiểm thử MockGatewayTest đạt.

Đã xem ảnh Chromium ở 360, 390, 768 và 1440 px cho chọn ghế, đăng nhập, đơn chờ, mở giá từng ghế, vé và lịch sử. Dữ liệu mô phỏng có ba ghế giá 150.000 đ và ba ghế giá 180.000 đ. Tổng 990.000 đ, chỉ một yêu cầu giữ, một lần trả tiền và sáu vé trên một đơn. Phần giá từng ghế thu gọn mặc định để khách thấy nút thanh toán ngay trên điện thoại.

## Kiểm thử tích hợp trên PR

[Lượt CI đầu](https://github.com/Drista4real/event-ticket-booking/actions/runs/51117639688) chạy thành công cả 6 ca MultiSeatBookingTest với PostgreSQL, gồm nhóm 2 và 6 ghế, thu lặp, thử lại, nhóm giao nhau, hết hạn, nhận tiền muộn và kiểm tra yêu cầu sai. Hai ca nâng cấp cũ phát hiện vấn đề. Đã tách kiểm tra dừng bán khỏi danh sách và biên nhận để vẫn đọc được vé trên V7, đồng thời cập nhật mốc kiểm tra Flyway từ V11 lên V12. Các kiểm tra đối chiếu vé cũ vẫn được giữ. [Kết quả kiểm tra trên commit mới nhất của PR #76](https://github.com/Drista4real/event-ticket-booking/pull/76/checks) bao gồm các ca này.

Mục **Vé sắp tới** trong tài khoản hiển thị A01–A06 và mở được đủ sáu vé. Đã kiểm tra thêm màn hình chọn ghế và tài khoản ở giao diện tối tại 390, 768 và 1440 px.
