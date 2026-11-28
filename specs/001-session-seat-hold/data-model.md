# Dữ liệu cho một lượt giữ ghế

| Bảng dự kiến | Dữ liệu và ràng buộc chính |
|---|---|
| `event_sessions` | UUID, thời gian diễn, trạng thái mở bán. |
| `seats` | UUID ghế vật lý, địa điểm và số ghế. Số ghế duy nhất trong từng địa điểm. |
| `session_seats` | UUID, khóa ngoại đến suất và ghế, giá bán, trạng thái và mã đơn đang giữ hoặc đã mua. Cặp suất và ghế duy nhất. Ghế trống có mã đơn rỗng. Ghế đang giữ hoặc đã bán phải tham chiếu đơn tương ứng. |
| `bookings` | UUID, mã khách, trạng thái, thời điểm giữ và thời điểm hết hạn. Lưu lịch sử các đơn đã hết hạn. |
| `booking_items` | Mỗi dòng liên kết đơn với một ghế của suất và lưu giá tại lúc đặt. Mốc đầu nhận đúng một mục qua service. Một ghế có thể xuất hiện trong lịch sử của nhiều đơn hết hạn. |

PostgreSQL trên Supabase giữ trạng thái cuối cùng. Dùng UUID cho định danh, `timestamptz` cho thời điểm, `numeric` và Java `BigDecimal` cho tiền. Đặt chỉ mục trên hạn giữ của đơn chờ để tìm các lượt cần thu hồi. Flyway quản lý schema ở `backend/src/main/resources/db/migration/`.

**Ví dụ kiểm tra lịch sử.** Linh giữ A01 suất 19:00 rồi hết hạn. Sau khi Minh đặt lại, có hai đơn lịch sử nhưng dòng A01 của suất chỉ tham chiếu đơn Minh. A01 suất 21:00 có mã dòng riêng. Đơn Linh giữ nguyên thời gian và giá ban đầu để phục vụ tra cứu và đối soát.
