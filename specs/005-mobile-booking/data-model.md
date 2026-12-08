# 005 · Mô hình dữ liệu

| Đối tượng | Trường và ràng buộc |
|---|---|
| `Event` | Giữ `id`, `name`. V5 thêm `visibility` bắt buộc, nhận `INTERNAL`, `PUBLIC`, `DEMO_ONLY`; mặc định `INTERNAL`. `imageUrl` nullable, ánh xạ từ `image_url`; nếu có phải là HTTPS hoặc đường dẫn nội bộ cùng origin hợp lệ. Phần tải ảnh thuộc tính năng dành cho nhà tổ chức sau này. |
| `EventCard` | DTO công khai, lấy `eventId`, `name`, `imageUrl` từ sự kiện `PUBLIC`. `nextStartsAt` là thời điểm bắt đầu gần nhất còn trong tương lai, UTC; chỉ danh sách trang chủ yêu cầu trường này có giá trị. `priceFrom` là số tiền VND dạng chuỗi thập phân bất biến, nullable nếu không có giá của suất tương lai đang mở. |
| `SessionInventory` | Giữ quan hệ `event_sessions.event_id`, ghế và giá sẵn có. API đọc trả `sessionId`, `saleStatus`, `serverNow` và danh sách ghế với trạng thái `AVAILABLE`, `HELD`, `SOLD`. Giữ đã quá hạn được chiếu là trống khi đọc nếu còn bán. |
| `HoldConfirmation` | State tạm ở frontend gồm nguồn `catalog` hoặc `demo`, ID sự kiện/suất/ghế, giá đã xem và đích quay về nội bộ. Không lưu token, mã đơn hay thông tin đăng nhập trong state này. Với phiên 005, `expectedPrice` là giá ghế được xác nhận dạng chuỗi thập phân VND, không âm, tối đa 2 chữ số thập phân và vừa `NUMERIC(19,2)`. |
| `Booking`, `PaymentAttempt`, `Ticket` | Dùng dữ liệu 001–003, gồm giá đã chốt, hạn giữ, trạng thái, mã tra cứu và vé. Truy cập theo chủ đơn. Đơn cũ đọc theo ID và liên kết đã lưu, kể cả khi sự kiện chưa công khai hoặc suất cũ thiếu sự kiện. |

Migration V5 bổ sung cột. Các fixture 004 hiện có khớp tên đầy đủ `Demo đặt vé · <UUID lượt> · <Mua vé | Tranh ghế | Hết hạn>` được đánh dấu `DEMO_ONLY`. Tên gần giống giữ `INTERNAL`. Seed 004 ghi phạm vi `DEMO_ONLY` cho fixture mới và giữ quy tắc verify/cleanup theo manifest. Bộ seed công khai riêng tạo sự kiện `PUBLIC` theo ID biết trước trong môi trường thử được chọn; chạy lại giữ định danh và đơn gắn với dữ liệu đã có.

Chuyển trạng thái nghiệp vụ vẫn theo 001–002. Khi bấm giữ, kiểm tra trạng thái suất và ghế rồi so giá với `expectedPrice` trong transaction giữ ghế hiện có. Chỉ tạo `PENDING_PAYMENT` khi đủ điều kiện. Thành công, hết hạn và thu muộn tiếp tục do dữ liệu máy chủ quyết định. [Hợp đồng](contracts/mobile-booking.md)
