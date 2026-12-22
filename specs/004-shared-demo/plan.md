# 004 · Kế hoạch triển khai bản demo chia sẻ

- **Nhánh kế hoạch** · `feature/004-shared-demo-plan`
- **Ngày lập** · 08/12/2026
- **Căn cứ** · [Đặc tả 004 đã duyệt ở PR #28](spec.md)
- **Trạng thái** · [Đã nghiệm thu và bàn giao](quickstart.md)

## Tóm tắt

Đưa web đặt vé 003 lên **một Render Free Web Service** với URL HTTPS do Render cấp. Docker build React/Vite rồi đóng gói tệp tĩnh vào JAR Spring Boot. Một tiến trình phục vụ cả trang web và `/api/v1` trên cùng origin. Supabase Free phụ trách Auth và PostgreSQL cho một project demo riêng, đề xuất đặt tên `event-ticket-booking-demo`. Lan và Minh dùng hai tài khoản phân biệt để chạy ba ca tự thử. Bằng chứng nghiệm thu đối chiếu web với dữ liệu đã ghi.

## Bối cảnh kỹ thuật

| Thành phần | Hướng triển khai |
|---|---|
| Frontend | React, TypeScript và Vite hiện có, build bằng Node 24 và lockfile. Giữ các URL API tương đối. Build demo nhận URL Supabase, khóa publishable và cờ checkout mô phỏng. |
| Backend | Spring Boot chạy trên Java 25. Một JAR chứa tệp frontend. Profile `demo` giới hạn phần công khai ở trang vào, asset và kiểm tra sẵn sàng. Endpoint mô phỏng giữ quyền chủ đơn và xác minh kết quả nội bộ. |
| Nền tảng | Một Docker Web Service Free, build từ gốc repo. Ưu tiên Singapore khi cả hai dashboard cho chọn. Lắng nghe `0.0.0.0:$PORT` và dùng subdomain HTTPS `onrender.com`. |
| Lưu trữ | Một project Supabase Free cho Auth và PostgreSQL demo. Kết nối Session pooler IPv4 cổng 5432 với TLS `verify-full` và CA chính thức. Dùng Flyway V1–V4 sẵn có. |
| Kiểm thử | Maven verify với Testcontainers, Vitest, Vite build, smoke container trong giới hạn 512 MB, Playwright opt-in qua URL Render và buổi thử Lan–Minh. Chạy hồi quy thu muộn trên môi trường kiểm thử riêng. |
| Hiệu năng | Kiểm boot và một lượt mua, một lượt tranh ghế trong giới hạn 512 MB. Ghi thời gian khởi động lại trên Render sau khi idle. Mục tiêu kế hoạch là trang đăng nhập sẵn sàng trong 120 giây ở lần quan sát sau idle. |
| Phạm vi vận hành | 2 khách cùng demo, 3 bộ ca độc lập mỗi lượt, 2 lượt để kiểm khả năng chuẩn bị lại. Giữ Free, không đăng ký dịch vụ tính phí nếu hết hạn mức. |

## Kiểm tra hiến chương và quy ước

Hiến chương Spec Kit trong repo hiện là mẫu chưa phê duyệt. Các căn cứ áp dụng là quy ước Git của repo, đặc tả 001–004 và giới hạn Free đã chốt. Nhánh triển khai xuất phát từ `develop`, mở PR vào `develop` và chỉ chọn SHA đã merge, đã kiểm chứng cho deploy demo. Mọi truy vấn đơn và vé tiếp tục lấy chủ từ người đăng nhập. Dữ liệu thử đi vào project demo đã nhận diện và được đối chiếu theo ID của lượt.

Sau thiết kế, các điểm trên được giữ qua [hợp đồng demo](contracts/demo-deployment.md). Bộ dữ liệu kế thừa schema và quan hệ hiện có, phần chuẩn bị chạy ngoài ứng dụng, tiền và vé vẫn qua luồng 001–003.

## Cấu trúc dự kiến

```text
Dockerfile                         # Build Node, đóng gói JDK, chạy JRE
.dockerignore                      # Loại tệp cục bộ và credential khỏi context
backend/src/main/resources/
  application-demo.yaml            # Cổng, giới hạn và thiết lập môi trường demo
backend/src/main/java/vn/eventbooking/
  booking/api/BookingSecurity.java  # Trang và asset công khai có giới hạn
  demo/api/DemoHealthController.java
  payment/                         # Bật checkout mô phỏng trong profile demo
backend/src/test/java/vn/eventbooking/
  DemoProfileTest.java             # Quyền truy cập và phạm vi mock theo profile
frontend/e2e/
  render-demo.spec.ts               # Kịch bản opt-in trên URL đã triển khai
frontend/integration/
  render-demo.config.ts             # Dùng URL đã triển khai và không tự chạy Vite
scripts/demo/
  Invoke-DemoData.ps1                # Seed, verify hoặc dọn đúng một lượt
  seed.sql
  verify.sql
  cleanup.sql
specs/004-shared-demo/
  spec.md
  plan.md
  research.md
  data-model.md
  contracts/demo-deployment.md
  quickstart.md
  tasks.md
```

`backend/target` và `frontend/dist` là đầu ra build. Dữ liệu sự kiện, chứng từ và vé lưu trên Supabase. Manifest lượt chạy và bằng chứng tạm có thể lưu cục bộ trước khi đưa số liệu đã lược bỏ bí mật vào PR.

## Mốc và điều kiện qua mốc

| Mốc | Task | Bàn giao và cách kiểm |
|---|---|---|
| 1 · Đóng gói và kiểm cục bộ | T001–T006 | Profile demo, gói Docker, login công khai đúng phạm vi, API bảo vệ quyền chủ đơn. Maven/Vitest/build đạt. Chạy image trong 512 MB với PostgreSQL test và kiểm `/healthz`, assets, 401, checkout mô phỏng. |
| 2 · Chuẩn bị môi trường và URL | T007–T010 | Project Free riêng, hai tài khoản thử, Flyway đến V4, seed/đối chiếu/dọn theo ID. Deploy SHA lên Free và xác nhận trang, API, Auth và database từ Internet. |
| 3 · Mua vé và tranh A01 | T011–T015 | Hai khách cùng link. Lan mua rồi tìm lại đúng mã vé. Ca tranh chạy trên dữ liệu riêng, đúng một người giữ A01, người thua xem được suất khác và chọn được A02. |
| 4 · Hết hạn, quyền riêng tư và lượt thứ hai | T016–T021 | Lan thấy đơn hết hạn và 0 vé, Minh giữ lại A01. Kiểm link cũ, Back, mất phiên và mất kết nối. Chạy hồi quy thu muộn riêng. Cùng URL chạy lại ba ca trên bộ dữ liệu mới. |
| 5 · Bàn giao | T022–T023 | Tổng hợp AC-01–AC-11 và SC-01–SC-06, URL, SHA, Flyway và bằng chứng dọn dữ liệu. Chỉ đánh dấu chặng 4 hoàn thành khi tiêu chí đạt. |

## Giới hạn Free và cách xử lý

- Chọn Free Web Service và build mặc định. Dùng workspace không gắn phương thức thanh toán cho demo 0 đồng để vượt hạn mức dẫn tới tạm dừng thay vì tính thêm phí. Nếu tài khoản yêu cầu bật thanh toán hoặc hết suất Supabase Free, dừng bước cấp tài nguyên và ghi rõ để người phụ trách quyết định. [Hạn mức Render](https://render.com/docs/free#monthly-usage-limits) · [Giới hạn Supabase Free](https://supabase.com/docs/guides/platform/billing-faq#how-many-free-projects-can-i-have)
- Mở URL kiểm tra trước buổi thử và ghi nhận thời gian khởi động. Render Free có thể ngủ sau 15 phút rảnh. Kiểm tra Supabase active trước buổi thử vì project Free ít hoạt động có thể bị tạm dừng. [Render Free](https://render.com/docs/free#spinning-down-on-idle) · [Supabase project pausing](https://supabase.com/docs/guides/platform/free-project-pausing)
- Deploy thủ công từ SHA đã merge và đã qua kiểm chứng, tắt auto-deploy. Khi cần quay lui, dùng SHA hoặc artifact demo trước đã kiểm tương thích với schema hiện tại. Nếu chưa có bản ổn định, tạm ngừng chia sẻ link và sửa qua PR. Cơ sở dữ liệu tiếp tục lưu kết quả đã ghi. [Deploy theo SHA](https://render.com/docs/deploys#deploying-a-specific-commit) · [Rollback Render](https://render.com/docs/rollbacks)

[Căn cứ lựa chọn](research.md) · [Mô hình dữ liệu demo](data-model.md) · [Hợp đồng triển khai](contracts/demo-deployment.md) · [Kịch bản Lan và Minh](quickstart.md) · [Danh sách task](tasks.md)
