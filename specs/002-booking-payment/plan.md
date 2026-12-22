# Kế hoạch 002 · Thanh toán đơn giữ ghế

**[Đã nghiệm thu](quickstart.md)** · Nhánh tài liệu `feature/002-payment-plan` · Cơ sở nghiệp vụ là [đặc tả 002](spec.md) đã duyệt trong [PR #7](https://github.com/Drista4real/event-ticket-booking/pull/7).

## Mục tiêu và phạm vi

Linh có thể trả tiền cho đơn đang giữ A01, tra kết quả sau khi đóng trang và nhận một vé nếu quyền giữ còn hiệu lực. Khi cổng thực sự đã thu tiền nhưng không thể giao vé, khách thấy trạng thái tiền và đơn riêng biệt, vận hành tra được lý do. Cho thử lại sau thất bại đã xác minh trong hạn ban đầu. Hoàn tiền, cổng thu tiền thật, QR và soát vé thuộc giai đoạn sau.

## Các mốc bàn giao

| Mốc | Phần việc và phụ thuộc | Điều kiện qua mốc |
|---|---|---|
| 1 · Nền dữ liệu và mô phỏng | T001–T004. Nâng V1 lên V2, dựng dữ liệu thử, xác thực kết quả của cổng. | Giữ được giá của đơn cũ. PostgreSQL từ chối hai vé cho cùng ghế theo suất. Kết quả sai chữ ký không đi vào nghiệp vụ. |
| 2 · Trả tiền đúng hạn (US1, P1) | T005–T009 sau mốc 1. Mở lần thử, xác nhận đơn và trả vé qua API. | AC-01–AC-03 và AC-10. Ở 18:09:59 Linh nhận đúng một vé. Khi chưa có kết quả, tải lại trang không sinh thêm lần thử. Đây là bản trình diễn đầu tiên. |
| 3 · Thu muộn và hết hạn (US2, P1) | T010–T012 sau mốc 2. Phối hợp với luồng hết hạn 001 và ghi hồ sơ đối soát. | AC-04–AC-06. Ở đúng 18:10:00, đơn cũ hết hạn, 0 vé. Nếu lần thử còn PENDING, khách thấy kết quả chưa rõ và mã lần thử để tra cứu. Thử cả ghế trống, Minh đang giữ và Minh đã mua. |
| 4 · Thử lại, gửi trùng và đối soát (US3, P2) | T013–T016 sau mốc 3. Xử lý thất bại, nhiều thông báo và sai lệch. | AC-07–AC-10 cùng hai ca biên của đặc tả. Hai thông báo đồng thời cho tối đa một vé. Mọi khoản thu thừa truy vết được. |
| 5 · Nghiệm thu tích hợp | T017–T018 sau mốc 4. Hồi quy 001, thử lại sau lỗi giữa chừng và chạy trên Supabase phát triển. | SC-01–SC-04 có bằng chứng lớp HTTP và dữ liệu. Kịch bản dùng hai khách, vé duy nhất, đúng chủ, hạn gốc và các khoản cần đối soát. |

Mỗi mốc triển khai sau khi kế hoạch được duyệt sẽ có PR riêng vào `develop`. Theo dõi tiến độ và thứ tự test trước, triển khai sau ở [danh sách task](tasks.md).

## Bối cảnh kỹ thuật và tổ chức thư mục

Tiếp tục dùng Java 25, Spring Boot, Spring Security, JPA/JDBC, Flyway và PostgreSQL trên Supabase. Maven Wrapper và Testcontainers kiểm thử trên PostgreSQL 17.12. Giai đoạn này bàn giao hành vi cho khách qua API và một cổng mô phỏng dùng trong test/dev. Có thể nghiệm thu toàn bộ bằng hai danh tính khách mà không cần xây màn hình thanh toán.

| Vị trí dưới thư mục backend | Trách nhiệm |
|---|---|
| `src/main/java/vn/eventbooking/payment/{api,application,persistence,gateway}/` | Hợp đồng cho khách và cổng, xử lý kết quả, lưu lần thử, khoản thu, vé và đối soát. |
| `src/main/java/vn/eventbooking/{booking,inventory}/` | Tái sử dụng đơn, giá chốt, khóa ghế, đồng hồ và quy tắc hết hạn của 001. |
| `src/main/resources/db/migration/` | V2 thêm dữ liệu thanh toán. |
| `src/test/java/vn/eventbooking/` | Ca nghiệp vụ, API, tranh chấp và phép thử riêng cho Supabase phát triển. |

## Quyết định cần kiểm tra khi triển khai

1. Xác thực nguồn trước khi tác động nghiệp vụ. Đọc đơn qua dòng đơn lịch sử để tìm được A01 cả sau khi ghế đã chuyển chủ. Với kết quả đã ghi, so nội dung và trả lại kết quả hoặc ghi sai lệch trước khi xét hạn lần nữa.
2. Các luồng thay đổi cùng ghế đều khóa dòng ghế trước khi cập nhật đơn và lần thử. Đọc lại trạng thái, chủ ghế và đồng hồ sau khi có khóa. Dùng thời điểm UTC đến microgiây như 001. Nếu không tìm được đơn ứng với chứng từ hợp lệ, chỉ ghi bằng chứng và lý do đối soát.
3. Ghi kết quả thanh toán, xác nhận đơn, bán ghế và cấp vé trong một giao dịch. Khóa duy nhất ở PostgreSQL bảo vệ cả khi hai tiến trình xử lý đồng thời. Gặp tranh chấp định danh thì đọc lại kết quả đã commit và so nội dung. Trường hợp hết hạn phải commit được trạng thái EXPIRED và khoản cần đối soát kể cả khi từ chối một yêu cầu mới.
4. Mô phỏng chỉ bắt đầu sau khi lần thử đã được lưu. Dùng mã lần thử ổn định để tiếp tục mô phỏng nếu tiến trình ngắt giữa hai bước. Mất phản hồi sau commit cho phép gửi lại cùng tham chiếu. Không gọi dịch vụ từ xa trong lúc giữ khóa ghế.

## Đối chiếu quy ước

Constitution hiện là mẫu chưa điền. Quy tắc áp dụng trước và sau thiết kế là [quy ước Git](../../AGENTS.md), phạm vi [001](../001-session-seat-hold/spec.md) và [002](spec.md). Thiết kế dùng một backend, một cơ sở dữ liệu và một giao dịch cho quyết định bán ghế. Đã chốt dùng VND cho cổng mô phỏng. Người phụ trách đối soát có quyền chỉ đọc.

[Quyết định thiết kế](research.md) · [Mô hình dữ liệu](data-model.md) · [Hợp đồng giao tiếp](contracts/payments.md) · [Hướng dẫn nghiệm thu](quickstart.md)
