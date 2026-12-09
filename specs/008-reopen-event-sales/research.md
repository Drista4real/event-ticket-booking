# 008 · Các quyết định thiết kế

| Vấn đề thấy trong 007 | Lựa chọn cho 008 và lý do |
|---|---|
| V7 chỉ cho một dòng trong `event_sales_stops` cho mỗi sự kiện. Xóa dòng để mở lại sẽ mất lý do và người ngừng bán. | V8 chuyển sang nhật ký chỉ thêm. Dòng V7 trở thành lần STOP số 1. Đọc trạng thái hiện tại từ quyết định mới nhất, tránh phải đồng bộ thêm một cờ dừng ở bảng sự kiện. |
| Hai admin có thể thấy cùng trạng thái STOPPED ở hai lần dừng khác nhau. Thời điểm ghi có thể trùng khi kiểm bằng đồng hồ cố định. | Mang số thứ tự quyết định đã xem vào lần xác nhận. Khóa dòng sự kiện, đọc lại số hiện tại trong câu lệnh kế tiếp, phân biệt bấm lại cùng lần với bấm từ một lần dừng cũ. Số thứ tự cũng dùng để sắp lịch sử. |
| Trong `AdminEventsQuery`, mọi suất đều hiện CLOSED khi sự kiện dừng. Số ghế trống có thể bằng 0 dù suất còn mở theo lịch. | Phản hồi chi tiết bổ sung điều kiện bán riêng từng suất tại cùng thời điểm đọc. Xét lại tại server khi xác nhận. Điều kiện này phụ thuộc trạng thái riêng và giờ bắt đầu. Hết ghế chỉ ảnh hưởng việc giữ ghế cụ thể. |
| `CatalogQuery` kiểm dòng dừng ở cả danh mục, chi tiết, link cũ và ảnh bìa. `BookingWriter` cũng đọc cờ này khi trả đơn. | Dùng chung cách đọc quyết định cuối ở tất cả điểm vào. Đọc quyết định cuối trước, sau đó mới xét loại STOP. Ghép cả lịch sử vào từng suất có thể nhân đôi số ghế thống kê. |
| `SeatHoldService` lấy khóa chung trên sự kiện trước khi khóa suất và ghế. | Giữ thứ tự khóa 007. Lệnh mở và dừng lấy khóa độc quyền trên đúng sự kiện. Ở READ COMMITTED, đọc quyết định trong câu lệnh mới sau khi lấy khóa để thấy lần ghi vừa hoàn tất. Dùng hai kết nối thật để thử cả hai thứ tự. |
| Bản 007 đọc và ghi theo schema V7. | Lên V8 và chuyển ứng dụng trong cửa sổ bảo trì của môi trường đích. Dừng bản cũ trước khi nâng và đối chiếu dữ liệu trước khi mở truy cập lại. Cách này phù hợp bản demo một dịch vụ và tránh phải duy trì hai đường ghi. |

[Hành vi gốc của 007](../007-admin-events/contracts/admin-events.md) · [Mô hình 008](data-model.md)
