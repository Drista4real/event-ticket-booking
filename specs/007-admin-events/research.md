# 007 · Quyết định thiết kế

## Phân quyền và nhận diện sự kiện

Spring Security đã xác thực JWT, còn quyền tổ chức của 006 được tra từ `sub`. Dùng cùng cách cho danh sách admin cấp sẵn trong `booking_app`. Mỗi API quản trị kiểm lại quyền trước khi đọc hoặc ghi. Thêm `canAdmin` bên cạnh `canOrganize` trong phản hồi capabilities để trang web chọn lối vào cho đúng tài khoản. Hai quyền độc lập. [BookingSecurity](../../backend/src/main/java/vn/eventbooking/booking/api/BookingSecurity.java) · [Capabilities hiện tại](../../backend/src/main/java/vn/eventbooking/organizer/OrganizerEventsController.java)

Dùng UUID đầy đủ của sự kiện làm mã tìm kiếm và mã trên bước xác nhận. Hai workshop trùng tên đã có hai UUID riêng. Bảng người tổ chức ở V6 chỉ lưu UUID, nên đề xuất thêm tên hiển thị tùy chọn khi cấp tài khoản. Admin phân biệt được người có mã nhưng chưa đặt tên với sự kiện cũ chưa có chủ. Cách này cũng tránh phải cấp cho backend quyền đọc danh sách người dùng Supabase Auth. [Migration V6](../../backend/src/main/resources/db/migration/V6__create_organizer_workspace.sql)

## Ngừng bán và quyền giữ ghế

Một bản ghi ngừng bán gắn với mã sự kiện là đủ cho phiên bản đã chốt. Khóa duy nhất theo sự kiện đồng thời bảo vệ lịch sử. Việc đổi visibility thành `INTERNAL` sẽ lẫn sự kiện từng công khai với dữ liệu nội bộ. Việc chỉ đóng các suất cũng chưa đủ vì danh sách trang chủ hiện lọc thời gian của suất mà chưa xét trạng thái ngừng bán ở cấp sự kiện. [CatalogQuery](../../backend/src/main/java/vn/eventbooking/catalog/CatalogQuery.java)

Cả lệnh giữ ghế và lệnh ngừng bán cùng khóa hàng sự kiện trong một giao dịch PostgreSQL. Giữ ghế lấy `FOR SHARE`, ngừng bán lấy `FOR UPDATE`. Sau khi lấy được khóa, dùng **câu truy vấn tiếp theo** để đọc bản ghi ngừng bán ở mức `READ COMMITTED`. Điều này quan trọng khi một giao dịch phải đợi giao dịch kia commit. Khóa chia sẻ cho phép hai lượt giữ ở các ghế khác nhau cùng đi tiếp. Khóa suất và ghế của 001 tiếp tục phân xử ở bước sau. [Khóa hàng trong PostgreSQL](https://www.postgresql.org/docs/17/explicit-locking.html#LOCKING-ROWS) · [Read Committed](https://www.postgresql.org/docs/17/transaction-iso.html#XACT-READ-COMMITTED) · [Khóa suất và ghế hiện tại](../../backend/src/main/java/vn/eventbooking/inventory/SessionSeatRepository.java)

Áp dụng quyết định này cho trang chủ, link cũ và lệnh giữ trực tiếp. Từ khi commit, tất cả các suất của sự kiện có trạng thái bán hiệu lực là đóng. Trạng thái soạn của Mai vẫn là `PUBLISHED`. Luồng xuất bản lại của 006 trả về sự kiện đã xuất bản, còn cập nhật ảnh chỉ thay nội dung ảnh và URL. Mốc 2 kiểm lại cả hai thao tác. [Xuất bản 006](../../backend/src/main/java/vn/eventbooking/organizer/OrganizerPublishingService.java) · [Thay ảnh bìa](../../backend/src/main/java/vn/eventbooking/organizer/OrganizerCovers.java)

## Số ghế và quyền mua của khách

Tách phần tổng hợp số ghế theo suất trong `OrganizerStatsQuery` để tái sử dụng sau bước kiểm quyền tương ứng của admin hoặc của chủ sự kiện. Đếm trên ghế và đơn hiện giữ ghế tại cùng một `asOf`. Một đơn có thể có nhiều lần thử trả tiền nên số lần thử không thể dùng để tính ghế đã bán. [Thống kê 006](../../backend/src/main/java/vn/eventbooking/organizer/OrganizerStatsQuery.java)

Đóng bán giới hạn việc **tạo đơn mới**. Việc trả tiền, cấp vé và đọc đơn đã có dùng mã đơn, chủ đơn, giá đã chốt, thời điểm xác minh và hạn giữ. Đưa bộ kiểm tra ngừng bán vào bước thanh toán sẽ khiến Lan mất quyền đã được xác lập trước đó. Mốc 3 kiểm từ các điểm vào hiện có và dùng đồng hồ điều khiển được cho ca đúng hạn. [Giữ ghế](../../backend/src/main/java/vn/eventbooking/booking/application/SeatHoldService.java) · [Mở lần thanh toán](../../backend/src/main/java/vn/eventbooking/payment/application/PaymentAttemptService.java) · [Xét kết quả thu tiền](../../backend/src/main/java/vn/eventbooking/payment/application/PaymentResultService.java)
