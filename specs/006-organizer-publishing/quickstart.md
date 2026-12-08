# 006 · Hướng dẫn kiểm thử khi triển khai

## Chuẩn bị

Dùng Java 25, Docker cho PostgreSQL Testcontainers, Node 24 và Chromium. Khi thử với Supabase dev, dùng backend của bản đang nghiệm thu nối đúng database dev và frontend nối đúng backend, Supabase Auth cùng project. Cấu hình theo [quickstart 003](../003-web-booking/quickstart.md). Dùng bốn tài khoản thử Mai, An (được cấp quyền tổ chức bằng UUID), Lan, Minh (khách) và một cửa sổ chưa đăng nhập. Ghi lại ID một đơn/vé cũ và danh sách PUBLIC/DEMO_ONLY trước khi chạy V6.

Từ thư mục repo, chạy các lệnh sau khi phần triển khai tương ứng đã có. Playwright mặc định dùng máy chủ và phản hồi thử của bộ local. Nghiệm thu dev ở bảng bên dưới dùng phiên thật và cổng thanh toán mô phỏng.

```powershell
Push-Location backend
.\mvnw.cmd verify
Pop-Location
Push-Location frontend
npm ci
npm run test:unit
npm run build
npx playwright install chromium
npm run test:e2e
Pop-Location
```

## Phiếu nghiệm thu

| Mốc, ca | Làm thử | Kết quả để ghi |
|---|---|---|
| 1 · AC-01, AC-03, AC-10 | Mai tạo nháp bằng tên, đăng nhập lại. An thử URL quản lý và yêu cầu sửa. Lan và khách chưa đăng nhập thử tạo sự kiện. Lan mở vé có từ trước V6. | Chỉ Mai thấy nháp. Ghi 401/403/404 theo hợp đồng. Vé cũ thuộc đúng Lan, sự kiện cũ không tự gán chủ. |
| 2 · AC-02, AC-04, AC-05 | Mai nhập mô tả và địa điểm, tải ảnh A rồi ngắt mạng lúc thay ảnh B trước khi gửi đủ file. Tạo hai suất tương lai 19:00 và 21:00, đổi suất sau từ 10 lên 12 ghế, bỏ suất thử 22:00. An thử ID suất/ảnh của Mai. Lan mở các đường dẫn catalog cũ/mới và thử giữ ghế của suất nháp. | Mở lại còn ảnh A, đúng hai suất với A01–A20 và A01–A12. Nháp và ảnh riêng bị ẩn qua mọi lối đọc của khách. Thử giữ tạo 0 đơn. |
| 3 · AC-06, AC-07 | Lần lượt bỏ mô tả, địa điểm, hết suất, để giờ vừa đến, nhập 0 hoặc số lẻ cho giá/số ghế, bỏ giá ở riêng suất thứ hai. Sửa hết, cho hai yêu cầu xuất bản đến cùng lúc, thử lại sau mất phản hồi. Chạy thêm sự kiện không ảnh. | UI chỉ đúng trường và suất. Mỗi ca sai tạo 0 sự kiện công khai và 0 ghế bán mới. Mỗi lần xuất bản thành công để đúng 1 sự kiện, 2 suất và 32 ghế theo suất trong bộ hai suất. |
| 3 · AC-08, AC-09, AC-10 | Thử sửa tên/địa điểm/giờ/giá/ghế trước lần mua đầu. Lan mua A01 lúc 19:00 giá 150.000 đ, mở lại vé. Mai sửa mô tả và ảnh. Mở suất 21:00 giá 180.000 đ và link demo riêng. | Thông tin đã chốt bị khóa. Mô tả và ảnh cập nhật công khai. Lan có đúng một vé, A01 suất sau còn trống. Vé cũ và phạm vi PUBLIC/DEMO_ONLY khớp kết quả trước V6. |
| 4 · AC-11, AC-12 | Dùng sự kiện mới, suất 19:00 có 20 ghế. Lan giữ A01, mở thanh toán, để tới đúng hạn. Minh giữ lại, trả đủ trong hạn. Trả kết quả thu muộn cho Lan trong bài tích hợp với đồng hồ điều khiển. Làm mới thống kê của Mai sau mỗi bước, thử lại bằng An và Lan. | Theo thứ tự trống/giữ/bán thấy 19/1/0 → 20/0/0 → 19/1/0 → 19/0/1. Suất 21:00 luôn 12/0/0. Thu muộn vẫn 1 vé cho Minh và 0 vé cho Lan. Chỉ Mai đọc được số liệu quản lý. |

Trên Supabase dev, thử trực tiếp các bước tạo, thay ảnh, xuất bản, giữ và mua, đợi một lượt giữ hết hạn rồi cho khách khác mua lại. Bài tích hợp trên máy chứng minh ranh giới đúng thời điểm, rollback và hai lần xuất bản đồng thời. Ghi riêng môi trường, SHA, ca, kết quả quan sát và ID dữ liệu thử. Chỉ dọn dữ liệu thuộc lượt vừa tạo qua danh sách ID, sau đó kiểm lại vé cũ và sự kiện ngoài lượt. Mọi kết quả ở bảng trên là **kỳ vọng** cho giai đoạn triển khai.
