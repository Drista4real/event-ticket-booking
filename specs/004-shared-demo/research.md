# 004 · Căn cứ triển khai

## 1. Một dịch vụ Docker, một URL

- **Quyết định** · Dùng một Render Free Docker Web Service. Spring Boot phục vụ cả tệp React đóng gói và API. Ưu tiên Singapore nếu khả dụng trên cả hai dashboard.
- **Lý do** · Đường dẫn `/api/v1` của web vẫn cùng origin, thuận tiện cho việc chuyển host sau này. Docker cung cấp Java 25 và build Node 24 theo repo. Render cấp HTTPS và hostname `onrender.com`.
- **Phương án đã cân nhắc** · Tách static site và backend cần thêm định tuyến API hoặc CORS. Với hai khách, một tiến trình và một URL giúp kiểm và vận hành đơn giản hơn. [Docker trên Render](https://render.com/docs/docker) · [Vùng Render](https://render.com/docs/regions) · [Vùng Supabase](https://supabase.com/docs/guides/platform/regions)

## 2. Ngân sách và giới hạn máy chạy

- **Quyết định** · Giới hạn một Web Service Free và một project Supabase Free dành cho demo. Dùng workspace Render không có phương thức thanh toán nếu dịch vụ cho phép. Kiểm tra quota trước khi bật, dừng nếu cần trả tiền.
- **Lý do** · Render Free có 512 MB RAM, ngủ sau 15 phút rảnh và thường cần khoảng một phút để khởi động lại. Bandwidth và phút build có hạn mức workspace. Supabase Free có thể tạm dừng project ít hoạt động trong 7 ngày.
- **Cách kiểm** · Bắt đầu với JVM heap tối đa 256 MB, Hikari tối đa 3 kết nối và idle tối thiểu 0. Đo cả bộ nhớ tiến trình trong container giới hạn 512 MB và trên Render. Trong profile demo, để thao tác đọc/giữ ghế xử lý hạn gốc và tắt lịch quét nền để giảm truy vấn khi ít người thử. Nếu chạm giới hạn, thử chỉnh cấu hình trong gói Free và ghi kết quả trước khi xét lựa chọn khác. [Render Java](https://render.com/hosting/java) · [Hạn mức Render Free](https://render.com/docs/free) · [Supabase project pausing](https://supabase.com/docs/guides/platform/free-project-pausing)

## 3. Supabase riêng, quyền chạy tối thiểu

- **Quyết định** · Dùng project demo riêng nếu còn suất Free. Dùng Supabase Email/Password với hai tài khoản cấp sẵn và JWT ES256 hoặc RS256 của project demo. Tắt đăng ký công khai và đăng nhập ẩn danh. JDBC kết nối Session pooler IPv4 cổng 5432, dùng `verify-full` với CA Supabase.
- **Lý do** · Cách ly cả danh tính và dữ liệu demo khỏi project dev đã nghiệm thu 003. Cấu hình pooler do Dashboard cấp hỗ trợ runtime chỉ có IPv4. Tài khoản dịch vụ có quyền đọc/ghi nghiệp vụ trong `booking_app`. Flyway và seed dùng phiên vận hành từ máy người phụ trách.
- **Phương án đã cân nhắc** · Dùng lại project dev giảm một bước tạo project nhưng trộn nơi thử và nơi chia sẻ. Kế hoạch chọn project riêng. Khi hết quota Free, dừng và xác nhận với người dùng trước khi thay đổi hướng. [Giới hạn số project](https://supabase.com/docs/guides/platform/billing-on-supabase#free-plan) · [Kết nối PostgreSQL](https://supabase.com/docs/guides/database/connecting-to-postgres) · [SSL Supabase](https://supabase.com/docs/guides/platform/ssl-enforcement) · [Supabase Auth](https://supabase.com/docs/guides/auth/general-configuration)

## 4. Thanh toán mô phỏng cho khách đã đăng nhập

- **Quyết định** · Thêm profile `demo` cho thao tác mô phỏng thành công qua web. Tái dùng xác minh nội bộ, khóa giao dịch theo ghế và cấp vé theo kết quả 002. Hạn giữ đề xuất là 3 phút trên demo để hai khách thử ca hết hạn ngay trong một buổi.
- **Lý do** · 003 giới hạn cầu nối web trong `dev` và `test`. Profile riêng cho phép demo bật nút thanh toán qua luồng người mua mà vẫn giữ phần ký ở phía server, tắt endpoint nhận callback bên ngoài trong demo và giữ kiểm tra chủ đơn.
- **Phương án đã cân nhắc** · Profile `dev` thuận tiện để kiểm cục bộ. URL chia sẻ dùng profile chuyên biệt cho quyền của khách demo. Các ca FAILED, PENDING và thu muộn thực hiện bằng bài kiểm thử riêng, với đồng hồ thử và dữ liệu độc lập.

## 5. Cấu hình theo môi trường và triển khai theo SHA

- **Quyết định** · Build chỉ tiêu thụ ba biến công khai `VITE_*` đã liệt kê trong hợp đồng. JDBC và bí mật cổng được đặt ở môi trường chạy. Flyway chạy một lượt riêng từ image của SHA đã duyệt trên máy người phụ trách, sau đó Render chỉ chạy ứng dụng với quyền dịch vụ. Đặt HTTP health check `/healthz` và kiểm kết nối nghiệp vụ bằng smoke qua URL thật.
- **Lý do** · Render truyền biến môi trường cho Docker build dưới dạng build args. Dockerfile cần khai báo đúng các `ARG` công khai. Spring Boot phục vụ tệp từ classpath `/static`, còn Vite đóng gói giá trị công khai vào bundle. Tách bước Flyway giúp thông tin tài khoản migration ở lại môi trường vận hành.
- **Phương án đã cân nhắc** · Deploy tự động theo mọi thay đổi của nhánh có thể đổi bản demo giữa buổi. Dùng Manual Deploy theo SHA đã duyệt, ghi SHA trước và mới, và kiểm schema khi chọn bản quay lui. [Build args Render](https://render.com/docs/docker-secrets#environment-variables-in-docker-builds) · [Biến môi trường Vite](https://vite.dev/guide/env-and-mode.html) · [Tệp tĩnh Spring Boot](https://docs.spring.io/spring-boot/reference/web/servlet.html#web.servlet.spring-mvc.static-content) · [Health checks](https://render.com/docs/health-checks) · [Manual deploy](https://render.com/docs/deploys#deploying-a-specific-commit)
