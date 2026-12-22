# Tasks · 011 Vé QR và check-in

Đường dẫn Java bên dưới tính từ `backend/src/main/java/vn/eventbooking/`, bài kiểm thử Java từ `backend/src/test/java/vn/eventbooking/`. Các đường dẫn khác từ gốc kho.

## 1 · Setup
- [ ] T001 Kiểm tra [mockup](mockups.md) và thêm thư viện mã vào frontend/package.json và frontend/package-lock.json (FR01, FR05).

## 2 · Nền tảng
- [ ] T002 Tạo backend/src/main/resources/db/migration/V13__ticket_check_in.sql theo [Ticket.entryCode, CheckIn.ticketId, CheckIn.checkedBy, CheckIn.checkedAt](data-model.md) và xác minh vé cũ ở EventSalesDecisionSchemaTest.java (FR01, FR06).

## 3 · US1 · Xuất trình từng vé
Độc lập bằng một vé cũ và một đơn sáu vé.
- [ ] T003 [US1] Kiểm quyền xem vé và mã riêng trong AdmissionTest.java (FR01, FR02, SC01).
- [ ] T004 [US1] Trả mã hoặc thời điểm theo [Ticket.entryCode](data-model.md) tại admission/AdmissionController.java và admission/AdmissionService.java (FR01–02).
- [ ] T005 [P] [US1] Hiện từng QR và mã nhập tay trong frontend/src/admission/TicketPass.tsx và frontend/src/payments/Checkout.tsx (FR01–02).

## 4 · US2 · Soát vé
Độc lập với suất đã xuất bản và vé hợp lệ tại hai biên giờ.
- [ ] T006 [US2] Kiểm biên giờ và quyền trong AdmissionTest.java (FR03, FR04, SC03).
- [ ] T007 [US2] Kiểm sự kiện, suất và [CheckIn.checkedBy, CheckIn.checkedAt](data-model.md) tại admission/AdmissionService.java và admission/AdmissionController.java (FR03–04).
- [ ] T008 [P] [US2] Nối frontend/src/bookings/BookingArea.tsx, frontend/src/admin/{adminRoutes.ts,AdminArea.tsx} và frontend/src/organizer/{organizerApi.ts,PublishEvent.tsx} (FR03).
- [ ] T009 [US2] Giao diện chọn suất, camera và nhập tay trong frontend/src/admission/{CheckIn.tsx,Camera.tsx,admission.css} (FR04–05, SC04).

## 5 · US3 · Chống dùng lại
Độc lập với hai yêu cầu trùng và một yêu cầu sai suất.
- [ ] T010 [US3] Kiểm tranh chấp, sai suất và bảo toàn vé trong AdmissionTest.java (FR06–07, SC02).
- [ ] T011 [US3] Ghi một lần theo [CheckIn.ticketId](data-model.md) trong admission/AdmissionService.java và hiển thị kết quả tại frontend/src/admission/CheckIn.tsx (FR06–07).
- [ ] T012 [P] [US3] Kiểm lỗi, quét mã và nhập tay trong frontend/src/admission/CheckIn.test.tsx và frontend/e2e/check-in.spec.ts (FR01–07, SC01–04).

## 6 · Nghiệm thu
- [ ] T013 Cập nhật README.md, chạy kiểm thử và xem ảnh theo specs/011-ticket-qr-check-in/quickstart.md.
- [ ] T014 Xác minh CI trên PR vào develop theo .github/workflows/.

## Thứ tự
T001–02 → US1 → US2 → US3 → T013–14. US1 có thể triển khai T005 song song với T004, US2 có T008 cùng T007, US3 có T012 cùng T011 theo hợp đồng. Kiểm thử trước mã tương ứng, ưu tiên trình được một vé, sau đó kiểm từng cửa rồi cả nhóm.
