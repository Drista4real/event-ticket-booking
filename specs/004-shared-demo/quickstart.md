# 004 · Hướng dẫn triển khai và nghiệm thu

Dùng hướng dẫn này sau khi các task tương ứng được duyệt và triển khai. [Kế hoạch và mốc triển khai](plan.md) · [Hợp đồng cấu hình](contracts/demo-deployment.md) · [Ma trận task](tasks.md)

## 1. Kiểm image trước khi deploy

Cần Git, JDK 25, Node 24, Docker và Playwright. Với các phép đối chiếu và seed, chuẩn bị PowerShell và `psql` ở máy người phụ trách.

```powershell
Push-Location backend
.\mvnw.cmd verify
Pop-Location
Push-Location frontend
npm ci
npm run test:unit
npm run build
$env:PLAYWRIGHT_CHANNEL = 'msedge'
npm run test:e2e
Pop-Location
```

Smoke test dùng Node 24.5 trở lên. Sau khi cài dependency frontend như trên, chạy lệnh dưới đây từ gốc repo.

```powershell
$env:PLAYWRIGHT_CHANNEL = 'msedge'
node frontend/integration/demo-container-smoke.mjs
```

Script dùng PostgreSQL 17.12 và một dịch vụ Auth cục bộ phát JWT thử cho Lan và Minh. Script dựng image với ba build args công khai, chạy Flyway V1–V4 trong một lượt riêng, rồi phục vụ web bằng tài khoản runtime có quyền nghiệp vụ. Container ứng dụng giới hạn ở 512 MiB và tắt swap. Các cổng thử chỉ mở trên loopback qua HTTPS. Mỗi lượt tạo một chứng chỉ thử, và Playwright chuyển request của web và Auth qua trình khách TLS của Node để xác minh chứng chỉ đó. Container, volume và mạng của lượt thử được dọn khi kết thúc. Nếu Docker nằm ngoài vị trí cài đặt chuẩn, đặt biến `BOOKING_SMOKE_DOCKER` thành đường dẫn tuyệt đối tới tệp thực thi Docker. CA cho kết nối Supabase ở mốc 2 nằm tại `/app/certs/supabase-root-2021.crt` trong image. [Hợp đồng cấu hình](contracts/demo-deployment.md#các-nhóm-cấu-hình-dự-kiến)

### Kết quả mốc 1

| Kiểm tra | Kết quả |
|---|---|
| Baseline `5284da3` từ `develop` | Maven verify 56/56, Vitest 18/18, Vite build đạt, Playwright trên Edge 3/3. |
| Ứng viên `26683dd` | Maven verify 64/64, Vitest 18/18, Vite build đạt, Playwright trên Edge 3/3. |
| TDD profile demo và hồi quy thanh toán | 5 test demo mới thất bại trước triển khai. Sau triển khai, 17/17 test mục tiêu đạt, gồm quyền của chủ đơn, phát lại vẫn chỉ 1 vé, thời hạn giữ 3 phút và callback ngoài trả 404. |
| Docker build và Flyway | Thiếu khóa publishable hoặc truyền khóa dạng secret làm build thất bại. Image chỉ nhận bí mật từ runtime. Bundle có khóa publishable thử. Flyway áp dụng đến V4. |
| Docker 512 MiB lúc khởi động | Trang đăng nhập và asset tải được, `GET /healthz` trả 200, API nghiệp vụ thiếu JWT trả 401. Sẵn sàng sau 8,1 giây, RAM đỉnh 229,0 MiB. |
| Docker 512 MiB khi hai khách thao tác | Lan và Minh cùng giữ A01. Một yêu cầu trả 201, một trả 409. Sau checkout, SQL có đúng 1 đơn, 1 vé và 1 chứng từ. Khách còn lại không mở được đơn. RAM đỉnh 263,0 MiB. |

BuildKit cảnh báo do tên biến `VITE_SUPABASE_PUBLISHABLE_KEY` chứa `KEY`. Giá trị truyền ở bước build là khóa publishable công khai.

Lượt kiểm lại qua HTTPS trong PR #30 cũng đạt hai ca giữ ghế đồng thời và thanh toán. Container sẵn sàng sau 8,1 giây. RAM đỉnh là 233,1 MiB lúc khởi động và 260,5 MiB trong lượt hai khách.

Số đo Docker dùng mức đỉnh của cả container ứng dụng. Lượt này chạy cục bộ. Kiểm qua Supabase demo và URL Render bắt đầu ở mốc 2.

## 2. Chuẩn bị Supabase Free và mở URL Render

### Supabase demo đã kiểm tra ở T007

| Mục | Kết quả |
|---|---|
| Project | `event-ticket-booking-demo`, Free, vùng Singapore (`ap-southeast-1`), ref `ykhzpymomvfewgagwckv`. |
| PostgreSQL | 17.12 qua Session pooler tại `aws-0-ap-southeast-1.pooler.supabase.com:5432`, database `postgres`, TLS `verify-full` với CA trong `deploy/`. |
| Auth | Lan và Minh đăng nhập bằng hai UUID riêng, JWT ký ES256 và được đối chiếu với JWKS. Đã tắt đăng ký công khai và đăng nhập ẩn danh. |
| Cấu hình web | URL `https://ykhzpymomvfewgagwckv.supabase.co`, issuer thêm `/auth/v1`, JWKS thêm `/auth/v1/.well-known/jwks.json`. Khóa publishable lấy ở mục API Keys của project demo. |

Mật khẩu demo nằm trong **Windows Credential Manager** ở ba mục `event-ticket-booking-demo:postgres`, `event-ticket-booking-demo:lan` và `event-ticket-booking-demo:minh`. User ID của từng khách nằm trong Authentication › Users. Cấp thông tin đăng nhập riêng cho từng người. [Dashboard project demo](https://supabase.com/dashboard/project/ykhzpymomvfewgagwckv)

### Kiểm script dữ liệu cục bộ

Bộ test dùng PowerShell 7.2 trở lên và Docker. PostgreSQL thử chạy trên mạng Docker cô lập và dùng TLS `verify-full`.

T008 đạt cả 6 nhóm kiểm thử trên PostgreSQL 17.12 cục bộ với SQL V1–V4. Bộ test xác nhận guard đích kết nối, từ chối hostname TLS sai, dùng lại manifest sau lỗi, seed lặp giữ trạng thái, preview chỉ đọc, từ chối fixture thiếu hoặc có liên kết ra ngoài, và dọn đúng một lượt. Đơn, vé, chứng từ của lượt đối chứng vẫn khớp số liệu ban đầu.

```powershell
pwsh -NoProfile -File .\scripts\demo\tests\Invoke-DemoData.Tests.ps1
```

### Kết quả T009 · Flyway và dữ liệu demo

- Image build từ SHA `46e02a946caf81269baa7e7ceb234e8e1fa6f63c`. Lượt Flyway riêng xác minh V1–V4 trên Supabase demo qua Session pooler và TLS `verify-full`.
- Tài khoản `booking_demo_runtime_004` kết nối bằng thông tin riêng và có quyền đọc, thêm, cập nhật theo nghiệp vụ. Kiểm tra quyền xác nhận tài khoản này bị từ chối tạo schema, đọc bảng lịch sử Flyway và xóa đơn.
- Lượt `0325631d-a5c3-4135-9a5f-1d1978b701e4` có 3 ca Mua vé, Tranh ghế và Hết hạn, tổng 6 suất và 7 ghế theo suất. Suất bắt đầu lúc 19:00 và 21:00 ngày 09/12/2026 theo giờ Việt Nam. Verify ghi nhận 0 đơn và 0 vé.
- Image chạy cục bộ với tài khoản runtime và Flyway tắt. Trang vào, asset và `/healthz` trả 200. API danh mục trả 401 ở phiên chưa đăng nhập. Lan và Minh đăng nhập bằng Supabase Auth, mỗi người đọc được cả 3 sự kiện qua API.

Manifest lượt đầu lưu trong thư mục vận hành cục bộ. Mật khẩu `booking_demo_runtime_004` và bí mật thanh toán mô phỏng được lưu riêng trong Windows Credential Manager.

### Kết quả T010 · URL thử trên Render

- Dịch vụ `event-ticket-booking-demo` đang chạy bản Docker Free ở Singapore, nhánh `develop`, auto-deploy tắt và health check `/healthz`. Render đưa SHA `46e02a946caf81269baa7e7ceb234e8e1fa6f63c` lên `live` lúc 23:01 ngày 08/12/2026 (UTC+7). [Lượt deploy](https://dashboard.render.com/web/srv-dcc2i8rm8hqs73bl6sjg/deploys/dep-dcc2i9jm8hqs73bl6uog)
- Trang đăng nhập, asset và `/healthz` trả HTTP 200 qua HTTPS. API danh mục trả 401 khi chưa có JWT. Cả Lan và Minh đăng nhập trong hai phiên Edge độc lập. JWT của mỗi khách khớp UUID đã ghi trong manifest và mỗi khách thấy đủ 3 sự kiện demo.
- Render dùng tài khoản PostgreSQL runtime qua Session pooler và TLS `verify-full`. Dữ liệu của lượt T009 sẵn sàng để thử từ cùng URL. [Mở bản demo](https://event-ticket-booking-demo.onrender.com)

### Kiểm quyền giữ ghế trên Render

Luồng giữ ghế khóa dòng của suất bằng `SELECT ... FOR SHARE`. PostgreSQL yêu cầu tài khoản runtime có quyền `UPDATE` trên ít nhất một cột của bảng được khóa. Cùng với các quyền đọc, ghi nghiệp vụ ở T009, cấp quyền đúng một cột trên project demo bằng tài khoản vận hành.

```sql
GRANT UPDATE (sale_status) ON TABLE booking_app.event_sessions TO booking_demo_runtime_004;
```

Sau khi cấu hình quyền, thử giữ ghế và thanh toán mô phỏng bằng tài khoản demo trên một manifest riêng. Lượt kiểm sau khi khắc phục nhận HTTP 201 khi giữ ghế, HTTP 204 khi mô phỏng thanh toán, đơn CONFIRMED và đúng 1 vé, 1 chứng từ. Kiểm lại vé sau khi tải lại trang và dọn lượt thử theo manifest. [Quyền PostgreSQL cho khóa dòng](https://www.postgresql.org/docs/17/ddl-priv.html#DDL-PRIV-UPDATE)

### Trình tự triển khai T009–T010

1. Xác nhận project demo Free đang hoạt động và workspace Render cho dùng Free. Chọn đúng project demo khi lấy cấu hình kết nối.
2. Chạy đúng image sẽ deploy trong một lượt vận hành trên máy người phụ trách. Cấp quyền migration qua biến môi trường, bật `SPRING_FLYWAY_ENABLED=true` và kiểm tra đã áp dụng hoặc xác minh V1–V4 trong `booking_app`. Dừng lượt vận hành sau khi xác nhận Flyway và schema hợp lệ. Render chỉ nhận tài khoản chạy ứng dụng và bí mật runtime của demo.
3. Chạy `psql` từ PowerShell 7.2 trở lên. Chọn một thư mục cục bộ ngoài repo để lưu manifest. Cấp mật khẩu PostgreSQL demo cho `PGPASSWORD` trong phiên PowerShell, rồi cấu hình Session pooler và dùng UUID Auth của Lan, Minh trong lần seed đầu.

```powershell
$env:BOOKING_DEMO_PROJECT_REF = 'ykhzpymomvfewgagwckv'
$env:PGHOST = 'aws-0-ap-southeast-1.pooler.supabase.com'
$env:PGPORT = '5432'
$env:PGDATABASE = 'postgres'
$env:PGUSER = 'postgres.' + $env:BOOKING_DEMO_PROJECT_REF
$env:PGSSLMODE = 'verify-full'
$env:PGSSLROOTCERT = (Resolve-Path .\deploy\supabase-root-2021.crt).Path

.\scripts\demo\Invoke-DemoData.ps1 -Mode Seed -ProjectRef $env:BOOKING_DEMO_PROJECT_REF `
    -ManifestPath '<thu-muc-cuc-bo>/luot-1.demo-manifest.json' -LanUserId '<lan-uuid>' -MinhUserId '<minh-uuid>'
.\scripts\demo\Invoke-DemoData.ps1 -Mode Verify -ProjectRef $env:BOOKING_DEMO_PROJECT_REF `
    -ManifestPath '<thu-muc-cuc-bo>/luot-1.demo-manifest.json'
```

Script lưu manifest trước khi ghi vào database. Khi chạy lại với cùng file, script đối chiếu dữ liệu đã có và giữ trạng thái ghế, đơn và vé. `Verify` và `Cleanup` mặc định đọc dữ liệu theo manifest. Dùng `Cleanup -Apply` sau khi xem kết quả preview. Báo cáo dùng JSON để đối chiếu theo ca, suất và vai khách.

4. Tạo một **Render Free Docker Web Service** từ repo, tắt auto-deploy, chọn SHA đã merge vào `develop` và đã kiểm chứng. Gắn `/healthz` làm health check. Mở URL Render thật từ Internet để kiểm HTTPS, login, asset và API. Kiểm lại cùng Supabase ref cho cấu hình browser, issuer và pooler. Xác nhận hai khách đọc được ba sự kiện demo qua chính URL này. [Render deploy theo SHA](https://render.com/docs/deploys#deploying-a-specific-commit) · [Health check](https://render.com/docs/health-checks)
5. Trước buổi thử, mở URL một lần để kiểm dịch vụ đã sẵn sàng. Nếu Render ngủ, chờ trang đăng nhập mở lại. Kiểm project Supabase còn active và các suất thử chưa bắt đầu. Gửi cùng URL gốc, ba tên sự kiện của manifest và hướng dẫn bên dưới cho hai khách. Gửi thông tin đăng nhập riêng từng người.

## 3. Lan và Minh tự thử trên cùng URL

Lan dùng một trình duyệt hoặc hồ sơ riêng, Minh dùng phiên khác. Mỗi ca dùng đúng tên sự kiện đã gửi. Suất 19:00 và 21:00 tính theo giờ Việt Nam. Mỗi khách có thể trở về danh mục bằng mục **Sự kiện**.

| Ca | Lan làm gì | Minh làm gì | Kết quả cần thấy |
|---|---|---|---|
| Mua vé · AC-01–AC-03 | Đăng nhập, chọn sự kiện **Mua vé**, giữ A01 suất 19:00 và bấm **Thanh toán mô phỏng** khi đồng hồ còn thời gian. Ghi mã vé, đóng phiên, vào lại URL rồi tìm vé ở **Đơn/vé của tôi**. | Đăng nhập bằng tài khoản Minh từ cùng URL. Kiểm tra thấy cùng danh mục và lịch sử của mình. | Lan thấy **Đã thu tiền**, **Đã xác nhận**, đúng 1 vé A01 và mã vé giữ nguyên. SQL có 1 chứng từ áp dụng. Minh thấy 0 đơn/vé của Lan. |
| Tranh A01 · AC-04–AC-05 | Mở sự kiện **Tranh ghế**, chọn A01 suất 19:00 khi còn trống. Hai bên đếm đến ba rồi bấm giữ. | Mở trước cùng danh sách, cùng chọn A01 và bấm giữ. Người thua nạp lại, kiểm A01 suất 21:00, rồi chọn A02 còn trống tại 19:00. | Một người thắng, một người được báo A01 vừa có chủ. SQL có đúng 1 đơn cho A01 suất 19:00 và 0 đơn mới từ yêu cầu thua. Suất 21:00 vẫn còn A01. |
| Hết hạn · AC-06–AC-07 | Sau khi cả hai đã mở sự kiện **Hết hạn**, giữ A01 19:00. Tải lại trước hạn, kiểm đúng hạn gốc và để đồng hồ về 0. Mở lại đơn trong lịch sử. | Bấm giữ trước hạn từ danh sách đã mở, kiểm thông báo từ chối. Sau khi Lan thấy hết hạn, làm mới và giữ A01 19:00. | Đơn Lan hiện **Đã hết hạn**, 0 vé và dừng nhận thanh toán mới. SQL cho thấy A01 trỏ sang đơn Minh. Trước hạn, lần bấm của Minh tạo 0 đơn. |
| Quyền xem và gián đoạn · AC-08, AC-10 | Mở URL trong hồ sơ mới khi chưa đăng nhập. Thử sai mật khẩu. Trong lượt kiểm riêng, ngắt mạng lúc đọc đơn hoặc dùng phiên hết hạn, kết nối và đăng nhập lại để tìm đúng đơn. | Sau khi Lan đăng xuất trên cùng hồ sơ, đăng nhập bằng Minh. Mở link chi tiết đơn Lan, vào **Đơn/vé của tôi**, rồi dùng Back. | Phiên khách chưa đăng nhập thấy trang vào và 0 dữ liệu cá nhân. Minh thấy 0 đơn/vé/thanh toán của Lan, link cũ báo không tìm thấy. Khôi phục sau gián đoạn tạo thêm 0 đơn/vé. |

Kiểm riêng AC-11 theo [hồi quy 003](../003-web-booking/quickstart.md#kết-quả-nghiệm-thu) bằng ca có kết quả đến muộn trên môi trường kiểm thử đã cấu hình. Chờ đến hạn, để Minh giữ A01 rồi gửi kết quả ký của Lan. Đối chiếu đơn Lan EXPIRED, 0 vé, khoản thu cần đối soát và quyền giữ của Minh.

## 4. Playwright và lượt thử thứ hai

Trong PowerShell đã cấu hình kết nối Supabase demo như ở mục 2, seed một manifest mới dành riêng cho lượt Playwright. Cấp bốn biến `BOOKING_WEB_LAN_EMAIL`, `BOOKING_WEB_LAN_PASSWORD`, `BOOKING_WEB_MINH_EMAIL` và `BOOKING_WEB_MINH_PASSWORD` trong phiên chạy. Suite dùng hai phiên trình duyệt độc lập, chờ Render khởi động khi ngủ và tắt trace, ảnh chụp, video. Giữ manifest và báo cáo JSON ở thư mục cục bộ ngoài repo.

```powershell
$env:BOOKING_WEB_BASE_URL = 'https://event-ticket-booking-demo.onrender.com'
$env:BOOKING_DEMO_MANIFEST_PATH = '<duong-dan-tuyet-doi>/render-run.demo-manifest.json'
$env:PLAYWRIGHT_JSON_OUTPUT_FILE = '<duong-dan-tuyet-doi>/render-run.playwright.json'

.\scripts\demo\Invoke-DemoData.ps1 -Mode Seed -ProjectRef $env:BOOKING_DEMO_PROJECT_REF `
    -ManifestPath $env:BOOKING_DEMO_MANIFEST_PATH -LanUserId '<lan-uuid>' -MinhUserId '<minh-uuid>'

Push-Location frontend
try {
    npx playwright test --config integration/render-demo.config.ts
    if ($LASTEXITCODE -ne 0) { throw 'Render acceptance failed' }
} finally {
    Pop-Location
}

.\scripts\demo\Assert-RenderAcceptance.ps1 -ProjectRef $env:BOOKING_DEMO_PROJECT_REF `
    -ManifestPath $env:BOOKING_DEMO_MANIFEST_PATH -PlaywrightReportPath $env:PLAYWRIGHT_JSON_OUTPUT_FILE
```

Ca quyền xem và khôi phục dùng lại đơn đã xác nhận của ca mua. Ca hết hạn chờ mốc giữ thật trên Render, khoảng 3 phút. Đối soát ngay sau Playwright khi đơn Minh giữ lại ghế và đơn thắng ca tranh ghế vẫn còn hạn. Script gọi `Verify` và so khớp mã đơn, mã vé, mã lần thanh toán, hạn giữ gốc và vai khách từ trình duyệt với đúng manifest trên SQL. Khi thử lại, dùng tên file manifest và báo cáo mới. Lưu số liệu lượt trước và một đối chứng ngoài manifest trước/sau khi seed lượt mới và khi dọn lượt cũ. Xem trước phạm vi dọn rồi chạy với `-Apply` sau khi lưu bằng chứng.

```powershell
.\scripts\demo\Invoke-DemoData.ps1 -Mode Verify -ProjectRef '<demo-ref>' -ManifestPath '<file-luot-1.json>'
.\scripts\demo\Invoke-DemoData.ps1 -Mode Cleanup -ProjectRef '<demo-ref>' -ManifestPath '<file-luot-1.json>'
.\scripts\demo\Invoke-DemoData.ps1 -Mode Cleanup -ProjectRef '<demo-ref>' -ManifestPath '<file-luot-1.json>' -Apply
```

Giữ một bộ dữ liệu sẵn sàng khi gửi link. Sau khi kiểm xong bộ thứ hai, có thể seed bộ bàn giao mới để khách mở URL và thử ngay.

### Kết quả T011–T015 · 08/12/2026

Playwright chạy trên URL HTTPS ở T010, với Microsoft Edge và tài khoản Supabase demo. Cả 2 ca đạt trong 23,8 giây. Cấu hình mặc định chạy 3 ca cục bộ, cấu hình Render thu thập riêng 2 ca. Bộ unit test frontend đạt 18/18 và bản build thành công.

| Tiêu chí | Kết quả |
|---|---|
| AC-01 | Lan và Minh đăng nhập từ cùng URL trong hai browser context riêng. Cả hai thấy sự kiện mua vé, A01 ở 19:00 và 21:00 và giá 150.000,50 VND. |
| AC-02 | Lan giữ A01 19:00 (HTTP 201), thấy giá chốt và hạn giữ, rồi thanh toán mô phỏng trong hạn (HTTP 204). Web hiện **Đã thu tiền**, **Đã xác nhận** và đúng 1 vé. SQL cho thấy ghế SOLD, một lần thanh toán thành công và một chứng từ VND áp dụng đúng đơn. |
| AC-03 | Lan đăng nhập từ hồ sơ mới và tìm lại cùng mã vé, kể cả sau khi tải lại chi tiết. Minh thấy 0 đơn/vé của Lan. |
| AC-04–AC-05 | Lan thắng lần chạy này (201). Minh nhận 409 `SEAT_HELD` và thấy thông báo ghế vừa được giữ. Minh chọn được A01 ở 21:00 và A02 ở 19:00. SQL xác nhận ca tranh có đúng một đơn của Lan, 0 đơn của Minh và cả hai ghế thay thế vẫn trống. |

Đối soát cả manifest ghi nhận 2 đơn, 1 vé, 1 lần thanh toán, 1 chứng từ và 0 mục đối soát. Sau khi dọn, cả 10 bộ đếm của lượt này về 0. Các bộ đếm của manifest bàn giao ban đầu giữ nguyên.

### Kết quả T016–T017 · 08/12/2026

| Task | Môi trường | Kết quả |
|---|---|---|
| T016 · AC-06–AC-07 | Playwright trên Render và PostgreSQL demo | Lan giữ A01 suất 19:00, tải lại vẫn thấy đúng đơn và hạn gốc, đồng hồ tiếp tục đếm. Minh bấm trước hạn nhận 409 `SEAT_HELD` và có 0 đơn từ lần bấm đó. Sau hạn thật, Lan tìm lại đúng đơn `EXPIRED` trong lịch sử, có 0 vé và không thể mở lần thanh toán mới. Minh giữ lại A01 cùng suất với HTTP 201. SQL xác nhận A01 trỏ tới đơn mới của Minh và hạn gốc của đơn Lan khớp với bằng chứng trên web. |
| T017 · AC-11 | Supabase dev, Supabase Auth thật và Spring Boot profile `test` cục bộ | Chạy `SupabaseWebBookingIT` theo quickstart 003. Maven ghi nhận 1/1 bài JUnit và Playwright đạt 4/4 ca, gồm SC-03. Đặt đồng hồ của tiến trình thử tới đúng hạn gốc. Khi kết quả còn `PENDING`, Lan thấy mã lần thử và 0 vé. Sau kết quả thu muộn, đơn Lan vẫn `EXPIRED` với 0 vé, có 1 khoản `HOLD_EXPIRED` cần đối soát, 0 chứng từ áp dụng vào đơn và A01 vẫn do Minh giữ. Flyway V4 đã được xác minh trên PostgreSQL 17.12. |

Bộ Render đạt 3/3 ca trong khoảng 3 phút 30 giây. Toàn bộ manifest nghiệm thu có 4 đơn, 1 vé và 1 chứng từ. Preview và thao tác dọn chỉ dùng manifest của lượt thử, sau dọn cả 10 bộ đếm về 0. Các bộ đếm của lượt bàn giao ban đầu giữ nguyên. [Demo Render](https://event-ticket-booking-demo.onrender.com)

Hồi quy 003 dùng fixture riêng trên dev, dọn 6 đơn thử và xác nhận còn 0 hàng của fixture. [Lệnh chạy và cấu hình Supabase dev](../003-web-booking/quickstart.md)

### Kết quả T018–T019 · 09/12/2026

| Task | Kết quả trên Render |
|---|---|
| T018 · AC-08 | Hồ sơ mới mở URL gốc và link cũ chỉ thấy trang đăng nhập, không gửi yêu cầu đọc đơn. Sau khi đổi từ Lan sang Minh, mở link cũ ở tab khác và dùng Back để về đúng mục lịch sử trình duyệt từng mở bằng Lan đều nhận HTTP 404 ở API chi tiết. Danh sách, link cũ và Back hiển thị 0 đơn, 0 vé và 0 thông tin thanh toán của Lan cho Minh. |
| T019 · AC-10 | Supabase Auth trả HTTP 400 khi Lan nhập sai mật khẩu. Phép thử mô phỏng phiên bị từ chối bằng một yêu cầu mang token không hợp lệ và xác nhận HTTP 401 thật từ Render. Khi ngắt mạng trong browser context, web báo lỗi đọc đơn. Sau khi đăng nhập lại hoặc nối mạng, bấm **Thử lại** và tải lại, Lan vẫn thấy đúng mã đơn đã xác nhận, mã lần thanh toán và đúng 1 vé với mã ban đầu. |

Bộ Playwright trên Render đạt 3/3. Đối soát SQL theo manifest xác nhận riêng ca mua vẫn có 1 đơn của Lan, 1 vé, 1 lần thanh toán và 1 chứng từ, tức 0 đơn và 0 vé phát sinh từ các lần mở lại. Sau khi xem trước và dọn manifest nghiệm thu, cả 10 bộ đếm về 0. Số liệu của lượt bàn giao giữ nguyên. [Demo Render](https://event-ticket-booking-demo.onrender.com)

### Kết quả T020 · 09/12/2026

Lượt hai dùng manifest `1e0a51f6-dda1-4796-9188-b190c950db57` trên cùng URL HTTPS. Sau seed, A01 còn trống ở cả hai suất của cả ba ca. Ghế A02 ở ca tranh ghế cũng còn trống. [Demo Render](https://event-ticket-booking-demo.onrender.com)

| Ca trên manifest mới | Kết quả |
|---|---|
| Mua vé | Lan nhận 1 vé A01 suất 19:00 và tìm lại cùng mã vé. SQL có đúng 1 lần thanh toán và 1 chứng từ VND áp dụng vào đơn. |
| Tranh ghế | Một yêu cầu trả 201, một yêu cầu trả 409 `SEAT_HELD`. A01 suất 21:00 và A02 suất 19:00 vẫn chọn được. |
| Hết hạn | Đơn Lan hết hạn với 0 vé. Minh giữ lại được A01 suất 19:00 và SQL xác nhận ghế thuộc đơn mới của Minh. |

Playwright đạt 3/3. Preview ghi nhận 4 đơn, 1 vé và 1 chứng từ, rồi phép Verify lặp cho kết quả y hệt. Sau khi dọn đúng manifest lượt hai, cả 10 bộ đếm về 0 và Verify trả `absent`.

Trước seed, sau seed và sau dọn, kết quả Verify của lượt đầu vẫn giống nhau, gồm 2 đơn và 0 vé. Giá trị băm của toàn bộ 24 dòng nghiệp vụ ngoài manifest mới và bản ghi đối chứng Flyway V4 cũng trùng ở cả ba mốc. AC-09 và SC-06 đạt.

### T021 · Lần đo trước bản sửa · Chưa đạt · 09/12/2026

| Khoảng chờ (UTC+7) | Trạng thái ở mốc thăm dò |
|---|---|
| 00:20:17–00:36:17, 16 phút | `GET /robots.txt` trả HTTP 401, giống khi dịch vụ đang chạy. |
| 00:36:17–00:56:18, 20 phút | Cùng đường dẫn vẫn trả HTTP 401 với `CF-Cache-Status: DYNAMIC`. |
| 00:56:18–01:12:18, 16 phút | `GET /robots.txt` trả HTTP 200 với `Disallow: /`, xác nhận dịch vụ đã ngủ. |

Phiên Edge mới mở URL lúc 01:12:19. Trong 120 giây, cả 10 phản hồi điều hướng đều là HTTP 503 và biểu mẫu đăng nhập chưa sẵn sàng. T021 chưa đạt mục tiêu 120 giây. [Cơ chế idle của Render Free](https://render.com/docs/free#spinning-down-on-idle)

Render ghi nhận instance thoát với mã 1 lúc 01:13:25. Nhật ký cho thấy lần Spring Boot khởi động đó gặp `PSQLException: The connection attempt failed` với nguyên nhân socket `Broken pipe`, rồi Hibernate không đọc được metadata PostgreSQL. Supabase demo báo `ACTIVE_HEALTHY` khi kiểm tra lại. Lúc 01:16:02, `/healthz` đã trả HTTP 200, trạng thái `UP`, và Lan, Minh đăng nhập được rồi đọc đủ 3 sự kiện của manifest bàn giao. [Sự kiện Render](https://dashboard.render.com/web/srv-dcc2i8rm8hqs73bl6sjg/events)

Dashboard ghi nhận đúng một bản deploy thành công ở `46e02a9`. SHA liền trước `8c5dfff3da19e9959c1ed1cc53ecce969c585197` có cùng đầu vào runtime và migrations. Smoke Docker cục bộ xác minh Flyway V1–V4 trên PostgreSQL 17.12, cấp đúng 1 vé ở ca tranh ghế và dùng đỉnh 262,3/512 MiB. SHA này đã được kiểm cục bộ để có thể build lại nếu cần khôi phục. [Lịch deploy Render](https://dashboard.render.com/web/srv-dcc2i8rm8hqs73bl6sjg/deploys)

### Sửa khởi động sau idle · 09/12/2026

Ở lần đo trên, pgJDBC gặp `Broken pipe` khi gửi gói khởi tạo kết nối PostgreSQL. Hikari dùng cơ chế dừng sớm khi lần kết nối đầu thất bại. Hibernate không lấy được metadata và tiến trình Spring Boot thoát, nên Render phải khởi động lại instance. Phía đóng socket chưa xác định được qua log Supavisor và PostgreSQL của phút 01:13. [Nhật ký Render](https://dashboard.render.com/web/srv-dcc2i8rm8hqs73bl6sjg/logs)

Profile demo đặt `spring.datasource.hikari.initialization-fail-timeout=-1` để pool thử lại trong thời gian chờ kết nối. Hibernate vẫn lấy metadata và kiểm schema trước khi ứng dụng sẵn sàng. Bộ test tái hiện lỗi socket ở lần kết nối đầu với PostgreSQL 17.12 qua Testcontainers, kiểm `/healthz` sau khi tự kết nối lại và kiểm ứng dụng dừng khởi động khi thiếu schema.

Maven verify đạt 66/66. Smoke Docker qua đăng nhập, tranh ghế và cấp đúng một vé trong giới hạn 512 MiB, với RAM đỉnh 264,7 MiB.

### T021 · Đo lại sau bản sửa · Đạt · 09/12/2026

Render Free dùng lại build đã merge `46e02a9`. Thao tác **Save and deploy** áp dụng biến runtime `SPRING_DATASOURCE_HIKARI_INITIALIZATIONFAILTIMEOUT=-1` cho build này. Hai test khởi động cũng đạt khi chạy cấu hình cũ với biến runtime tương đương. [Lượt redeploy trên Render](https://dashboard.render.com/web/srv-dcc2i8rm8hqs73bl6sjg/deploys/dep-dcc4ukuk1f9s73bjvntg)

| Mốc (UTC+7) | Kết quả |
|---|---|
| 01:43:26 | `GET /robots.txt` trên dịch vụ đang chạy trả HTTP 401. |
| 01:59:26 | Sau 16 phút, `GET /robots.txt` trả HTTP 200 với `Disallow: /`, xác nhận Render đã ngủ. |
| 01:59:27–02:01:08 | Phiên Edge mới mở URL HTTPS. Biểu mẫu đăng nhập dùng được sau **101,04 giây**, trong giới hạn **120 giây**. Điều hướng ghi nhận 8 HTTP 503, 1 HTTP 200. |

Hikari hoàn tất khởi tạo lúc 02:00:26 và Spring Boot ghi nhận đã khởi động lúc 02:01:02. Sau phép đo, `/healthz` trả HTTP 200 với `UP`, API danh mục thiếu JWT trả HTTP 401 và Supabase demo báo `ACTIVE_HEALTHY`. Lan và Minh đăng nhập trong hai phiên riêng, mỗi người đọc được đủ ba sự kiện của manifest bàn giao. [Nhật ký Render](https://dashboard.render.com/web/srv-dcc2i8rm8hqs73bl6sjg/logs) · [Cách Render phản hồi khi idle](https://render.com/docs/free#automatic-robotstxt-responses)

## 5. Bằng chứng và điều kiện bàn giao

### Tổng hợp nghiệm thu T022

Từng dòng ghi kết quả theo bằng chứng đã lưu. Playwright dùng hai phiên và hai tài khoản demo trên Internet. Báo cáo này chưa có kết quả của một buổi mà hai người tự thao tác cả ba ca theo mục 3. Người phụ trách có thể dùng bảng bên dưới để đối chiếu trong buổi thử.

| Môi trường | Bằng chứng |
|---|---|
| [URL HTTPS dùng thử](https://event-ticket-booking-demo.onrender.com) | Render Free Docker ở Singapore, build `46e02a946caf81269baa7e7ceb234e8e1fa6f63c`, auto-deploy tắt. Phép đo T021 dùng build này với tham số Hikari tương đương bản sửa. [Lượt redeploy](https://dashboard.render.com/web/srv-dcc2i8rm8hqs73bl6sjg/deploys/dep-dcc4ukuk1f9s73bjvntg) |
| Supabase demo | Free, PostgreSQL 17.12 qua Session pooler với TLS `verify-full`. Flyway V1–V4 đã xác minh ở T009. |
| Lượt kiểm ba ca | Sau T016 và T020, mỗi manifest kiểm thử có 4 đơn, 1 vé và 1 chứng từ trước dọn. Preview giữ nguyên số liệu. Sau dọn, cả 10 bộ đếm theo manifest về 0. T020 kiểm thêm 24 dòng ngoài manifest và bản ghi Flyway V4 giữ nguyên. [Kết quả T020 và T021](https://github.com/Drista4real/event-ticket-booking/pull/36) |

| Mã | Kết quả và bằng chứng |
|---|---|
| AC-01 | **Đạt** ở T012. Hai phiên vào cùng URL, thấy cùng sự kiện, hai suất 19:00 và 21:00, ghế A01 và giá VND. |
| AC-02 | **Đạt** ở T012 và chạy lại ở T020. Giữ ghế trả 201, thanh toán mô phỏng trả 204. Web hiện **Đã thu tiền**, **Đã xác nhận** và 1 vé A01 suất 19:00. SQL ghi 1 chứng từ áp dụng. |
| AC-03 | **Đạt** ở T013 và chạy lại ở T020. Lan đăng nhập từ phiên mới và tìm lại cùng mã vé. Minh thấy 0 đơn, 0 vé của Lan. |
| AC-04 | **Đạt** ở T014 và chạy lại ở T020. Một yêu cầu giữ A01 trả 201, yêu cầu còn lại trả 409 `SEAT_HELD`. SQL xác nhận một đơn giữ ghế và 0 đơn từ yêu cầu thua. |
| AC-05 | **Đạt** ở T015 và chạy lại ở T020. Người thua vẫn xem và chọn được A01 suất 21:00 và A02 suất 19:00. |
| AC-06 | **Đạt** ở T016. Tải lại giữ đúng hạn gốc của đơn Lan. Yêu cầu của Minh trước hạn trả 409 và tạo 0 đơn. |
| AC-07 | **Đạt** ở T016 và chạy lại ở T020. Lịch sử Lan hiện đơn hết hạn, 0 vé và thao tác mở thanh toán bị từ chối. Minh giữ lại A01 cùng suất bằng 1 đơn mới. |
| AC-08 | **Đạt** ở T018. Phiên chưa đăng nhập chỉ thấy trang đăng nhập. Khi đổi sang Minh, link cũ và nút Back không làm lộ đơn, vé hay thanh toán của Lan. API chi tiết trả 404. |
| AC-09 | **Đạt** ở T020. Manifest mới trên cùng URL có A01 trống ở cả ba ca. Đối chứng dữ liệu ngoài manifest khớp xuyên suốt seed, chạy thử và dọn. |
| AC-10 | **Đạt** ở T019. Kiểm sai mật khẩu, phiên bị từ chối và mất mạng. Khôi phục thấy đúng đơn và vé. SQL ghi 0 đơn và 0 vé phát sinh. |
| AC-11 | **Đạt** ở T017 trên Supabase dev. Lan thấy mã lần thử đang chờ và 0 vé. Khoản thu đến muộn vào đối soát, đơn vẫn hết hạn và Minh vẫn giữ A01. |
| SC-01 | **Đạt qua Playwright** ở T012 và smoke sau idle ở T021. Hai phiên đăng nhập độc lập trên cùng HTTPS và thấy cùng dữ liệu. |
| SC-02 | **Đạt** ở T012–T013 và T020. Lan mua đúng 1 vé A01 suất 19:00, đăng nhập lại vẫn thấy cùng mã vé. |
| SC-03 | **Đạt** ở T014–T015 và T020. Đúng một người thắng, 0 đơn cho người thua và hai lựa chọn ghế thay thế vẫn dùng được. |
| SC-04 | **Đạt** ở T016 và T020. Lan hết hạn theo đồng hồ giữ ghế và có 0 vé. Minh giữ lại đúng ghế, đúng suất bằng 1 đơn mới. |
| SC-05 | **Đạt** ở T018. Danh sách, link cũ và Back để lộ 0 đơn, 0 vé, 0 kết quả thanh toán của Lan. Phiên chưa đăng nhập thấy 0 dữ liệu cá nhân. |
| SC-06 | **Đạt** ở T020. Người phụ trách tạo được lượt mới trên cùng URL, chạy đủ ba ca và đối chứng 0 thay đổi ngoài manifest được chọn. |

### Chuẩn bị bàn giao T023

Manifest bàn giao `682890ee-fb77-4ba1-8b0b-7e8fd9ca8237` có các suất **19:00 và 21:00 ngày 10/12/2026** theo giờ Việt Nam. Trước buổi thử, Verify xác nhận 3 sự kiện, 6 suất, cả 7 ghế theo suất còn trống, 0 đơn, 0 vé và 0 chứng từ. Số liệu manifest cũ khớp trước và sau seed. Hai tài khoản đã đăng nhập trên Render trong hai phiên riêng và mỗi tài khoản thấy đủ ba sự kiện mới.

1. Trước buổi thử, lấy một manifest có hai suất còn mở cho ngày đã hẹn. Kiểm ba ca có A01 trống ở 19:00 và 21:00, cùng A02 ở ca Tranh ghế suất 19:00. Dùng manifest mới nếu lượt trước đã có giao dịch hoặc qua giờ chiếu. Giữ file manifest và báo cáo Verify trong thư mục vận hành.
2. Gửi cùng URL, ba tên sự kiện trong manifest, giờ Việt Nam và [hướng dẫn tự thử](#3-lan-và-minh-tự-thử-trên-cùng-url) cho hai người. Cấp tài khoản Lan, Minh qua kênh riêng từng người. Người phụ trách kiểm trang đăng nhập và `/healthz` trước buổi thử.
3. Ghi ngày thử, mã lượt và kết quả người thử thấy sau từng ca. Đối chiếu SQL ngay sau lượt thử. Ca mua cần đúng 1 vé và 1 chứng từ. Ca tranh cần 1 người giữ và 0 đơn mới từ yêu cầu thua. Ca hết hạn cần 0 vé cho Lan và 1 đơn giữ lại ghế cho Minh.

#### Đối chiếu lượt tự thử · 09/12/2026

Ảnh danh mục từ người thử xác nhận cả ba sự kiện mang mã lượt `682890ee-fb77-4ba1-8b0b-7e8fd9ca8237`. Verify chỉ đọc lúc 03:33 (UTC+7) ghi nhận 3 đơn, 2 vé, 2 lần thanh toán thành công và 2 chứng từ trong đúng manifest này.

| Ca A01 · Suất 19:00 | Bằng chứng trên Supabase | Trạng thái |
|---|---|---|
| Mua vé | Một đơn Lan `CONFIRMED`, ghế `SOLD`, đúng 1 vé và 1 chứng từ VND áp dụng vào đơn. | Kết quả mua khớp. Việc tìm lại cùng mã vé đã có bằng chứng Playwright ở T013 và T020. |
| Tranh ghế | Một đơn Lan `CONFIRMED`, ghế `SOLD`, 1 vé và 1 chứng từ. Có 0 đơn của Minh. A02 suất 19:00 và A01 suất 21:00 vẫn trống. | Người thử xác nhận Minh thấy thông báo ghế vừa được giữ. SQL xác nhận chỉ một người mua. Kết quả khớp với Playwright ở T014 và T020. |
| Hết hạn | Một đơn Lan `EXPIRED`, 0 vé, A01 đã về `AVAILABLE`. Có 0 đơn giữ lại của Minh. | Lượt tự thử xác nhận hết hạn và nhả ghế qua SQL. T016 và T020 xác nhận Minh giữ lại A01 ở đúng suất. |

Người thử báo đã thao tác giữ lại bằng tài khoản Minh. Verify lại lúc 03:36 (UTC+7) ghi A01 suất 19:00 đang trống và chỉ có đơn hết hạn của Lan trong manifest tự thử. Người phụ trách đồng ý chốt T023 với bằng chứng Playwright của T016 và T020 cho bước giữ lại. Báo cáo SQL của cả hai lượt đó xác nhận A01 suất 19:00 thuộc đơn mới `PENDING_PAYMENT` của Minh sau khi đơn Lan `EXPIRED` với 0 vé.

Ghi URL HTTPS, SHA trên Render, phiên bản Flyway/PostgreSQL, gói đang dùng, giờ thử và thời gian trở lại trang login sau idle. Lưu tên ca, kết quả web/HTTP, số đơn, vé, chứng từ và chủ ghế theo vai. Với mỗi AC-01–AC-11 và SC-01–SC-06, ghi **Đạt**, **Không đạt** hoặc **Chưa chạy**, đính kèm số liệu kiểm tra và kết quả dọn. File công khai chỉ chứa dữ liệu cần cho bằng chứng, còn thông tin đăng nhập được gửi riêng.

Nếu dịch vụ khó truy cập sau idle, xem sự kiện deploy, giới hạn RAM, quota Render và trạng thái Supabase. Giữ URL khi khôi phục được cùng dịch vụ. Khi cần rollback, dùng phiên bản trước đã tương thích schema, rồi kiểm trang login, API và vé đã có. Sau khi các tiêu chí đều đạt, ghi kết quả tại đây và cập nhật [lộ trình MVP](../../docs/mvp-roadmap.md).

### Đo lại thời gian mở trang đăng nhập và kiểm tra khôi phục

1. Đóng các phiên thử sau lần truy cập còn ấm và ghi mốc bắt đầu. Để dịch vụ không nhận lưu lượng thử trong ít nhất 15 phút. Sau thời gian chờ, đối chiếu GET `/robots.txt` với phản hồi lúc dịch vụ đang chạy. Render Free trả chỉ dẫn khóa toàn bộ cho robot khi dịch vụ ngủ và yêu cầu này không đánh thức ứng dụng. [Cơ chế idle của Render Free](https://render.com/docs/free#spinning-down-on-idle)
2. Từ một hồ sơ trình duyệt mới, bắt đầu đồng hồ ngay trước khi mở URL HTTPS. Dừng khi tiêu đề, hai ô nhập và nút **Đăng nhập** đã sẵn sàng. Sau đó mới gọi `/healthz` và kiểm đăng nhập, đọc danh mục bằng tài khoản demo. Nếu mục tiêu 120 giây không đạt, ghi thời gian, tình trạng Supabase và thông tin deploy trước khi chọn cách khôi phục.
3. Trong Render Dashboard, đối chiếu SHA hiện tại và tìm deploy trước đã chạy thành công với cùng schema và cấu hình runtime. Nếu có build tương thích, chọn **Rollback** cho deploy đó. Nếu cần xây lại, dùng **Manual Deploy → Deploy a specific commit** với SHA đã kiểm. Giữ nguyên cấu hình Supabase demo và kiểm `/healthz`, trạng thái Flyway và vé có sẵn trên cùng URL sau khôi phục. [Render Rollbacks](https://render.com/docs/rollbacks) · [Deploy theo commit](https://render.com/docs/deploys#deploying-a-specific-commit)
