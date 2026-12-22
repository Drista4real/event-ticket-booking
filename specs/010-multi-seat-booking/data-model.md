# 010 · Mô hình dữ liệu

| Trường | Ràng buộc và chuyển trạng thái |
|---|---|
| Hold.seats | 1–6 mã ghế khác nhau, cùng suất. Yêu cầu nhóm kèm giá dự kiến từng ghế theo định dạng 005. |
| Booking.items | Một dòng cho mỗi ghế theo suất. Giá chốt không âm, tối đa 17 chữ số nguyên và 2 chữ số thập phân. Duy nhất theo đơn và ghế theo suất. |
| Booking.status | Cùng chủ và hạn cho cả nhóm. PENDING_PAYMENT chuyển một lần sang CONFIRMED hoặc EXPIRED. Từ đúng hạn không còn quyền mua. |
| SessionSeat.status | AVAILABLE chuyển sang HELD kèm chủ hiện tại. Khi hết hạn chỉ trả về AVAILABLE nếu còn thuộc đơn đó. Khi xác nhận chuyển tất cả sang SOLD. |
| Attempt.amount | Tổng giá chốt tính theo VND, numeric(20,2). Vẫn chỉ một lần chờ và một khoản thu áp dụng cho cả đơn. |
| Ticket.sessionSeat | Một mã vé riêng cho ghế đã bán. Duy nhất trên ghế theo suất và phải tham chiếu đúng dòng đơn. V12 bỏ duy nhất trên riêng mã đơn và thêm chỉ mục tra cứu theo đơn. |

V12 giữ mọi dòng có sẵn. Không sửa các migration cũ. Đơn cũ có đúng một dòng. Dữ liệu danh sách nhóm theo đơn, số vé lấy theo từng ghế để không nhân số dòng.
