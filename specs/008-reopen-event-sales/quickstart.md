# 008 · Phiếu nghiệm thu mở bán lại

Dùng sau khi triển khai từng mốc. Các kết quả dưới đây là điều kiện cần đạt. [Đặc tả](spec.md) · [Các task](tasks.md)

## Kiểm thử cục bộ

Chuẩn bị JDK 25, Docker đang chạy cho Testcontainers, Node 24 và trình duyệt Playwright. Từ gốc repo chạy bằng PowerShell.

```powershell
Push-Location backend
.\mvnw.cmd verify
Pop-Location

Push-Location frontend
npm ci
npm run test:unit
npm run build
npx playwright install chromium
npm run test:e2e
Pop-Location
```

Dùng PostgreSQL thật qua Testcontainers và đồng hồ kiểm thử cho mốc đúng giờ. Dùng hai kết nối cùng điểm đồng bộ có timeout cho tranh chấp. Playwright cục bộ dùng dữ liệu trình duyệt mô phỏng theo bộ hiện có. Ca dev đi qua web, backend và Supabase Auth thật.

## Ma trận nghiệm thu

Chuẩn bị hai workshop trùng tên của Mai và An có UUID khác nhau. Cả hai đã dừng. Theo đồng hồ kiểm thử 18:30, Mai có 17:00 đã qua, 19:00 còn mở và 21:00 đóng riêng. Mỗi ca dùng sự kiện hoặc trạng thái ban đầu độc lập. Với dev, đặt lịch tương đối so với lúc chạy, hiển thị theo giờ Việt Nam.

| Ca | Cách thử và điều kiện đạt | Nơi kiểm |
|---|---|---|
| AC-01 | Admin đối chiếu mã Mai, xem trước đúng suất 19:00, xác nhận và mở lại trang chủ, ảnh, link sự kiện và link ghế cũ. Mai xuất hiện một lần, chỉ 19:00 giữ được ghế. An vẫn ẩn, link của An bị chặn. | API, web, dev |
| AC-02 | Hủy, gửi lý do rỗng hoặc trắng. Thử với phiên trống, Lan và Mai qua trang lẫn lời gọi trực tiếp. Mỗi lần có 0 quyết định mới. | API, web, dev |
| AC-03 | Xem trước lúc 18:59 rồi cho xác nhận đúng 19:00 khi đó là suất cuối. Thử riêng mọi suất đóng. Sự kiện tiếp tục ẩn, có 0 lần mở và thấy lý do. | Đồng hồ cố định, Vitest. Ca mọi suất đóng kiểm thêm trên dev |
| AC-04 | Lan giữ A01 giá 150.000 đ, dừng và mở khi còn hạn. Minh bị chặn. Xác minh tiền trước hạn cho đúng 1 vé. Kiểm thêm mã vé mua từ trước vẫn tra được. | PostgreSQL, web, dev |
| AC-05 | Cho đơn Lan hết hạn khi dừng. Minh giữ trước khi mở được 0 đơn, sau khi mở được 1 đơn. Khoản thu muộn của Lan đi đối soát, Lan có 0 vé và Minh vẫn giữ A01. | PostgreSQL, web, dev |
| AC-06 | Lần 1 cho giữ ghế lấy khóa trước, lần 2 cho lệnh mở lấy khóa trước. Chứng minh giao dịch còn lại đang đợi rồi thả khóa. Số đơn Minh tương ứng là 0 và 1, các giao dịch kết thúc trong timeout. | Hai kết nối PostgreSQL cục bộ |
| AC-07 | Bắt đầu với STOP từ V7, thử hai admin cùng mở với lý do khác nhau và phát lại khi mất phản hồi. Đăng nhập lại, đối chiếu đúng 2 dòng, đúng người và lý do thắng. | Migration, giao dịch thật, web, dev |
| AC-08 | Dừng lần 2, phát lại lệnh mở gắn với lần dừng đầu. Lịch sử vẫn 3 dòng. Tải lại và mở có xác nhận mới. Đọc lại thấy STOP, REOPEN, STOP, REOPEN theo đúng mã sự kiện. | API, web, dev |

Kiểm riêng suất đủ điều kiện nhưng toàn ghế đã bán và suất toàn ghế còn hạn giữ. Cả hai mở lại được. Đối chiếu ba số trống/đang giữ/đã bán của mỗi suất trước và sau tại cùng thời điểm nghiệp vụ. So lại một vé ngoài lượt thử, một sự kiện không có lịch sử và phạm vi danh mục demo.

## Nâng cấp và nghiệm thu Supabase dev

1. Xác nhận đúng project dev ở JDBC, issuer và web. Chuẩn bị UUID theo lượt cho hai admin, hai người tổ chức và Lan/Minh. Ghi bản V7, số quyết định, nguyên văn một quyết định cũ và mã vé đối chứng. Ghi riêng quyền tạm được cấp cho lượt thử. Dùng tài khoản migration tách khỏi role chạy ứng dụng.
2. Kiểm thử đường nâng từ V7 có dữ liệu trên bản sao trước. Khi nâng dev, lưu bản phục hồi có thể kiểm tra, tạm ngưng truy cập và dừng backend V7. Áp dụng V8 bằng Flyway, chạy validate. Đối chiếu mọi dòng dừng cũ với STOP số 1, kiểm quyền bằng chính role runtime và xác nhận role trình duyệt không đọc được nhật ký. Khi còn lỗi, giữ môi trường trong bảo trì, sửa trước khi mở lại hoặc phục hồi bản V7 cùng dữ liệu trước nâng.
3. Khởi động web và backend 008 với cấu hình dev và thanh toán mô phỏng theo [hướng dẫn tích hợp 007](../007-admin-events/quickstart.md). Dùng phiên trình duyệt riêng cho các vai trò. Chạy các ca dev trong bảng trên. Dùng thời hạn thực trả về trên đơn cho Lan, ghi rõ ca biên thời gian hoặc tranh chấp nào đã đo ở PostgreSQL cục bộ.
4. Ghi SHA, môi trường, AC/SC, mã sự kiện/suất/đơn thử, số quyết định và số vé mong đợi/thực tế. Dọn bằng quyền vận hành theo đúng danh sách UUID của lượt, rút quyền tạm và đối chiếu dữ liệu còn lại với vé ngoài lượt. Ghi kết quả ở đây khi thực hiện T024.
