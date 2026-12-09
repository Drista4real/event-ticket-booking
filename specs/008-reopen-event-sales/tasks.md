# 008 · Task triển khai và nghiệm thu

Thực hiện theo bốn mốc của [kế hoạch](plan.md). Mỗi task kiểm hành vi mới bắt đầu bằng ca thất bại vì đúng lý do, sau đó chạy lại khi triển khai. Các đường dẫn Java bên dưới dùng `main/` cho `backend/src/main/java/vn/eventbooking/` và `test/` cho `backend/src/test/java/vn/eventbooking/`. Tên tệp mới là vị trí dự kiến.

## Mốc 1 · Nâng V7 và bảo toàn hành vi đang chạy

### Chuẩn bị dữ liệu

- [x] T001 Chuẩn bị hai sự kiện trùng tên, dữ liệu dừng V7, một đơn và vé cũ cùng các suất mở, đóng, qua giờ. Dùng `backend/src/test/resources/fixtures/event-sales-v7.sql` cho nâng cấp và `test/AdminEventsFixture.java` cho hồi quy ứng dụng.

### Nền tảng backend và hồi quy giao diện

- [x] T002 Viết ca nâng V7 có dữ liệu lên V8 trong `test/EventSalesDecisionSchemaTest.java`. So sánh từng dòng trước/sau, giữ nguyên vé đối chứng, kiểm khóa ghép, quyền đọc/thêm của runtime và quyền của role trình duyệt. Ghim ca riêng V6→V7 của `test/AdminSchemaTest.java` về đúng phiên bản cần kiểm.
- [x] T003 Tạo `backend/src/main/resources/db/migration/V8__version_event_sales_decisions.sql`. Chuyển V7, áp khóa, ràng buộc, thu quyền mặc định và ghi cách cấp quyền runtime trong `specs/008-reopen-event-sales/quickstart.md`. Thực hiện định nghĩa [data-model.md](data-model.md) cho `Decision.event_id`, `Decision.revision`, `Decision.kind`, `Decision.admin_subject`, `Decision.decided_at`, `Decision.reason`.
- [x] T004 Tại `main/admin/AdminStopSalesService.java`, `main/admin/AdminEventsQuery.java`, `main/catalog/CatalogQuery.java`, `main/inventory/SessionSeatRepository.java` và `main/booking/persistence/BookingWriter.java`, thống nhất đọc quyết định cuối, chuyển lệnh dừng sang ghi nhật ký trong giao dịch có khóa. Rà các truy vấn và fixture ghi trực tiếp bảng V7. Kiểm STOP từ V7 trong `test/EventSalesDecisionSchemaTest.java`. Kiểm danh mục, link cũ, ảnh bìa, giữ ghế và cờ trên đơn theo quyết định mới nhất trong `test/StoppedEventCatalogTest.java`.
- [x] T005 Chạy lại `test/AdminStopSalesTest.java`, `test/StopSalesHoldRaceTest.java`, `test/StoppedEventPaymentTest.java`, `frontend/src/admin/StopSales.test.tsx` và `frontend/e2e/admin-events.spec.ts`. Xác minh V8 vẫn trả đúng các phản hồi 007 và hiển thị đúng workshop đã dừng. [Kết quả kiểm thử](quickstart.md#kết-quả-mốc-1--t001t005)

**Đạt mốc** khi nâng được V7 có dữ liệu, số quyết định cũ khớp từng sự kiện, vé cũ tra được và luồng ngừng bán của 007 qua hồi quy.

## Mốc 2 · Admin mở lại workshop và chỉ các suất hợp lệ nhận khách (US1)

- [x] T006 [P] [US1] Viết ca API trong `test/AdminReopenSalesApiTest.java` cho AC-01–03. Kiểm mã đầy đủ, hai workshop, xem trước ba suất, quyền 401/403/404, lý do trắng, hủy, xác nhận đúng giờ bắt đầu và sự kiện chỉ có suất đóng.
- [x] T007 [P] [US1] Viết ca form trong `frontend/src/admin/ReopenSales.test.tsx` theo [hợp đồng](contracts/event-sales.md). Đối chiếu mã, chủ, lịch, lý do, nút hủy, gửi revision, xử lý 409 và đọc lại khi mất phản hồi hoặc đổi phiên.
- [x] T008 [US1] Trong `main/admin/AdminStopSalesService.java` thực hiện lệnh mở và dừng theo revision, kể cả lệnh dừng 007 chỉ có lý do. Lấy khóa sự kiện, đọc phiên bản ở câu lệnh mới, kiểm đồng hồ và trạng thái suất tại lúc quyết định. Chỉ ghi khi có chuyển trạng thái. Kiểm ca gửi lại, lệnh cũ và dừng lần hai theo hợp đồng.
- [x] T009 [US1] Mở rộng `main/admin/AdminEventsQuery.java` và `main/admin/AdminEventsController.java` để trả revision, điều kiện riêng từng suất tại cùng thời điểm, bảo vệ lệnh mở qua AdminAccess và trả đúng 201/200/400/409. Tính theo trạng thái suất và giờ bắt đầu kể cả khi trống 0 ghế.
- [x] T010 [US1] Thêm form trong `frontend/src/admin/ReopenSales.tsx`, tích hợp `frontend/src/admin/AdminArea.tsx` và `frontend/src/admin/StopSales.tsx`. Cả hai thao tác dùng đúng phiên bản đã xem, hiển thị giờ Việt Nam, lỗi trường và kết quả đọc lại. Xóa trạng thái form khi đổi sự kiện hoặc tài khoản.
- [x] T011 [US1] Trong `test/StoppedEventCatalogTest.java` kiểm danh sách, chi tiết, ảnh, danh mục cũ, suất và ghế trước/sau mở, cả sự kiện trùng tên, phạm vi demo và hai suất bị loại. Đối chiếu `main/catalog/CatalogQuery.java` để danh sách giờ khách có thể chọn phản ánh suất đủ điều kiện.
- [x] T012 [US1] Tích hợp `frontend/e2e/admin-events.spec.ts` với trang chủ và link ghế đã mở sẵn. Kiểm admin thấy đúng suất, Minh giữ được ở 19:00 và nhận từ chối ở hai suất khác sau khi làm mới hoặc gửi từ trang cũ.

**Đạt mốc** khi AC-01–03 và SC-01 qua. Kiểm riêng một suất toàn ghế đang giữ và một suất đã bán hết, cả hai sự kiện vẫn có thể mở lại nếu suất còn đủ điều kiện.

## Mốc 3 · Bảo vệ đơn, vé và lượt giữ đang tranh chấp (US2)

- [x] T013 [P] [US2] Thêm AC-04–05 vào `test/StoppedEventPaymentTest.java`. Kiểm giá 150.000 đ, hạn gốc, đúng một vé khi Lan trả trong hạn. Ở lượt độc lập kiểm Lan 0 vé khi thu muộn, khoản đối soát, mã đơn và chủ lượt giữ mới của Minh, vé mua từ trước còn tra được.
- [x] T014 [P] [US2] Mở rộng `test/StopSalesHoldRaceTest.java` cho AC-06. Ép cả hai thứ tự bằng hai giao dịch PostgreSQL và điểm đợi có timeout. Xác minh 0 hoặc 1 đơn đúng theo thứ tự và kiểm lại giờ nếu phải đợi khóa đến khi bắt đầu suất.
- [x] T015 [US2] Đối chiếu các ca trên với `main/booking/application/SeatHoldService.java`, `main/inventory/SessionSeatRepository.java`, `main/booking/persistence/BookingWriter.java`. Duy trì thứ tự khóa sự kiện, suất, ghế và thời điểm kiểm giá/hạn hiện có. Kiểm tổng trống/giữ/bán từng suất tại cùng thời điểm trong `test/OrganizerStatsTest.java`.
- [x] T016 [P] [US2] Kiểm web khách trong `frontend/src/catalog/HoldFlow.test.tsx` và `frontend/src/payments/Checkout.test.tsx` cho trang ghế cũ, A01 đang giữ/đã bán, đơn hết hạn đã mở lại sự kiện và khoản thu muộn. Chỉnh trang liên quan nếu kết quả khác hợp đồng.
- [x] T017 [US2] Bổ sung hành trình Lan và Minh ở `frontend/e2e/admin-events.spec.ts`. Kiểm mã đơn, vé, giá, hạn và quay lại cùng URL sau mở, sau đó đối chiếu số đơn thực bằng kiểm thử PostgreSQL của T013–T014.

**Đạt mốc** khi AC-04–06 và SC-02 qua. Với AC-05, ghi được cả 0 vé trên đơn Lan và chủ lượt giữ hiện tại là Minh.

## Mốc 4 · Tra lịch sử hai chu kỳ và nghiệm thu tích hợp (US3)

- [ ] T018 [P] [US3] Trong `test/AdminSalesHistoryTest.java`, dựng AC-07–08 với hai admin độc lập, hai lý do, phát lại sau mất phản hồi, dừng lần 2 rồi gửi xác nhận cũ. Kiểm số dòng, người thắng, thời điểm và lý do ở mỗi revision.
- [ ] T019 [P] [US3] Viết ca cho `frontend/src/admin/AdminArea.test.tsx` và `frontend/src/admin/ReopenSales.test.tsx`. Mở lại trang sau đăng nhập, đọc đủ quyết định V7 và 008, báo đã mở khi gửi trùng, buộc xem lại khi xác nhận cũ.
- [ ] T020 [US3] Tại `main/admin/AdminEventsQuery.java`, trả danh sách lịch sử đầy đủ, thứ tự ổn định, thống nhất với revision và thống kê ghế của chi tiết. Kiểm không nhân số suất hoặc số ghế khi có bốn quyết định. Kiểm quyền đọc lịch sử kể cả truy cập trực tiếp.
- [ ] T021 [US3] Hoàn thiện lịch sử trong `frontend/src/admin/AdminArea.tsx` và hành trình hai chu kỳ trong `frontend/e2e/admin-events.spec.ts`. Mỗi dòng có loại, người, giờ và lý do. Chỉ xác nhận mới sau khi tải lại mới được mở lần hai.

### Nghiệm thu và bàn giao

- [ ] T022 Chạy Maven verify, Vitest, Vite build và Playwright theo `specs/008-reopen-event-sales/quickstart.md`. Ghi SHA và kết quả riêng cho hồi quy 001/002/005/006/007, đường dẫn cũ và AC-06 dùng hai giao dịch thật.
- [ ] T023 Theo `specs/008-reopen-event-sales/quickstart.md`, kiểm trước/sau Flyway V8 trên Supabase dev có quyết định V7 và vé đối chứng. Kiểm bằng role runtime và role trình duyệt, đăng nhập hai admin, Mai, Lan và Minh, chạy các ca dev.
- [ ] T024 Ghi kết quả AC-01–08, SC-01–03 và ca biên vào `specs/008-reopen-event-sales/quickstart.md`. Ghi phần kiểm ở máy, phần qua dev, dọn đúng lượt và đối chiếu lại dữ liệu ngoài lượt.

**Đạt mốc** khi lịch sử AC-07–08 cho đúng 2 rồi 4 dòng, SC-03 qua, cả ba tiêu chí thành công có bằng chứng và hoàn tất kiểm dữ liệu sau dọn.

## Phụ thuộc và đối chiếu

T001 → T002 → T003–T005 tạo nền V8. T006 và T007 có thể viết song song theo cùng hợp đồng. Hoàn thành T008–T012 trước hành trình khách. T013, T014 và T016 kiểm các lớp độc lập. T018 và T019 độc lập sau khi hợp đồng lệnh mở đã ổn định. T022–T024 dùng bản tích hợp đủ ba tình huống. Chỉ mốc 2 trở đi mới có luồng admin mở lại để tự thử.

| Yêu cầu | Task chính | Tiêu chí kiểm |
|---|---|---|
| FR-01 · Quyền và xác nhận | T006–T010, T012, T020 | AC-01, AC-02 |
| FR-02 · Điều kiện tại từng thời điểm | T006, T008–T012, T014–T015 | AC-01, AC-03, AC-06 |
| FR-03 · Trang công khai và link cũ | T004–T005, T011–T012, T014, T016–T017 | AC-01, AC-05, AC-06 |
| FR-04 · Đơn, ghế và vé | T001–T003, T013–T017 | AC-04, AC-05 và hai ca trống 0 ghế |
| FR-05 · Lịch sử và gửi lại | T002–T004, T008–T010, T018–T021 | AC-02, AC-03, AC-07, AC-08 |
| SC-01, SC-02, SC-03 | T012, T017, T021–T024 | Đúng sự kiện/suất, đúng số đơn/vé, đúng số quyết định |
