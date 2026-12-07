# 004 · Task triển khai và nghiệm thu

Căn cứ [đặc tả đã duyệt](spec.md), [kế hoạch](plan.md), [mô hình dữ liệu](data-model.md), [hợp đồng](contracts/demo-deployment.md) và [quickstart](quickstart.md). Đường dẫn file code tính từ gốc repo. `[P]` đánh dấu công việc có thể làm song song khi đã đủ phụ thuộc.

## Mốc 1 · Đóng gói và kiểm cục bộ

### Giai đoạn 1 · Chuẩn bị

- [ ] T001 Tạo nhánh triển khai `feature/*` từ `develop`. Đọc baseline CI ở `.github/workflows/ci.yml`. Chạy Maven verify, Vitest, Vite build và Playwright smoke hiện có theo `specs/004-shared-demo/quickstart.md`. Ghi SHA và kết quả nền.

### Giai đoạn 2A · Nền tảng ứng dụng

- [ ] T002 [P] Viết trước `backend/src/test/java/vn/eventbooking/DemoProfileTest.java` cho login/assets công khai, `/healthz` tối thiểu, JWT thiếu trả 401, khách khác trả 404, mô phỏng chỉ chạy đúng phạm vi và callback ngoài trả 404 trong demo. Kiểm lại profile dev/test và prod. Quan sát test mới thất bại trước khi sửa backend.
- [ ] T003 Triển khai `backend/src/main/resources/application-demo.yaml`, `backend/src/main/java/vn/eventbooking/booking/api/BookingSecurity.java`, `backend/src/main/java/vn/eventbooking/demo/api/DemoHealthController.java` và cầu nối trong `backend/src/main/java/vn/eventbooking/payment/`. Bind cổng Render, cấu hình pool nhỏ, bật checkout nội bộ của chủ đơn, tắt callback ngoài và giữ Flyway tắt theo mặc định trên demo. Theo [data-model.md](data-model.md) cho `DemoOrder.expiresAt` và `DemoOrder.status`. Chạy T002 và hồi quy 001–003.
- [ ] T004 [P] Tạo `Dockerfile` nhiều stage và `.dockerignore`. Build theo lockfile frontend, đóng gói `frontend/dist` tại classpath `/static` trong JAR. Chỉ khai báo ba build args Vite công khai theo hợp đồng. Gắn CA Supabase đã xác minh vào phần runtime bên ngoài thư mục phục vụ tĩnh. Loại `.env` và tệp credential khỏi context. Kiểm tra build thiếu cấu hình public báo lỗi và image/bundle không chứa bí mật.
- [ ] T005 Build image rồi chạy giới hạn 512 MB với PostgreSQL thử đã áp dụng Flyway, dùng fixture `backend/src/test/resources/fixtures/seat-selection-demo.sql`. Từ URL cục bộ chạy smoke login/assets, 401, `/healthz` và giữ/checkout, theo `specs/004-shared-demo/quickstart.md`. Ghi RAM lúc boot và lúc hai phiên hoạt động.
- [ ] T006 Chạy Maven verify, Vitest, Vite build và Playwright mặc định trên SHA ứng viên, ghi vào `specs/004-shared-demo/quickstart.md`. Mở PR mốc đóng gói vào `develop` để duyệt trước khi dùng SHA đó làm bản demo.

## Mốc 2 · Chuẩn bị môi trường và URL

### Giai đoạn 2B · Nền tảng dữ liệu và vận hành

- [ ] T007 [P] Xác nhận còn quota Free, tạo project demo riêng và hai tài khoản khách qua Supabase Auth sau khi kế hoạch được duyệt. Tắt đăng ký công khai và đăng nhập ẩn danh, lấy issuer/JWKS, publishable key và thông tin pooler. Kiểm hai tài khoản đăng nhập được và khác danh tính. Ghi ref, phiên bản nền và cách cấp riêng thông tin theo `specs/004-shared-demo/quickstart.md`. Áp dụng [data-model.md](data-model.md) cho `DemoRun.projectRef`, `DemoGuest.role` và `DemoGuest.userId`.
- [ ] T008 [P] Trong `scripts/demo/Invoke-DemoData.ps1`, `scripts/demo/seed.sql`, `scripts/demo/verify.sql` và `scripts/demo/cleanup.sql`, làm seed/verify/preview/dọn theo đúng ref và manifest. Viết và kiểm trước các ca ref sai, manifest sai, seed lặp và preview không ghi trên database thử. Kiểm đối chứng ngoài fixture sau dọn. Mở PR công cụ dữ liệu vào `develop` để duyệt. Áp dụng [data-model.md](data-model.md) cho `DemoRun.projectRef`, `DemoRun.runId`, `DemoRun.manifest`, `DemoEvent.scenario`, `DemoEvent.eventId`, `DemoSession.startsAt`, `DemoSeat.seatNumber`, `DemoSeat.price`, `DemoSeat.currentBookingId` và `DemoOrder.ticketCount`.
- [ ] T009 Dùng image theo `Dockerfile` của SHA ứng viên đã merge và kiểm chứng để chạy Flyway V1–V4 qua TLS từ máy người phụ trách. Cấp tài khoản runtime riêng với quyền nghiệp vụ trong `booking_app` và kiểm quyền truy cập. Chạy seed T008 cho manifest đầu tiên, kiểm ba ca độc lập và ghi phiên bản schema cùng cách cấp cấu hình ở `specs/004-shared-demo/quickstart.md`.
- [ ] T010 Tạo một Render Free service chạy `Dockerfile` từ gốc repo, ưu tiên Singapore, tắt auto-deploy và chọn SHA đã merge chứa cấu hình demo cùng công cụ dữ liệu. Gắn `/healthz`, cấp runtime và build args theo `specs/004-shared-demo/contracts/demo-deployment.md`. Kiểm HTTPS, login/assets, hai JWT demo và kết nối qua pooler từ URL thật. Ghi URL, SHA, gói và kết quả vào `specs/004-shared-demo/quickstart.md`.

## Mốc 3 · Cùng vào demo, mua vé và tranh A01

### Giai đoạn 3 · US1 · Mở cùng đường dẫn và thử mua vé

Kiểm độc lập với hai phiên trình duyệt mới và bộ dữ liệu **Mua vé**.

- [ ] T011 [US1] Tạo `frontend/integration/render-demo.config.ts` và khung `frontend/e2e/render-demo.spec.ts` chạy opt-in trên URL HTTPS đã triển khai. Đọc tên sự kiện từ manifest, tách hai browser context, cấu hình thời gian chờ cold start, che thông tin đăng nhập trong đầu ra. Loại spec này khỏi suite mặc định tại `frontend/playwright.config.ts`.
- [ ] T012 [US1] Trong `frontend/e2e/render-demo.spec.ts` kiểm AC-01 và AC-02. Hai khách đăng nhập từ cùng URL, xem hai suất và giá. Lan giữ rồi trả mô phỏng trước hạn, thấy trạng thái tiền, đơn xác nhận và đúng 1 vé. Đối chiếu chủ đơn, ghế SOLD, tiền VND và chứng từ bằng `scripts/demo/verify.sql`.
- [ ] T013 [US1] Trong `frontend/e2e/render-demo.spec.ts` kiểm AC-03. Mở hồ sơ mới, Lan tìm đúng mã vé từ URL gốc. Minh thấy 0 đơn/vé của Lan. Kiểm tải lại chi tiết và đối chiếu mã vé theo `specs/004-shared-demo/quickstart.md`.

### Giai đoạn 4 · US2 · Hai khách tranh một ghế

Kiểm độc lập với bộ dữ liệu **Tranh ghế**, kể cả khi ca mua chưa chạy.

- [ ] T014 [US2] Trong `frontend/e2e/render-demo.spec.ts`, cho Lan và Minh đọc cùng ảnh chụp A01 còn trống ở suất 19:00 rồi bấm giữ gần đồng thời. Kiểm một 201, một 409 `SEAT_HELD`, tên ghế và thông báo trên web theo AC-04.
- [ ] T015 [US2] Kiểm AC-05 trong `frontend/e2e/render-demo.spec.ts`. Người thua chuyển sang suất 21:00 thấy A01 độc lập, quay lại chọn A02. Chạy `scripts/demo/verify.sql` để đối chiếu một chủ A01 đúng suất và 0 đơn từ yêu cầu thua, giới hạn theo manifest.

## Mốc 4 · Hết hạn, quyền riêng tư và lượt thứ hai

### Giai đoạn 5 · US3 · Chờ hết hạn và giữ lại ghế

Kiểm độc lập với bộ **Hết hạn**, dùng đúng đồng hồ của dịch vụ demo.

- [ ] T016 [US3] Trong `frontend/e2e/render-demo.spec.ts`, kiểm AC-06 và AC-07. Giữ A01, mở lại trước hạn, thử xung đột trước hạn và chờ đến hạn gốc. Minh giữ lại A01, Lan đọc lại đơn EXPIRED với 0 vé. Dùng `scripts/demo/verify.sql` đối chiếu đơn Lan và chủ ghế Minh.
- [ ] T017 [P] [US3] Chạy riêng hồi quy AC-11 bằng `backend/src/test/java/vn/eventbooking/SupabaseWebBookingIT.java` theo quickstart 003 trên project dev được phép. Dùng dữ liệu riêng và đồng hồ thử để xác nhận mã lần thanh toán, 0 vé, khoản cần đối soát và chủ mới của ghế. Ghi bằng chứng vào `specs/004-shared-demo/quickstart.md`.

### Giai đoạn 6 · US4 · Chia sẻ an toàn và chạy lại

Kiểm độc lập bằng hai khách và một bộ dữ liệu có đơn đã chuẩn bị qua web.

- [ ] T018 [US4] Trong `frontend/e2e/render-demo.spec.ts` kiểm AC-08 ở phiên chưa đăng nhập, link cũ và Back sau Lan đăng xuất rồi Minh đăng nhập. Xác nhận 0 thông tin đơn/vé/thanh toán của Lan, và link cũ trả 404 ở API chi tiết.
- [ ] T019 [US4] Trong `frontend/e2e/render-demo.spec.ts` kiểm riêng các ca AC-10 gồm sai mật khẩu, phiên bị từ chối và lỗi mạng. Khôi phục rồi so sánh mã đơn và số vé với trước gián đoạn. Dùng `scripts/demo/verify.sql` xác nhận không phát sinh đơn/vé do tải lại.
- [ ] T020 [US4] Chạy thử AC-09 bằng manifest thứ hai trên cùng URL sau khi kết thúc lượt đầu. So sánh bản ghi đối chứng và lượt đầu trước/sau seed lần hai. Chạy lại ba ca, xem preview rồi dọn fixture được chọn bằng `scripts/demo/Invoke-DemoData.ps1`. Kiểm đối chứng ngoài fixture và 0 hàng còn lại của lượt dọn. Ghi vào `specs/004-shared-demo/quickstart.md`.
- [ ] T021 [US4] Đo một lần quay lại URL sau khi Render idle và xác nhận đạt mục tiêu 120 giây để tới trang login. Ghi lỗi nếu Supabase không active hoặc Render vượt giới hạn. Kiểm khả năng khôi phục theo SHA trước nếu đã có bản tương thích và ghi quy trình ở `specs/004-shared-demo/quickstart.md`.

## Mốc 5 · Tổng hợp và bàn giao

### Giai đoạn 7 · Kiểm chéo và hoàn tất

- [ ] T022 Chốt bảng bằng chứng AC-01–AC-11 và SC-01–SC-06 tại `specs/004-shared-demo/quickstart.md`. Ghi URL HTTPS, SHA, Flyway, Free, số đơn/vé/chứng từ, kết quả dọn. Đối chiếu lượt Playwright với buổi hai khách tự thử, và ghi rõ ca nào còn thiếu bằng chứng.
- [ ] T023 Bàn giao URL và hướng dẫn cho người phụ trách tại `specs/004-shared-demo/quickstart.md`. Giữ một manifest sẵn sàng để mời bạn bè, cấp thông tin đăng nhập riêng. Cập nhật `docs/mvp-roadmap.md` sang hoàn thành khi mọi tiêu chí đạt và mở PR nghiệm thu vào `develop`.

## Phụ thuộc và thứ tự

- T001 → T002 → T003 và T001 → T004. T005 chờ T003, T004. T006 chờ T005.
- T007 và T008 có thể làm song song ở đầu mốc 2 sau khi kế hoạch được duyệt. T009 chờ T007 và hai PR của T006, T008 được duyệt và merge. T009 và T010 dùng cùng SHA đã kiểm chứng với Dockerfile, profile demo và công cụ dữ liệu.
- T011 là cấu hình chung cho các ca Playwright trên Render. T017 dùng bộ chạy riêng của 003. T012 → T013 dùng một đơn ca mua. T014 → T015 dùng ca tranh riêng, có thể chạy độc lập với ca mua. T016 dùng ca hết hạn riêng, còn T017 chạy song song trên project kiểm thử và fixture riêng.
- T018/T019 dùng chung file Playwright nên sửa lần lượt. T020 chạy sau khi các ca trên đã sẵn sàng. T021 kiểm riêng trạng thái dịch vụ sau khi môi trường ổn định. T022/T023 chờ bằng chứng đủ.
- Trình tự bàn giao là kiểm cục bộ, có URL hoạt động, chạy mỗi ca trên fixture riêng, rồi nghiệm thu tổng hợp. Một ca có thể duyệt độc lập. MVP chỉ hoàn thành sau cả ba ca, kiểm riêng tư và lượt chạy lại đều đạt.

## Ma trận yêu cầu và bằng chứng

| Yêu cầu | Task | Ca và tiêu chí |
|---|---|---|
| FR-01 · Một URL HTTPS | T004, T005, T010–T012, T021 | AC-01, AC-09 · SC-01 |
| FR-02 · Hai danh tính và quyền chủ đơn | T002, T003, T007, T013, T018, T019 | AC-03, AC-08, AC-10 · SC-05 |
| FR-03 · Dữ liệu riêng theo ca và suất | T008, T009, T012, T014, T015, T020 | AC-01, AC-04, AC-05, AC-09 · SC-01, SC-03, SC-06 |
| FR-04 · Thanh toán mô phỏng và tìm lại vé | T002, T003, T012, T013 | AC-02, AC-03 · SC-02 |
| FR-05 · Tranh ghế, hết hạn, thu muộn | T003, T014–T017 | AC-04–AC-07, AC-11 · SC-03, SC-04 |
| FR-06 · Hướng dẫn và thử lại an toàn | T008, T020, T022, T023 | AC-01–AC-09 · SC-01–SC-06 |
| FR-07 · Xử lý gián đoạn | T013, T019 | AC-10 · bằng chứng khôi phục trong T022 |
