# 007 · Task triển khai và tiêu chí duyệt mốc

Dùng thứ tự T001–T023. Các đường dẫn tính từ gốc repo. Viết và chạy test trước khi thêm hành vi mới. Với luồng 001/002/005 đã có, chạy test hồi quy trên bản tích hợp và chỉ sửa khi quan sát được sai lệch. [Kế hoạch](plan.md) · [Đặc tả](spec.md) · [Hợp đồng](contracts/admin-events.md) · [Phiếu nghiệm thu](quickstart.md)

## Mốc 1 · Admin tìm đúng sự kiện và đọc thống kê

### Chuẩn bị dữ liệu

- [x] T001 **Dữ liệu kiểm thử.** Tạo `backend/src/test/java/vn/eventbooking/AdminEventsFixture.java` từ các fixture xuất bản 006. Mỗi ca có mã riêng cho hai workshop trùng tên, hai suất của Mai, sự kiện cũ thiếu chủ và dữ liệu ngoài phạm vi. Dùng các danh tính thử riêng của hai admin, Mai, An, Lan và Minh.

### Nền tảng dùng chung

- [x] T002 **Test backend.** Trong `backend/src/test/java/vn/eventbooking/AdminSchemaTest.java`, nâng V6 lên V7 với vé cũ, ba giá trị visibility và suất chưa gắn sự kiện. Kiểm danh sách quyền/lịch sử ban đầu, các ràng buộc mới, quyền của role chạy ứng dụng và quyền trực tiếp của hai role Supabase phía trình duyệt trong database thử.
- [x] T003 **Backend.** Thêm `backend/src/main/resources/db/migration/V7__add_event_administration.sql` theo [data-model.md](data-model.md) cho `AdminAccount.subject`, `OrganizerAccount.displayName`, `EventSalesStop.eventId`, `EventSalesStop.adminSubject`, `EventSalesStop.stoppedAt`, `EventSalesStop.reason`. Tách quyền cấp tài khoản khỏi quyền JDBC của ứng dụng. Ghi cách gán UID thử, quyền đọc/thêm quyết định và quyền khóa hàng cần cho JDBC vào `specs/007-admin-events/quickstart.md`.

### US1 · Tra cứu sự kiện và suất (P1)

- [x] T004 [P] [US1] **Test backend.** Viết `backend/src/test/java/vn/eventbooking/AdminEventsApiTest.java` cho capabilities, danh sách, mã đầy đủ, hai kết quả trùng tên, chủ cũ/thiếu tên, mã không tìm thấy và chi tiết có lịch sử. Kiểm 401/403 trên các lối đọc và 404 ngoài phạm vi. Dùng đồng hồ thử cho số ghế ở AC-02, gồm suất đóng, suất đã bắt đầu và số liệu riêng từng suất.
- [x] T005 [P] [US1] **Test frontend.** Trong `frontend/src/admin/AdminArea.test.tsx`, kiểm nhập link trực tiếp, đăng nhập trở về đúng trang, tìm theo tên/mã, xem giờ Việt Nam, số ghế, trạng thái rỗng/lỗi/làm mới. Chuyển admin sang Lan, bấm Back, trả phản hồi cũ sau khi đổi tài khoản. Kiểm cả đường vào tổ chức khi thêm quyền admin.
- [x] T006 [US1] **Backend.** Thêm `backend/src/main/java/vn/eventbooking/admin/AdminAccess.java` để tra quyền bằng principal và mở rộng capabilities ở `backend/src/main/java/vn/eventbooking/organizer/OrganizerEventsController.java`. Cho bản web đóng gói chuyển `GET /admin` về `/#/admin` và kiểm bằng `backend/src/test/java/vn/eventbooking/DemoProfileTest.java`. Giới hạn đường dẫn được tải giao diện ở `backend/src/main/java/vn/eventbooking/booking/api/BookingSecurity.java`.
- [x] T007 [US1] **Backend.** Triển khai hai lối đọc theo hợp đồng ở `backend/src/main/java/vn/eventbooking/admin/AdminEventsController.java` và truy vấn trong cùng package. Áp quyền trước truy vấn, bao gồm khi mã sự kiện nằm ngoài phạm vi. Tách phép đếm theo suất từ `backend/src/main/java/vn/eventbooking/organizer/OrganizerStatsQuery.java`, giữ kiểm quyền chủ của 006. Trả trạng thái bán hiệu lực, số ghế và lịch sử theo cùng ảnh chụp dữ liệu của chi tiết.
- [x] T008 [US1] **Frontend.** Tạo `frontend/src/admin/AdminArea.tsx` cho tìm kiếm, chi tiết và làm mới thống kê. Tích hợp capability, phiên và route trong `frontend/src/auth/App.tsx`, `frontend/src/bookings/BookingArea.tsx` và điểm vào Vite `frontend/src/main.tsx`. Xóa dữ liệu cũ theo phiên, hủy yêu cầu đang chờ và giữ đường quay về khi đăng nhập từ link quản trị.

**Duyệt mốc 1** bằng AC-01, AC-02 và phần tra cứu của AC-03. Admin chọn đúng mã workshop Mai, đọc đủ ba số ở mỗi giờ. Bảng thống kê 006 của Mai vẫn dùng được và Lan không thể xem số liệu qua đường dẫn quản trị.

## Mốc 2 · US2 · Ngừng bán và tra lịch sử (P1)

- [x] T009 [P] [US2] **Test backend.** Viết `backend/src/test/java/vn/eventbooking/AdminStopSalesTest.java` cho lý do thiếu/trắng, 401/403/404, gửi lại khi mất phản hồi, hai admin ghi lý do khác nhau, lỗi trước commit và đọc quyết định sau đăng nhập lại. Đếm bản ghi thực tế và đối chiếu cả người, giờ và lý do.
- [x] T010 [P] [US2] **Test backend.** Trong `backend/src/test/java/vn/eventbooking/StoppedEventCatalogTest.java`, kiểm các danh mục, ảnh, hai suất, lệnh giữ trực tiếp và thay đổi của Mai sau khi đã dừng. Kiểm cả suất đóng bình thường và suất cũ thiếu sự kiện. Trong `backend/src/test/java/vn/eventbooking/StopSalesHoldRaceTest.java`, buộc hai thứ tự AC-10 bằng hai giao dịch và xác nhận số đơn ở mỗi thứ tự trước khi triển khai T013.
- [x] T011 [P] [US2] **Test frontend.** Viết `frontend/src/admin/StopSales.test.tsx` cho xác nhận đúng mã, thiếu lý do, hủy, gửi lại và mất phản hồi. Mở rộng `frontend/src/catalog/HoldFlow.test.tsx` cho trang đang mở, link cũ và lựa chọn ghế chờ đăng nhập. Phân biệt thông báo ngừng bán với lỗi mạng hoặc ghế vừa được giữ.
- [x] T012 [US2] **Backend.** Thêm `backend/src/main/java/vn/eventbooking/admin/AdminStopSalesService.java` và lệnh POST vào `backend/src/main/java/vn/eventbooking/admin/AdminEventsController.java`. Xác thực quyền, chuẩn hóa lý do, khóa sự kiện và đọc lại quyết định rồi mới ghi. Trả kết quả đầu tiên cả khi gửi lại từ admin khác. Mã sự kiện là phạm vi duy nhất của thao tác.
- [x] T013 [US2] **Backend.** Trong `backend/src/main/java/vn/eventbooking/booking/application/SeatHoldService.java` và `backend/src/main/java/vn/eventbooking/inventory/SessionSeatRepository.java`, phân xử theo thứ tự sự kiện → suất → ghế. Kiểm quyết định trong câu SQL kế tiếp sau khi lấy khóa chia sẻ. Với suất cũ thiếu sự kiện, dùng đường khóa suất hiện có. Trả mã lỗi của ca ngừng bán qua `backend/src/main/java/vn/eventbooking/booking/api/SeatHoldController.java`.
- [x] T014 [US2] **Backend.** Cập nhật các phép đọc tại `backend/src/main/java/vn/eventbooking/catalog/CatalogQuery.java` và controller catalog để lọc đúng sự kiện trong danh sách, ảnh, chi tiết và ghế theo [hợp đồng](contracts/admin-events.md). Trả 410 cho link đã dừng thuộc đúng phạm vi, 404 khi dùng nhầm luồng demo. Kiểm việc xuất bản lại hoặc sửa nội dung qua 006 vẫn tôn trọng quyết định.
- [x] T015 [US2] **Frontend admin.** Thêm `frontend/src/admin/StopSales.tsx` vào trang chi tiết. Hiện tên, mã đầy đủ, số suất, ô lý do và nút xác nhận/hủy. Khi mất phản hồi, đọc lại chi tiết, cho thử lại nếu còn cần. Khi đã dừng, hiện người thực hiện, thời gian và lý do đã lưu.
- [x] T016 [US2] **Frontend khách.** Trong `frontend/src/catalog/Catalog.tsx`, `frontend/src/catalog/Seats.tsx` và `frontend/src/api/CatalogList.tsx`, xử lý 410 khi đọc và 409 kèm mã ngừng bán khi giữ. Bỏ chọn ghế, báo **Sự kiện đã ngừng bán** và cho về trang chủ. Giữ lối tra đơn khi kết quả một lần giữ trước đó chưa rõ.

**Duyệt mốc 2** bằng AC-04–AC-06 và phần ngừng bán của AC-03. Xác nhận một lần dừng toàn bộ suất của đúng workshop. Hủy thao tác ghi 0 quyết định. Gửi lại hoặc gửi đồng thời chỉ ghi một quyết định.

## Mốc 3 · US3 · Khách thanh toán đơn đang giữ và tìm lại vé (P1)

- [x] T017 [P] [US3] **Test giao dịch backend.** Mở rộng `backend/src/test/java/vn/eventbooking/StopSalesHoldRaceTest.java` của T010 đến kết quả mua vé. Kiểm lượt giữ thắng vẫn trả được sau khi admin dừng, có đúng một vé và hạn ban đầu. Ở thứ tự ngược lại đếm 0 đơn, 0 vé mới. Dùng điểm đồng bộ có timeout và xác nhận giao dịch kia thực sự chờ khóa.
- [x] T018 [P] [US3] **Test thanh toán backend.** Dùng `backend/src/test/java/vn/eventbooking/StoppedEventPaymentTest.java` cho ba biến thể trong hạn, phát lại kết quả, PENDING ở đúng hạn, và thu đủ đúng hoặc sau hạn. Đối chiếu giá, hạn, vé, mã lần thử, khoản đối soát và số ghế. Kiểm chủ đơn đọc lại được vé cũ còn Minh nhận 404 cho cả đơn và kết quả thanh toán.
- [x] T019 [P] [US3] **Test frontend.** Mở rộng `frontend/src/payments/Checkout.test.tsx` cho đơn của sự kiện đã ẩn. Đi từ đơn đến thanh toán, thử lại, cập nhật kết quả và đọc vé. Kiểm mã lần thử PENDING khi hết hạn và 0 vé khi thu muộn. Đảm bảo vào từ **Đơn của tôi** vẫn dùng được khi link catalog trả 410.
- [x] T020 [US3] **Tích hợp web.** Viết `frontend/e2e/admin-events.spec.ts` cho admin dừng trong lúc Lan có đơn, Lan mua rồi đăng nhập lại đọc đúng mã vé, và Minh mở link đơn cũ. Đối chiếu với ca đơn đã mua từ trước khi dừng. Nếu test cho thấy trang đơn phụ thuộc danh mục công khai, sửa tại `frontend/src/bookings/Booking.tsx` hoặc `frontend/src/payments/Checkout.tsx` theo dữ liệu của chủ đơn.

**Duyệt mốc 3** bằng AC-07–AC-10. Xác minh thu đủ lúc 18:42:59 với hạn 18:43:00 cấp đúng một vé. Xác minh từ 18:43:00 cho 0 vé và ghi đối soát. Ghi riêng kết quả giữ trước và ngừng bán trước.

## Mốc 4 · Hồi quy và nghiệm thu trên Supabase dev

- [ ] T021 **Hồi quy backend và frontend.** Theo `specs/007-admin-events/quickstart.md`, chạy Maven verify, Vitest, build và Playwright. Kiểm thêm đường vào `/admin` của bản đóng gói và các luồng 001, 002, 005, 006. Ghi SHA và kết quả từng bộ.
- [ ] T022 **Nghiệm thu dev.** Chạy các ca đánh dấu dev trong `specs/007-admin-events/quickstart.md` bằng web, backend, Supabase Auth và PostgreSQL dev. Dùng UUID của từng lượt để đối chiếu hai workshop, số ghế, quyết định, thanh toán trong hạn, đơn hết hạn và vé đã cấp.
- [ ] T023 **Bàn giao.** Ghi kết quả thực tế AC-01 đến AC-10 vào `specs/007-admin-events/quickstart.md`, gồm điều kiện mong đợi, quan sát, môi trường và ca còn lỗi nếu có. Dọn dữ liệu và quyền tạm đúng lượt, đối chiếu lại bản ghi ngoài lượt và vé cũ. Chỉ đánh dấu ca đã có bằng chứng.

**Duyệt mốc 4** khi đối chiếu đủ SC-01 đến SC-04 trên các môi trường ghi trong phiếu, bao gồm kết quả hai thứ tự tranh chấp và ba mốc xác minh thanh toán.

## Phụ thuộc và đối chiếu

T001 chuẩn bị dữ liệu. T002 đi trước T003. Sau nền tảng V7, T004 và T005 có thể viết song song theo hợp đồng. Mốc 2 dùng quyền và trang chi tiết của mốc 1. T009, T010 và T011 kiểm ba bề mặt khác nhau nên có thể viết song song. T012–T016 phải tích hợp trước khi bàn giao lệnh ngừng bán. Mốc 3 dùng thao tác ngừng bán của mốc 2. T017, T018 và T019 có dữ liệu độc lập trước khi ghép vào T020. Mốc 4 nghiệm thu sau khi cả ba tình huống đã chạy được.

| Yêu cầu | Task chính | Ca nghiệm thu |
|---|---|---|
| FR-01 · Quyền quản trị | T002–T009, T012, T020 | AC-03, AC-06 |
| FR-02 · Tra cứu đúng sự kiện | T001, T004–T008, T015 | AC-01, AC-05, AC-06 |
| FR-03 · Số ghế từng suất | T004, T005, T007, T008, T018 | AC-02, AC-07, AC-08 |
| FR-04 · Ngừng bán đúng phạm vi | T009–T017 | AC-04, AC-05, AC-10 |
| FR-05 · Lịch sử và gửi lặp | T002, T003, T009, T012, T015 | AC-04, AC-06 |
| FR-06 · Giữ hợp lệ và trả tiền trong hạn | T013, T017–T020 | AC-07, AC-08, AC-10 |
| FR-07 · Đơn và vé đã cấp | T002, T018–T020 | AC-07, AC-09 |

SC-01 đối chiếu AC-01, AC-02 và AC-05. SC-02 đối chiếu AC-05 và AC-06. SC-03 đối chiếu AC-07 đến AC-09. SC-04 đối chiếu AC-03 và AC-10. T021–T023 thu bằng chứng cho cả bốn tiêu chí.
