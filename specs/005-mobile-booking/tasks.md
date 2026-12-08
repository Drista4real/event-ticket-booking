# 005 · Công việc triển khai

[Đặc tả](spec.md) · [Kế hoạch](plan.md) · [Quyết định kỹ thuật](research.md) · [Hợp đồng](contracts/mobile-booking.md) · [Nghiệm thu](quickstart.md)

Mỗi mốc có thể làm trên một nhánh `feature/*` từ `develop` và có PR riêng. Các dòng ghi **Kiểm thử trước** xác định ca cần viết trước khi đổi logic. `[P]` đánh dấu công việc có thể chạy song song sau khi đã hoàn thành điều kiện nêu trong cùng mốc.

## Mốc 1 · Chuẩn bị và US1 · Trang chủ, giờ và ghế

**Bàn giao.** Khách vãng lai thấy trang chủ, mở đúng sự kiện và đọc danh sách ghế của suất tương ứng. Kiểm độc lập với ba sự kiện công khai, dữ liệu 004 và một đơn tạo dưới V4.

### Chuẩn bị

- [x] T001 **Kiểm thử** · Chạy bộ nền theo [quickstart](quickstart.md), xác định fixture V4 cần giữ ở `backend/src/test/java/vn/eventbooking/EventCatalogFixture.java`, xác nhận ba sự kiện công khai và hai lượt thử sẽ dùng trong `scripts/demo/`.

### Backend

- [x] T002 [US1] **Kiểm thử trước** · Mở rộng `backend/src/test/java/vn/eventbooking/EventCatalogTest.java`, `backend/src/test/java/vn/eventbooking/SeatCatalogTest.java` và `backend/src/test/java/vn/eventbooking/DemoProfileTest.java` cho GET vãng lai, kiểm phạm vi qua ID sự kiện/suất, danh sách sắp tới, ghế hết hạn và tương thích V4. Bao phủ AC-01–03, AC-12.
- [x] T003 [US1] **Backend** · Thêm `backend/src/main/resources/db/migration/V5__add_event_visibility.sql` cho [Event.visibility và Event.imageUrl](data-model.md). Kiểm schema, đánh dấu fixture 004 tên hợp lệ, giữ các bản ghi khác ở trạng thái nội bộ và đọc được đơn V4.
- [x] T004 [US1] **Backend** · Tổ chức truy vấn trong `backend/src/main/java/vn/eventbooking/catalog/` và phân quyền trong `backend/src/main/java/vn/eventbooking/booking/api/BookingSecurity.java` theo [EventCard, SessionInventory](data-model.md) và [hợp đồng GET](contracts/mobile-booking.md). Khóa phạm vi ở mọi đường đọc, dùng chung phép chiếu ghế hết hạn và kiểm định URL ảnh trước khi trả ra.
- [x] T005 [US1] **Backend và dữ liệu** · Cập nhật `scripts/demo/seed.sql`, `scripts/demo/Invoke-DemoData.ps1` và `scripts/demo/tests/Invoke-DemoData.Tests.ps1` cho phạm vi fixture và link theo manifest. Tạo `scripts/demo/seed-public-catalog.sql` cho ba sự kiện công khai với ID ổn định. Kiểm chạy lại, dọn theo phạm vi và lưu nguyên đơn cũ.

### Frontend

- [x] T006 [P] [US1] **Kiểm thử trước** · Cập nhật `frontend/src/catalog/Catalog.test.tsx` và `frontend/e2e/catalog.spec.ts` cho khách vãng lai, cả ba loại sự kiện, ảnh thiếu hoặc lỗi, đổi suất, suất chưa mở hoặc kín chỗ và link demo. Có thể viết theo hợp đồng trong lúc làm T002–T005.
- [x] T007 [US1] **Frontend** · Dựng kiểu dùng chung trong `frontend/src/style.css`, phần API đọc vãng lai trong `frontend/src/api/CatalogList.tsx` và trang chủ/chi tiết trong `frontend/src/catalog/`. Nối tại `frontend/src/auth/App.tsx` và `frontend/src/bookings/bookingLinks.ts`. Điều hướng công khai và link demo theo hợp đồng, hiển thị ảnh tùy chọn và fallback chữ.
- [x] T008 [US1] **Kiểm thử mốc** · Chạy `frontend/e2e/catalog.spec.ts` và các test catalog ở backend. Từ context chưa có phiên tìm đúng sự kiện và suất, đi qua link demo có đăng nhập và xác nhận fixture vắng mặt ở trang chủ. Qua SC-01.

## Mốc 2 · US2 · Đăng nhập và giữ ghế

**Bàn giao.** Khách xác nhận giữ ghế sau khi đăng nhập, thấy hạn và biết cách tiếp tục khi có xung đột. Kiểm độc lập từ màn hình đã chọn ghế có tồn kho và hai tài khoản thử.

### Backend

- [x] T009 [US2] **Kiểm thử trước** · Mở rộng `backend/src/test/java/vn/eventbooking/SeatHoldApiTest.java` trên PostgreSQL cho 401, giá sai định dạng, giá đổi dưới khóa với 0 đơn, client cũ thiếu giá và hai phiên tranh A01. Chạy lại `backend/src/test/java/vn/eventbooking/SeatHoldIntegrationTest.java` trong bộ hồi quy. Bao phủ AC-04–05, AC-15.
- [x] T010 [US2] **Backend** · Thực hiện [HoldConfirmation.expectedPrice](data-model.md) trong `backend/src/main/java/vn/eventbooking/booking/api/SeatHoldController.java`, `backend/src/main/java/vn/eventbooking/booking/application/SeatHoldService.java` và `backend/src/main/java/vn/eventbooking/booking/application/SeatHoldException.java`. Tái sử dụng transaction, chuẩn hóa giá VND và trả `PRICE_CHANGED` trước khi tạo đơn.

### Frontend

- [x] T011 [P] [US2] **Kiểm thử trước** · Cập nhật `frontend/src/auth/App.test.tsx` và `frontend/src/catalog/HoldFlow.test.tsx` cho đăng nhập từ hai lối, hủy, hết phiên, hiện mật khẩu, lỗi hoặc mất mạng, bấm lặp, giá và ghế đổi, mất phản hồi và phục hồi theo đúng đơn. Có thể viết theo hợp đồng trong lúc làm T009–T010. Bao phủ AC-04–07, AC-13–17.
- [x] T012 [US2] **Frontend** · Chỉnh `frontend/src/auth/SignIn.tsx` cho form, autofill, hiện/ẩn, thông báo và trạng thái gửi. Nối đích quay về nội bộ và hủy trong `frontend/src/auth/App.tsx`, `frontend/src/bookings/bookingLinks.ts`.
- [x] T013 [US2] **Frontend** · Dùng [HoldConfirmation](data-model.md) tại `frontend/src/catalog/Seats.tsx` và `frontend/src/auth/App.tsx`. Khi cần đăng nhập, giữ lựa chọn tạm, làm mới tồn ghế sau xác thực rồi chờ bấm xác nhận. Hiển thị giá mới hoặc mời chọn ghế khác, xử lý `PRICE_CHANGED` với tồn ghế mới.
- [x] T014 [US2] **Frontend** · Hoàn thiện giữ ghế và đồng hồ trong `frontend/src/catalog/Seats.tsx` và `frontend/src/bookings/Booking.tsx`. Phục hồi đơn khi mất phản hồi, ngăn gửi lại khi kết quả chưa rõ, chuyển sang hết hạn và bỏ hành động thanh toán khi cần.
- [x] T015 [US2] **Kiểm thử mốc** · Thêm hành trình từ lúc chọn ghế vào `frontend/e2e/catalog.spec.ts`. Qua đăng nhập sớm, đăng nhập lúc giữ, hủy và quay lại. Dùng hai context giữ cùng A01 và đối chiếu đúng một đơn, kiểm SC-06.

## Mốc 3 · US3 · Kết quả thanh toán, vé và lịch sử

**Bàn giao.** Khách hiểu kết quả thu tiền, số vé và mở lại đơn sau đăng nhập. Kiểm độc lập bằng đơn V4, đơn đã xác nhận, đơn hết hạn và dữ liệu thanh toán thử có đủ trạng thái.

### Backend

- [ ] T016 [US3] **Kiểm thử backend** · Chạy hồi quy hợp đồng ở `backend/src/test/java/vn/eventbooking/WebMockCheckoutTest.java`, `backend/src/test/java/vn/eventbooking/LatePaymentTest.java` và `backend/src/test/java/vn/eventbooking/SeatHoldApiTest.java`. Bao phủ thu đúng hạn đúng 1 vé, thu muộn 0 vé, đọc đơn V4 và quyền chủ đơn sau V5. AC-08–11.

### Frontend

- [ ] T017 [P] [US3] **Kiểm thử trước** · Cập nhật `frontend/src/payments/Checkout.test.tsx`, `frontend/src/auth/App.test.tsx` và `frontend/e2e/account-switch.spec.ts` để kiểm tiền/đơn/vé độc lập, mã tra cứu, trạng thái hết hạn, xem lại vé và phản hồi đến sau khi đổi Lan sang Minh. Có thể làm song song T016. AC-08–11, AC-18.
- [ ] T018 [US3] **Frontend** · Chỉnh `frontend/src/payments/Checkout.tsx` theo mẫu kết quả và vé. Dùng giá đã chốt, trạng thái, hạn giữ và vé từ máy chủ. Kiểm retry trong hạn và rõ kết quả khi hết hạn mà lần thanh toán còn chờ.
- [ ] T019 [US3] **Frontend** · Chỉnh `frontend/src/bookings/MyBookings.tsx` và `frontend/src/bookings/BookingArea.tsx` để mở **Xem vé** hoặc **Xem đơn** theo trạng thái. Giữ link cũ và hủy phản hồi ngoài phiên hiện tại.
- [ ] T020 [US3] **Kiểm thử mốc** · Chạy bộ checkout và `frontend/e2e/account-switch.spec.ts`. Kiểm xác nhận đúng 1 vé, hết hạn còn chờ có mã và 0 vé, thu muộn, thử lại trong hạn và tìm lại đơn bằng người đúng quyền. Qua SC-02–04.

## Mốc 4 · Nghiệm thu sáu màn hình

- [ ] T021 **Cục bộ** · Thực hiện ma trận từ [quickstart](quickstart.md) với Maven verify, Vitest, Vite build và Playwright trong `frontend/e2e/`. Thêm ca chung cho 360 px, focus bàn phím desktop và nhãn chữ. Qua SC-05.
- [ ] T022 **Supabase dev** · Dùng `frontend/e2e/supabase-web-acceptance.spec.ts` và quy trình 003 để kiểm V5 trên dữ liệu có từ V4, ACL của khách và đối chiếu đơn/vé theo từng ý định giữ. Ghi kết quả vào `specs/005-mobile-booking/quickstart.md`.
- [ ] T023 **Render demo** · Kiểm SHA đã merge, chạy nghiệm thu qua `frontend/e2e/render-demo.spec.ts` và `scripts/demo/Assert-RenderAcceptance.ps1` với manifest. Kiểm trang chủ công khai, hai lối đăng nhập, ba ca riêng và dọn dữ liệu. Nghiệm thu hai khách từ cùng URL.
- [ ] T024 **Bàn giao** · Ghi kết quả AC-01–18 và SC-01–06, SHA, môi trường và lưu bằng chứng đã lược bí mật vào `specs/005-mobile-booking/quickstart.md`. Cập nhật mục theo dõi `docs/mvp-roadmap.md` khi tiêu chí nghiệm thu đạt.

## Phụ thuộc

`T001 → Mốc 1 (US1) → Mốc 2 (US2) → Mốc 3 (US3) → Mốc 4`. Mỗi mốc có dữ liệu kiểm riêng. Trong từng mốc, backend tiếp tục sau bài kiểm thử trước và frontend có thể viết bài kiểm theo hợp đồng trước khi hoàn tất backend. Nghiệm thu trên dịch vụ dùng bản đã merge, sau khi các kiểm tra cục bộ tương ứng đã đạt.
