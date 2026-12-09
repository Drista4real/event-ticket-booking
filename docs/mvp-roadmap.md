# Lộ trình MVP · Từ chọn suất đến nhận vé

Lan mở một đường dẫn, đăng nhập, chọn suất 19:00 của một sự kiện đã có lịch và thấy A01 còn trống. Lan giữ ghế, biết mình còn bao lâu để trả tiền, thanh toán qua cổng mô phỏng rồi mở lại vé của mình. Nếu Minh cùng chọn A01 hoặc tiền của Lan đến muộn, mỗi người đều thấy đúng quyền mua ghế và tình trạng đơn của mình.

## Bốn chặng đến bản demo

| Chặng | Sản phẩm bàn giao | Cách tự kiểm tra |
|---|---|---|
| 1. Giữ ghế theo suất · Hoàn thành | Backend giữ một ghế cho một đơn, trả hạn giữ và cho chủ đơn tra cứu. Đã kiểm chứng với hai khách trên Supabase. | Lan và Minh cùng giữ A01 của suất 19:00. Chỉ một người thành công. Khi lượt giữ hết hạn, khách khác có thể đặt lại. [Kết quả chặng 1](../specs/001-session-seat-hold/quickstart.md) |
| 2. Thanh toán mô phỏng và cấp vé · Hoàn thành | Khách xem được cả kết quả thu tiền và kết quả mua ghế. Đã nghiệm thu với hai khách trên Supabase. | Trả đủ trong hạn nhận đúng một vé. Thất bại đã xác minh cho phép thử lại trong hạn ban đầu. Thu tiền sau khi hết hạn cho 0 vé và một khoản cần đối soát. [Đặc tả 002](../specs/002-booking-payment/spec.md) · [Kết quả nghiệm thu 002](../specs/002-booking-payment/quickstart.md) |
| 3. Đặt vé trên web · Hoàn thành | [Đặc tả 003](../specs/003-web-booking/spec.md). Bổ sung tra cứu sự kiện, suất và ghế trống. Nối giao diện đăng nhập, chọn ghế, đếm ngược, thanh toán và xem lại vé với backend. | Từ trang đầu, Lan mua A01 bằng trình duyệt, đóng trang rồi đăng nhập lại và tìm được vé đúng suất. Minh mở danh sách ghế cũ vẫn được báo nếu A01 đã có chủ. [Kết quả nghiệm thu 003 trên Supabase dev](../specs/003-web-booking/quickstart.md#kết-quả-nghiệm-thu) |
| 4. Chia sẻ bản demo · Hoàn thành | Deploy trên Render Free với Supabase Free. Hai tài khoản dùng chung một URL HTTPS. [Mở demo](https://event-ticket-booking-demo.onrender.com) | Đã nghiệm thu ca mua, tranh ghế, hết hạn và kiểm quyền xem đơn. Kết quả tự thử và bằng chứng Playwright cho bước Minh giữ lại ghế được ghi tại [bàn giao T023](../specs/004-shared-demo/quickstart.md#đối-chiếu-lượt-tự-thử--09122026). |

**MVP đã hoàn thành bốn chặng.** Một ghế mang cùng số A01 ở hai suất là hai quyền mua độc lập. Cổng thu tiền thật, quy trình hoàn tiền, QR soát vé và màn hình quản trị sự kiện dành cho giai đoạn sau.

## Sau MVP

**005 · Đặt vé dễ dùng trên điện thoại** đã nghiệm thu sáu màn hình trên máy, Supabase dev và Render. Khách xem sự kiện trước khi đăng nhập, xác nhận giữ ghế với giá mới nhất, rồi đọc kết quả thanh toán và tìm lại vé trong **Đơn của tôi**. [Kết quả nghiệm thu 005](../specs/005-mobile-booking/quickstart.md#nghiệm-thu-mốc-4--09122026)

**006 · Người tổ chức tự xuất bản sự kiện** đã hoàn thành và chạy trên Render. Mai có thể tự mở bán một workshop, Lan mua A01 lúc 19:00 và số ghế đã bán tăng ở đúng suất đó. Người tổ chức xem được số ghế trống, đang giữ và đã bán theo từng suất. [Kết quả nghiệm thu 006 trên Supabase dev](../specs/006-organizer-publishing/quickstart.md#nghiệm-thu-t025-trên-supabase-dev)

**007 · Quản trị sự kiện đã xuất bản** đã hoàn thành và được tự thử trên Render ở bản `d4d5ca9`. Admin ngừng bán đúng workshop. Lan đã giữ A01 vẫn trả được trong hạn và nhận một vé. Minh bị chặn khi giữ ghế mới ở workshop đã dừng và vẫn đặt được ở workshop còn mở. [Nghiệm thu 007](../specs/007-admin-events/quickstart.md#kết-quả-mốc-4--t021t023) · [Bản đã triển khai](https://github.com/Drista4real/event-ticket-booking/commit/d4d5ca916be64a4a71cd69fb1c6d0defde773c8e)

**008 · Mở bán lại sự kiện** đã duyệt đặc tả và đang chờ duyệt kế hoạch triển khai. Admin mở lại toàn bộ sự kiện bằng một quyết định. Khách dùng đường dẫn cũ và chỉ giữ được ghế trống ở suất chưa bắt đầu, còn cho phép bán. [Đặc tả 008](../specs/008-reopen-event-sales/spec.md) · [Kế hoạch theo mốc](../specs/008-reopen-event-sales/plan.md) · [Danh sách task](../specs/008-reopen-event-sales/tasks.md)

## Cách theo dõi tiến độ

001 và 002 là mã tính năng. Mỗi tính năng có đặc tả, kế hoạch và các task riêng. Các chặng trên mô tả kết quả khách nhận được. Khi lên lịch sprint, chọn một kết quả có thể demo, ghi điều kiện đạt và ghép các task cần thiết vào sprint đó. Khi một chặng đạt, cập nhật trạng thái tại đây và gắn đường dẫn đến bằng chứng nghiệm thu.
