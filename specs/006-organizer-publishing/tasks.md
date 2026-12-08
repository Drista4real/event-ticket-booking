# 006 · Task triển khai và điều kiện nghiệm thu

Duyệt và bàn giao lần lượt bốn mốc. **US1** là soạn sự kiện, **US2** là xuất bản và mua vé, **US3** là theo dõi ghế. Các đường dẫn dưới đây tính từ gốc repo. Trong mỗi mốc, chạy test mới để thấy đúng lỗi trước khi triển khai và chạy lại sau khi hoàn tất. [Kế hoạch](plan.md) · [Đặc tả](spec.md) · [Cách chạy](quickstart.md)

## Mốc 1 · Tạo và mở lại bản nháp

- [ ] T001 [P] [US1] **Test backend.** Trong `backend/src/test/java/vn/eventbooking/OrganizerSchemaTest.java`, chạy V5 với đơn/vé cũ và ba loại visibility rồi nâng lên V6. Kiểm tra khóa chủ, khóa bản soạn, dữ liệu cũ và tra cứu vé sau migration.
- [ ] T002 [P] [US1] **Test backend.** Viết `backend/src/test/java/vn/eventbooking/OrganizerDraftApiTest.java` cho capabilities, tạo/chỉnh sửa nháp chỉ với tên, danh sách sau đăng nhập lại, Mai/An mở chéo ID, khách và phiên thiếu/hết hạn. Kiểm cả đọc và ghi.
- [ ] T003 [P] [US1] **Test frontend.** Trong `frontend/src/organizer/OrganizerArea.test.tsx`, kiểm đường vào theo quyền, tạo rồi mở lại nháp, đổi tài khoản khi phản hồi Mai về chậm, Back và link cũ.
- [ ] T004 [US1] **Backend.** Thêm bảng tổ chức, sự kiện soạn, suất soạn và ảnh vào `backend/src/main/resources/db/migration/V6__create_organizer_workspace.sql`. Theo [data-model.md](data-model.md) cho `Organizer.subject`, `Event.id`, `Event.owner`, `Event.state`, `Event.name`, `Event.description`, `Event.location`, `Slot.id`, `Slot.startsAt`, `Slot.seatCount`, `Slot.priceVnd`, `Cover.content`. Giữ schema riêng ngoài quyền ghi trực tiếp của tài khoản khách.
- [ ] T005 [US1] **Backend.** Triển khai capabilities và API danh sách/tạo/đọc/sửa tại `backend/src/main/java/vn/eventbooking/organizer/OrganizerEventsController.java` với lớp nghiệp vụ cùng package. Lấy chủ từ phiên, lọc theo chủ ở truy vấn, khóa bản ghi trước khi sửa. Hướng dẫn gán hai UUID thử trên dev trong `specs/006-organizer-publishing/quickstart.md`.
- [ ] T006 [US1] **Frontend.** Nối điều hướng theo quyền trong `frontend/src/auth/App.tsx`, thêm `frontend/src/organizer/OrganizerArea.tsx` cho danh sách, tạo, sửa tên/mô tả/địa điểm. Mở lại khi đăng nhập, xóa dữ liệu cũ và bỏ qua phản hồi của tài khoản trước.

**Duyệt mốc** bằng AC-01, AC-03 và phần dữ liệu cũ của AC-10. Mai mở lại được bản nháp, chỉ chủ sửa được. Đây là phần đầu có thể demo độc lập.

## Mốc 2 · Hoàn chỉnh bản soạn

- [ ] T007 [P] [US1] **Test backend.** Kiểm thay ảnh an toàn khi tải lỗi, loại/kích thước ảnh, ảnh riêng tư và nested ID khác chủ trong `backend/src/test/java/vn/eventbooking/OrganizerCoverTest.java`.
- [ ] T008 [P] [US1] **Test backend.** Trong `backend/src/test/java/vn/eventbooking/OrganizerSlotsTest.java`, kiểm thêm/sửa/bỏ suất, dữ liệu thiếu và đầu vào sai, đọc thử nháp bằng catalog công khai/legacy/demo, thử giữ ghế khi biết ID nháp và đếm số đơn mới.
- [ ] T009 [P] [US1] **Test frontend.** Tạo `frontend/src/organizer/EventEditor.test.tsx` cho tải ảnh bị ngắt, báo lỗi và giữ dữ liệu đã lưu, nhập hai giờ Việt Nam, sửa số ghế và bỏ một suất.
- [ ] T010 [US1] **Backend.** Thêm đọc/ghi ảnh ở `backend/src/main/java/vn/eventbooking/organizer/OrganizerCoverController.java`. Kiểm chủ rồi mới trả byte, xác thực file, thay ảnh và phiên bản trong một giao dịch. Áp dụng [data-model.md](data-model.md) cho `Cover.content`.
- [ ] T011 [US1] **Backend.** Triển khai CRUD suất trong `backend/src/main/java/vn/eventbooking/organizer/OrganizerSlotsController.java`. Ràng buộc ID suất với sự kiện của chủ, khóa sự kiện khi ghi. Áp dụng [data-model.md](data-model.md) cho `Slot.id`, `Slot.startsAt`, `Slot.seatCount`, `Slot.priceVnd`.
- [ ] T012 [US1] **Frontend.** Hoàn thiện `frontend/src/organizer/EventEditor.tsx` với form giờ, số ghế, giá và file ảnh. Hiển thị các số ghế dự kiến từng suất, trạng thái lưu và lỗi sát ô nhập. Phân biệt dữ liệu đang sửa với bản đã lưu.

**Duyệt mốc** bằng AC-02, AC-04, AC-05 và phần quyền sửa ảnh/suất của AC-03. Mai mở lại thấy A01–A20 ở suất đầu, A01–A12 ở suất sau và ảnh cũ sau lần tải lỗi.

## Mốc 3 · Mở bán và đặt vé qua web khách

- [ ] T013 [P] [US2] **Test backend.** Viết `backend/src/test/java/vn/eventbooking/OrganizerPublishTest.java` cho đủ tất cả lỗi AC-06, thời điểm bằng giờ bắt đầu, suất thứ hai sai, lỗi giữa giao dịch, hai lần publish đồng thời, sửa lịch đang chờ khóa và quyền xuất bản của An.
- [ ] T014 [P] [US2] **Test tích hợp.** Trong `backend/src/test/java/vn/eventbooking/OrganizerCatalogBookingTest.java`, kiểm hợp đồng catalog/ảnh công khai, hai giá khác nhau, mua A01 đúng một vé qua 001/002, link cũ và vé cũ. Kiểm mọi trường bị khóa ngay khi xuất bản và sửa mô tả/ảnh sau bán.
- [ ] T015 [P] [US2] **Test frontend.** Trong `frontend/src/organizer/PublishEvent.test.tsx` và `frontend/src/catalog/Catalog.test.tsx`, thử còn thay đổi chưa lưu, lỗi thuộc một suất, double-click, mất phản hồi, khóa chỉnh sửa và mở chi tiết công khai có/thiếu ảnh.
- [ ] T016 [US2] **Backend.** Thêm nghiệp vụ publish ở `backend/src/main/java/vn/eventbooking/organizer/OrganizerPublishingService.java`. Trong một giao dịch, khóa sự kiện, kiểm chủ/trạng thái, đọc lại giờ và tất cả các suất, tạo sự kiện PUBLIC và kho ghế theo suất. Bấm lại trả kết quả cũ. Các đường sửa kiểm lại trạng thái sau khi lấy khóa.
- [ ] T017 [US2] **Backend.** Mở rộng `backend/src/main/java/vn/eventbooking/catalog/CatalogQuery.java` và `backend/src/main/java/vn/eventbooking/catalog/PublicCatalogController.java` để đọc mô tả, địa điểm, giá từng suất, ảnh đúng phiên bản. Mở GET ảnh công khai có kiểm trạng thái trong `backend/src/main/java/vn/eventbooking/booking/api/BookingSecurity.java`. Đồng bộ thay mô tả/ảnh sau xuất bản và giữ hợp đồng cho sự kiện V5.
- [ ] T018 [US2] **Frontend.** Thêm nút xuất bản trong `frontend/src/organizer/EventEditor.tsx`, yêu cầu lưu xong mọi thay đổi trước khi gửi, xử lý 422 theo ô/suất, đọc lại trạng thái sau mất phản hồi, chuyển sang chế độ chỉ sửa mô tả/ảnh và đưa link trang công khai.
- [ ] T019 [US2] **Frontend.** Cập nhật `frontend/src/catalog/Catalog.tsx` để hiện địa điểm, mô tả và giá đúng từng giờ. Thử cả phản hồi cũ thiếu các trường mới. Nối sang đường chọn ghế, giữ và thanh toán sẵn có.

**Duyệt mốc** bằng AC-05 đến AC-10. Sau lỗi giữa giao dịch, catalog vẫn có 0 suất mới mở. Sau lần thử hợp lệ, Lan có vé A01 lúc 19:00, suất 21:00 vẫn có thể đặt.

## Mốc 4 · Theo dõi ghế và nghiệm thu tổng thể

- [ ] T020 [P] [US3] **Test backend.** Trong `backend/src/test/java/vn/eventbooking/OrganizerStatsTest.java`, kiểm ngay trước/đúng hạn giữ, mua lại, thu muộn, nhiều lần thử, hai suất, nháp, đọc chéo chủ và các trường trả về.
- [ ] T021 [P] [US3] **Test frontend.** Trong `frontend/src/organizer/SeatStats.test.tsx`, kiểm thứ tự nhãn/số, giờ, làm mới, lỗi khi tải, hết phiên và chuyển sang tài khoản khác.
- [ ] T022 [US3] **Backend.** Thực hiện GET stats tại `backend/src/main/java/vn/eventbooking/organizer/OrganizerStatsQuery.java` và controller cùng package. Một truy vấn cho tất cả suất của sự kiện đã xuất bản, lọc chủ, dùng một thời điểm và một dòng tồn mỗi ghế. Trả ba số và thời điểm đọc.
- [ ] T023 [US3] **Frontend.** Thêm `frontend/src/organizer/SeatStats.tsx`, nối từ sự kiện đã xuất bản, hiển thị trống/đang giữ/đã bán bằng chữ và làm mới theo từng lần xem.
- [ ] T024 **Kiểm thử xuyên suốt.** Thêm `frontend/e2e/organizer-publishing.spec.ts` cho các phiên Mai/An/Lan, luồng tạo → xuất bản → mua → tìm vé, đường dẫn riêng và Back. Chạy Maven verify, Vitest, build và Playwright cùng bộ hồi quy 001–005. Đối chiếu kết quả local với AC-01 đến AC-12.
- [ ] T025 **Nghiệm thu dev.** Chạy hướng dẫn bằng tài khoản thật trên Supabase dev, kiểm bằng một sự kiện mới và vé cũ, đối chiếu tồn từng suất rồi dọn theo ID lượt thử. Ghi SHA, kết quả thực tế và lỗi nếu có trong `specs/006-organizer-publishing/quickstart.md`.

**Duyệt mốc** bằng AC-11, AC-12 và toàn bộ SC-01 đến SC-04. Số bán vẫn là 1 sau khoản thu muộn. An và Lan không đọc được thống kê của Mai.

## Thứ tự và đối chiếu

Các mốc phụ thuộc theo thứ tự 1 → 2 → 3 → 4. Trong US1, có thể viết T001–T003 song song, rồi T007–T009 khi xong mốc 1. Trong US2, T013–T015 dùng các file và fixture riêng. Trong US3, T020 và T021 có thể chạy song song. T024–T025 cần cả ba câu chuyện hoàn chỉnh.

| Yêu cầu | Task thực hiện và kiểm chính |
|---|---|
| FR-01 · Quyền và sở hữu | T001–T006, T007, T011, T013, T020–T024 |
| FR-02 · Bản nháp và ảnh bìa | T002–T007, T009–T010, T012, T017 |
| FR-03 · Giờ, ghế và giá theo suất | T008–T009, T011–T016 |
| FR-04 · Điều kiện và tính toàn vẹn khi xuất bản | T008, T013–T016, T018 |
| FR-05 · Khách mua qua 005, dữ liệu cũ | T001, T014, T016–T019, T024–T025 |
| FR-06 · Quyền sửa sau xuất bản | T010, T013–T018 |
| FR-07 · Thống kê | T020–T025 |
| SC-01 · Cách ly quyền và nháp | T002–T008, T013, T020–T025 |
| SC-02 · Một lần mở bán trọn vẹn | T013–T018, T024–T025 |
| SC-03 · Đúng vé, đúng suất | T014, T016–T019, T024–T025 |
| SC-04 · Số ghế và vé đã cấp | T014, T017–T018, T020–T025 |
