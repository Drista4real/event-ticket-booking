# 007 · Hướng dẫn nghiệm thu quản trị sự kiện

Đây là phiếu kiểm cho các mốc triển khai. Ghi kết quả thực tế của từng môi trường khi có bản chạy được. [Đặc tả](spec.md) · [Hợp đồng API](contracts/admin-events.md) · [Task](tasks.md)

## Chuẩn bị trên máy

Dùng Java 25, Docker cho PostgreSQL Testcontainers, Node 24 và Chromium hoặc Edge. Chạy từ gốc repo với PowerShell sau khi triển khai mốc tương ứng.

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

Maven kiểm giao dịch và đồng hồ trên PostgreSQL. Playwright mặc định chạy Vite với phản hồi Auth/API thử. Để kiểm URL `/admin` của bản đóng gói, dùng kiểm thử Spring với cấu hình phục vụ web của bản demo. Kiểm cả trường hợp mở thẳng và tải lại trang.

## Bộ dữ liệu

- Chuẩn bị hai admin có UUID riêng cho ca đồng thời, Mai và An có quyền tổ chức, Lan và Minh có tài khoản khách. Mỗi vai trò dùng một ngữ cảnh trình duyệt riêng, trừ ca cố ý đổi tài khoản. Giữ một cửa sổ chưa đăng nhập.
- Mai và An cùng xuất bản **Workshop in tranh nổi**. Ghi hai mã sự kiện khác nhau. Mai có hai suất tương lai lúc 19:00 (20 ghế, 150.000 đ) và 21:00 (12 ghế). An có ít nhất một suất lúc 19:00 với A01 trống. Chuẩn bị thêm sự kiện `PUBLIC` cũ thiếu chủ, một bản nháp, dữ liệu demo riêng, sự kiện nội bộ và mã đơn/vé đã cấp từ V6.
- Dùng bộ dữ liệu mới cho từng ca có ngừng bán hoặc mua vé. Ghi các UUID vào danh sách của lượt thử. Với AC-02, chuẩn bị A02 đã bán và A01 đang giữ tại 19:00. Với AC-07 và AC-08, dùng các đơn độc lập có hạn mẫu **18:43:00** theo đồng hồ kiểm thử.

## Tiêu chí kiểm từng ca

| Ca | Thao tác và kết quả đối chiếu | Chỗ kiểm chính |
|---|---|---|
| AC-01 | Tìm theo tên thấy cả hai workshop. Dán mã đầy đủ của Mai chỉ còn một dòng, mở đúng người và giờ. Mã lạ cho danh sách rỗng. Sự kiện công khai thiếu chủ có nhãn riêng. Bản nháp, dữ liệu nội bộ và demo riêng nằm ngoài kết quả. | API, Vitest, dev |
| AC-02 | Mở số liệu của Mai rồi làm mới ngay khi A01 hết hạn. Theo thứ tự trống / giữ / bán, 19:00 từ **18/1/1** sang **19/0/1**, 21:00 luôn **12/0/0**. Kiểm cả khi tác vụ dọn nền chưa chạy. | Đồng hồ kiểm thử, UI |
| AC-03 | Mở thẳng `/admin` khi chưa đăng nhập. Thử danh sách, chi tiết/lịch sử và gửi ngừng bán bằng tài khoản Lan, Mai hoặc phiên hết hạn. Đổi từ admin sang Lan rồi bấm Back trong lúc phản hồi cũ về chậm. Ghi 401/403, 0 quyết định và 0 bản ghi quản trị hiển thị cho khách. | MockMvc, Playwright, dev |
| AC-04 | Trên bước xác nhận thấy tên, mã đúng và số suất. Hủy rồi thử xác nhận với lý do trống, toàn khoảng trắng, kể cả bằng API. Workshop vẫn thấy trên trang chủ, cả hai suất còn bán, lịch sử rỗng. | API, Vitest, dev |
| AC-05 | Mở sẵn A01 cho Minh. Admin dừng workshop Mai. Thử qua trang đang mở, URL cũ của sự kiện, hai suất và luồng đăng nhập lại để giữ. Trang chủ loại đúng Mai. Các yêu cầu giữ bị từ chối và tạo 0 đơn. Mai sửa mô tả, thay ảnh, bấm xuất bản lại. Minh vẫn chỉ giữ được A01 ở workshop An. | PostgreSQL, Playwright, dev |
| AC-06 | Hai admin khác nhau gửi lý do khác nhau tới cùng sự kiện. Gửi lại sau khi bỏ phản hồi lần đầu rồi đăng nhập lại xem chi tiết. Kết quả có đúng một quyết định với đủ mã sự kiện, UUID admin thắng, giờ và lý do đầu tiên. Chạy riêng giao dịch bị rollback thì có 0 quyết định và vẫn giữ được ghế. | Hai kết nối PostgreSQL, UI, đọc lại trên dev |
| AC-07 | Lan giữ A01 rồi admin dừng bán lúc 18:41. Chạy ba lượt độc lập gồm bắt đầu thanh toán sau khi dừng, mở lần thử trước khi dừng, và thử lại sau thất bại trong hạn. Xác minh thu đủ lúc **18:42:59** rồi phát lại kết quả. Mỗi đơn giữ nguyên giá 150.000 đ và hạn gốc, có đúng một vé A01 19:00. | Đồng hồ kiểm thử, web khách, một lượt mua thật qua cổng mô phỏng trên dev |
| AC-08 | Lần thử còn PENDING tại **18:43:00**. Lan thấy đơn hết hạn, mã lần thử và 0 vé. Hai lượt riêng xác minh thu đủ đúng **18:43:00** hoặc sau đó đều cho 0 vé và khoản cần đối soát. Lan thử trả lại bị từ chối. A01 được đếm là trống, Minh thử giữ mới vẫn bị chặn. | Đồng hồ kiểm thử, Vitest, hết hạn thực tế trên dev |
| AC-09 | Lan mua trước khi admin dừng, đăng nhập lại từ trang đầu, mở **Đơn của tôi**. Đối chiếu mã vé, sự kiện, giờ, ghế và giá. Minh mở link đơn hoặc kết quả thanh toán của Lan nhận 404. | API, Playwright, dev |
| AC-10 | Dùng hai kết nối PostgreSQL và điểm đồng bộ có timeout. Lượt 1 cho giao dịch giữ ghế lấy khóa trước, xác nhận giao dịch ngừng bán đang đợi rồi cho commit. Minh có một đơn trả được trong hạn. Lượt 2 cho giao dịch ngừng bán lấy khóa trước rồi để lệnh giữ chờ. Sau commit, Minh nhận lỗi ngừng bán và có 0 đơn mới. | Testcontainers với hai giao dịch thật |

## Chạy với Supabase dev

1. Ghi SHA và project ref dev. Đối chiếu JDBC URL, issuer/JWKS của backend và URL Supabase Auth của frontend với cùng project. Ghi một sự kiện, mã đơn và vé đối chứng trước khi nâng V6 lên V7. Dùng Flyway của bản đang thử để nâng schema bằng tài khoản migration. [Cấu hình backend](../../backend/README.md) · [Cấu hình web](../../frontend/README.md)
2. Người vận hành lấy User UID của tài khoản thử đã cấp, gán quyền bằng đúng UID trong bảng admin hoặc người tổ chức. Ghi lại quyền nào vừa được thêm. Chuẩn bị tên hiển thị Mai và An cho dữ liệu thử. Role chạy ứng dụng cần đọc danh sách quyền và có quyền đọc/thêm lịch sử. Kiểm quyền khóa hàng sự kiện với chính role JDBC dùng để thử. [Phạm vi dữ liệu và quyền](data-model.md) · [Quyền vận hành từ 006](../006-organizer-publishing/quickstart.md)
3. Chạy backend ở profile `dev` với cổng mô phỏng, đặt `VITE_ENABLE_MOCK_CHECKOUT=true` cho Vite. Ở hai cửa sổ PowerShell, chạy `.\mvnw.cmd spring-boot:run` trong `backend/` và `npm run dev` trong `frontend/`. Mở đường dẫn Vite cấp, thêm `/admin` để đăng nhập admin. [Cách cấu hình kết quả mô phỏng](../003-web-booking/quickstart.md#mốc-3--thanh-toán-mô-phỏng-và-nhận-vé)
4. Chạy các lượt dev trong bảng. Dùng hạn trả về trên đơn cho ca hết hạn thật. Ranh giới đúng giây và hai thứ tự giao dịch kiểm bằng PostgreSQL cục bộ. Với mỗi lượt, đối chiếu số quyết định, đơn mới, vé và chủ đơn theo đúng mã sự kiện/suất. Ghi môi trường, SHA, ca, mã đối chứng và kết quả mong đợi/thực tế, gồm lỗi nếu có.
5. Dọn bằng danh sách UUID của lượt thử theo thứ tự quan hệ phụ thuộc. Rút các quyền và xóa các tài khoản tạm do chính lượt này tạo. Đối chiếu lại vé cũ, sự kiện ngoài lượt và số bản ghi thử còn sót. Ghi kết quả vào tài liệu này trước khi duyệt mốc 4.
