# 003 · Task triển khai và tiêu chí duyệt

Các đường dẫn Java dưới đây tính từ `backend/src/`. US1 là chọn suất và ghế, US2 là trả tiền, US3 là tìm lại đơn/vé. Viết test cho hành vi trước khi triển khai. Mốc sau dùng kết quả đã duyệt của mốc trước.

## Mốc 1 · Từ đăng nhập đến danh sách suất

- [x] T001 Thiết lập React, TypeScript và Vite trong `frontend/package.json`, khóa dependency, proxy API, lệnh build, unit và E2E. Kiểm tra build sạch từ checkout mới.
- [x] T002 [P] [US1] Backend · Viết `test/java/vn/eventbooking/EventCatalogTest.java` cho nâng V3 lên V4 có dữ liệu, fixture 001 cũ, sự kiện có hai suất, sự kiện trống và yêu cầu thiếu JWT.
- [x] T003 [US1] Backend · Thêm `main/resources/db/migration/V4__create_events.sql`, fixture theo lượt ở `test/resources/fixtures/` và API sự kiện/suất tại `main/java/vn/eventbooking/catalog/`. Chạy T002 và bộ hồi quy migration hiện có; thay kỳ vọng phiên bản hiện hành bằng kiểm tra phù hợp V4 trong các test đang cố định V3, giữ kiểm tra cấu trúc V2/V3.
- [x] T004 [US1] Frontend · Tại `frontend/src/auth/` và `frontend/src/api/`, kiểm thử rồi làm đăng nhập tài khoản sẵn có, phục hồi phiên, đăng xuất, truyền token và xử lý 401. Chỉ cấu hình URL và khóa public cho Supabase ở trình duyệt.
- [x] T005 [US1] Frontend · Trong `frontend/src/catalog/`, hiển thị tên sự kiện, ngày giờ suất, trạng thái tải/lỗi/trống. Kiểm thử đổi sự kiện nhanh và trả kết quả khác thứ tự. Demo AC-01 phần chọn suất và AC-04 phần chưa mở bán.

## Mốc 2 · Từ ghế trống đến đơn giữ A01

- [x] T006 [US1] Backend · Viết `test/java/vn/eventbooking/SeatCatalogTest.java`: A01 ở hai suất, ghế hết hạn còn chờ dọn, giá chốt khác giá đang bán, đơn cũ chưa có sự kiện, khách khác bị từ chối.
- [x] T007 [US1] Backend · Trong `main/java/vn/eventbooking/catalog/` và `main/java/vn/eventbooking/booking/`, bổ sung đọc tồn ghế và trường hiển thị cho chi tiết đơn theo hợp đồng. Giữ tương thích phản hồi và lỗi hiện có, chạy T006 cùng test 001.
- [x] T008 [US1] Frontend · Tại `frontend/src/catalog/`, kiểm thử và dựng danh sách ghế có số, giá, tình trạng. Khóa thao tác đang gửi; chỉ chuyển sang đơn khi giữ thành công, nạp lại đúng suất sau xung đột và hiện lựa chọn khác.
- [x] T009 [US1] Frontend · Tại `frontend/src/bookings/`, hiển thị giá chốt, hạn và đếm ngược từ giờ backend. Khi tab hoạt động trở lại hoặc về 0, đọc lại đơn. Kiểm AC-02–AC-04, AC-08 bằng hai khách, hai suất, tải lại và đúng hạn.

## Mốc 3 · Từ lần thử thanh toán đến kết quả và vé

- [ ] T010 [US2] Backend · Viết `test/java/vn/eventbooking/WebMockCheckoutTest.java` cho chủ đơn, sai chủ/sai lần thử, kích hoạt trùng đồng thời, mất phản hồi và phát lại sau khởi động. Kiểm mã chứng từ, số vé và hồ sơ đối soát.
- [ ] T011 [US2] Backend · Trong `main/java/vn/eventbooking/payment/`, nối thao tác mô phỏng với cổng hiện có. Đảm bảo bằng chứng phát lại ổn định theo lần thử, bao gồm thời điểm cổng; nếu cần lưu kết quả mô phỏng, dùng migration tiếp theo. Chỉ bật cầu nối ở dev/test, kiểm cấu hình ngoài hai profile. Chạy T010 và hồi quy 002.
- [ ] T012 [US2] Frontend · Tại `frontend/src/payments/`, kiểm thử rồi nối mở lần thử, kích hoạt trả mô phỏng và đọc tổng hợp. Gắn khóa yêu cầu với đúng lượt bấm, khôi phục sau tải lại, ngăn trả thêm khi PENDING, tạo khóa mới sau FAILED khi còn hạn.
- [ ] T013 [US2] Frontend · Trong `frontend/src/bookings/` và `frontend/src/payments/`, thể hiện riêng trạng thái đơn, kết quả tiền, mã lần thử, vé và khoản đối soát. Kiểm AC-05–AC-08 với tải lại, mất kết nối, đúng hạn và thu muộn sau khi Minh giữ ghế.

## Mốc 4 · Tìm lại vé sau khi đăng nhập lại

- [ ] T014 [US3] Backend · Viết `test/java/vn/eventbooking/MyBookingsTest.java` cho danh sách trống, nhiều đơn, đơn đang giữ hoặc vừa hết hạn, vé đã cấp, đơn cũ và hai khách có dữ liệu riêng.
- [ ] T015 [US3] Backend · Trong `main/java/vn/eventbooking/booking/`, trả lịch sử theo danh tính JWT, thứ tự xác định, giá chốt và trạng thái có hiệu lực. Chạy T014, xác nhận truy cập chéo qua cả danh sách và chi tiết.
- [ ] T016 [US3] Frontend · Tại `frontend/src/bookings/`, thêm mục Đơn/vé từ trang đầu, mở chi tiết và tìm lại đơn giữ khi mất phản hồi. Kiểm lịch sử khi không còn dữ liệu trong trình duyệt, trạng thái trống và quay lại chọn suất.
- [ ] T017 [US3] Frontend · Trong `frontend/src/auth/` và `frontend/e2e/account-switch.spec.ts`, kiểm hết phiên, đăng nhập lại, Back, mở link cũ và phản hồi của Lan đến sau khi Minh đăng nhập. AC-09–AC-10 đạt khi Minh thấy 0 đơn/vé của Lan.

## Mốc 5 · Nghiệm thu chặng 3

- [ ] T018 [P] Backend/QA · Chạy toàn bộ Maven verify trong `backend/` và phép thử `test/java/vn/eventbooking/SupabaseBookingPaymentIT.java` trên dev sau migration. Bảo toàn nghiệm thu 001–002, ghi phiên bản schema và kết quả vào `specs/003-web-booking/quickstart.md`.
- [ ] T019 [P] Frontend/QA · Trong `frontend/e2e/`, chạy Playwright cho bốn kịch bản SC trên backend thật, hai ngữ cảnh khách độc lập và bài đổi tài khoản cùng trình duyệt. Đối chiếu với `frontend/` unit tests và production build.
- [ ] T020 QA · Chạy hành trình web với Supabase Auth và DB dev, đối chiếu chủ ghế, chứng từ, vé và dọn fixture riêng. Ghi từng AC/SC, môi trường và commit tại `specs/003-web-booking/quickstart.md`. Chỉ cập nhật `docs/mvp-roadmap.md` sang hoàn thành sau khi cả bốn SC có bằng chứng.

## Phụ thuộc và cách duyệt

Trong mốc 1, T001 và T002 có thể bắt đầu song song; T004 cần T001, T005 tích hợp với T003. Các mốc 2–4 cho phép frontend viết test theo hợp đồng trong lúc backend triển khai; demo mốc phải chạy qua API thật. T018 và T019 có thể chạy độc lập sau mốc 4 với dữ liệu riêng. T020 dùng kết quả của cả hai.

| Tiêu chí | Task tạo hành vi và bằng chứng | Điểm duyệt |
|---|---|---|
| SC-01 · FR-01, FR-02, FR-04, FR-05 | T002–T009, T010–T016, T018–T020 | Mua đúng một vé rồi tìm lại từ trang đầu. |
| SC-02 · FR-01, FR-02 | T006–T009, T019–T020 | Hai khách chỉ có một chủ A01 theo suất. |
| SC-03 · FR-03–FR-05 | T006–T013, T015–T016, T018–T020 | Thử lại đúng hạn, kết quả chưa rõ và thu muộn thể hiện đúng trên web. |
| SC-04 · FR-05, FR-06 | T004, T010–T011, T014–T020 | Đổi tài khoản bảo toàn dữ liệu riêng. |
