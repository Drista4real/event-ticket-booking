# 005 · Kế hoạch triển khai đặt vé dễ dùng trên điện thoại

- **Nhánh kế hoạch** · `feature/005-mobile-booking-plan`
- **Ngày lập** · 09/12/2026
- **Căn cứ** · [Đặc tả 005 đã duyệt](spec.md) · [Sáu màn hình](mobile-mockups.md)
- **Trạng thái** · [Đã nghiệm thu](quickstart.md)

## Tóm tắt

Mở trang chủ và phần xem suất, ghế cho khách vãng lai. Đăng nhập là tùy chọn khi duyệt, bắt buộc khi giữ ghế. Giữ nguyên luồng nghiệp vụ 001–002 và dùng cùng một hệ giao diện cho sáu màn hình khách. Thêm phạm vi hiển thị sự kiện để tách dữ liệu công khai khỏi dữ liệu vận hành và thử nghiệm.

## Bối cảnh kỹ thuật

| Phần | Hướng triển khai |
|---|---|
| Backend | Java 25, Spring Boot, Flyway, JDBC cho danh mục và JPA cho transaction giữ ghế hiện có. Giới hạn các GET công khai theo đường dẫn và phạm vi dữ liệu. |
| Frontend | React, TypeScript, Vite, CSS và Supabase Auth hiện có. Tái sử dụng router hash, các component đơn và mô phỏng thanh toán. |
| Dữ liệu | PostgreSQL Testcontainers cục bộ và Supabase dev/demo. V5 là migration bổ sung cột. Dữ liệu mẫu công khai và bộ nghiệm thu 004 có vòng đời riêng. |
| Kiểm thử | Maven verify, Vitest, Vite build, Playwright cục bộ, nghiệm thu Supabase dev và hồi quy Render demo theo SHA đã merge. |
| Phạm vi vận hành | Một ghế đánh số mỗi yêu cầu, thanh toán thử VND, ảnh do nhà tổ chức cung cấp khi chức năng tải ảnh được triển khai. Giữ gói triển khai Render Free/Supabase Free hiện có. |
| Trải nghiệm | Sáu màn hình ở 360 px và desktop. Nút chính có vùng chạm từ 44 × 44 px, focus thấy được, lỗi có chữ, trạng thái rõ khi bỏ màu. |

## Kiểm tra hiến chương

Hiến chương trong repo hiện là mẫu. Áp dụng quy ước Git tại `AGENTS.md`, đặc tả 001–005 và quyền chủ đơn hiện có. Mỗi mốc triển khai từ `develop` trên nhánh `feature/*`, có PR và bằng chứng kiểm thử. CI kiểm ở SHA hiện hành. Migration phải đọc lại được đơn tạo trước thay đổi. Chỉ triển khai lên Render ở mốc nghiệm thu với SHA đã merge. Backend và frontend dùng stack, thư mục và môi trường đã có.

Sau thiết kế, các điều kiện trên được phản ánh trong [mô hình dữ liệu](data-model.md), [hợp đồng](contracts/mobile-booking.md) và [hướng dẫn kiểm thử](quickstart.md).

## Cấu trúc dự kiến

```text
backend/src/main/java/vn/eventbooking/
  catalog/                       # Danh mục công khai, danh mục demo và phép chiếu tồn ghế
  booking/api/                   # Phân quyền, validate và kết quả giữ ghế
  booking/application/           # So giá trong transaction giữ ghế
backend/src/main/resources/db/migration/
  V5__add_event_visibility.sql
backend/src/test/java/vn/eventbooking/
  EventCatalogTest.java
  SeatCatalogTest.java
  SeatHoldApiTest.java
  SeatHoldIntegrationTest.java
frontend/src/
  auth/                          # Form và quay lại sau đăng nhập
  catalog/                       # Trang chủ, chi tiết và ghế
  bookings/                      # Đơn đang giữ và lịch sử
  payments/                      # Thanh toán thử, kết quả và vé
  style.css                      # Kiểu dùng chung cho sáu màn hình
frontend/e2e/                    # Playwright cục bộ và hồi quy Supabase/Render
scripts/demo/                    # Manifest 004, seed công khai và kiểm phạm vi
specs/005-mobile-booking/        # Spec, plan, research, data model, contract, quickstart, tasks
```

## Mốc bàn giao

| Mốc | Backend | Frontend | Điều kiện qua mốc |
|---|---|---|---|
| **1. Trang chủ và chọn giờ/ghế** · T001–T008 | V5, GET công khai và demo có phạm vi. Seed ba sự kiện công khai và link manifest cho ca riêng. | Kiểu giao diện chung. Trang chủ, mở chi tiết, giờ và danh sách ghế công khai. | Trình duyệt mới chọn đúng sự kiện/giờ. Fixture riêng không xuất hiện trong API công khai. Kiểm thiếu ảnh, ảnh lỗi, dữ liệu cũ và ghế A01 ở hai suất khác nhau. |
| **2. Đăng nhập và giữ ghế** · T009–T015 | Giữ quyền bắt buộc đăng nhập. Đối chiếu giá dưới khóa giữ ghế, giữ tương thích client cũ. | Form, đọc mới sau đăng nhập, xác nhận giữ, đồng hồ và xử lý xung đột/mất phản hồi. | Đăng nhập sớm hoặc đúng lúc đều thành công. Hủy đăng nhập có 0 đơn. Đổi giá hoặc ghế đã có người giữ được xử lý trước khi tạo đơn. Tranh A01 đúng một đơn và hết hạn dừng thanh toán. |
| **3. Kết quả và Đơn của tôi** · T016–T020 | Hồi quy hợp đồng 002 và quyền chủ đơn trên dữ liệu có trước V5. | Thanh toán thử, trạng thái độc lập, vé và lịch sử. | Trả trong hạn có đúng 1 vé. Hết hạn khi còn chờ thấy đủ bốn dữ kiện. Đổi Lan sang Minh không lộ nội dung đơn cũ. |
| **4. Nghiệm thu sáu màn hình** · T021–T024 | Maven verify, Flyway/check dữ liệu trên Supabase dev và hồi quy 004 trên demo. | Vitest/build, Playwright ở 360 px và desktop, nghiệm thu hai khách. | Đủ bằng chứng AC/SC, kiểm phạm vi dữ liệu và chạy lại luồng trên URL Render theo [quickstart](quickstart.md). |

Phân tích chi tiết trong [research](research.md). Danh sách công việc và phụ thuộc nằm trong [tasks](tasks.md).
