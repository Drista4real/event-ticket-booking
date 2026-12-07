# 004 · Mô hình dữ liệu demo

Flyway V1–V4 và schema `booking_app` là nền cho dữ liệu demo. Lượt thử và danh tính được đối chiếu bằng manifest cục bộ của người phụ trách. 004 dùng lại các bảng hiện có và không cần migration riêng để tạo dữ liệu mẫu.

| Trường | Dữ liệu và ràng buộc |
|---|---|
| `DemoRun.projectRef` | Project ref Supabase Free dành cho demo, khác dev. Wrapper kiểm tra trùng cấu hình đã chọn, đăng nhập pooler đúng ref và SSL xác minh trước khi trả kết quả hoặc ghi dữ liệu. |
| `DemoRun.runId` | UUID duy nhất cho một lượt, sinh trước khi seed. Manifest được lưu trước giao dịch và dùng lại khi thao tác bị gián đoạn. Seed lại cùng manifest là thao tác kiểm tra, không đặt ghế về trống. |
| `DemoRun.manifest` | File cục bộ chứa project ref, run ID, ID và tên sự kiện, ID suất, khu ghế, ghế và ghế theo suất do seed tạo. Loại bỏ thông tin xác thực. Dùng ID và quan hệ để đối chiếu và dọn, dùng tên để tìm trên web. |
| `DemoGuest.role` | Hai vai Lan và Minh, mỗi vai có một tài khoản khách Supabase Auth được chuẩn bị sẵn. Credential cung cấp riêng cho hai khách. |
| `DemoGuest.userId` | UUID Auth riêng của từng khách trên project demo. So sánh với chủ đơn khi nghiệm thu. Tài khoản nghiệp vụ chỉ nhận chủ từ danh tính đã xác thực. |
| `DemoEvent.scenario` | `PURCHASE`, `CONTENTION`, `EXPIRY` là ba sự kiện độc lập trong một run. Tên hiển thị đề xuất `Demo đặt vé · <nhãn lượt> · Mua vé/Tranh ghế/Hết hạn`. |
| `DemoEvent.eventId` | Một UUID sự kiện riêng cho mỗi ca. Dùng ID để tạo suất và giới hạn dữ liệu được đưa vào truy vấn nghiệm thu. |
| `DemoSession.startsAt` | Hai suất OPEN lúc 19:00 và 21:00 của cùng ngày tương lai theo giờ Việt Nam. Dùng ngày kế tiếp theo giờ Việt Nam làm mặc định lúc tạo manifest. Khi suất đã bắt đầu cần seed lượt mới. |
| `DemoSeat.seatNumber` | Mỗi ca có A01 ở cả hai suất. A02 ở suất 19:00 của ca tranh ghế. Ghế theo suất có ID riêng và bắt đầu AVAILABLE. |
| `DemoSeat.price` | Giá mẫu **150.000,50 VND**. Giá chốt lấy từ đơn và so sánh với chứng từ của lần thanh toán áp dụng. |
| `DemoOrder.expiresAt` | Mốc do backend ghi lúc giữ. Profile demo đề xuất thời lượng 3 phút. Mở lại, hết phiên hoặc tải lại tiếp tục dùng hạn đã ghi ban đầu. |
| `DemoOrder.status` | Dùng PENDING_PAYMENT, CONFIRMED, EXPIRED theo 001–003. Khi một đơn hết hạn từ mốc gốc, trạng thái có hiệu lực và quyền giữ mới dựa trên thời gian backend. |
| `DemoOrder.ticketCount` | Thành công đúng hạn có 1 vé và 1 chứng từ thu áp dụng vào đúng đơn. Hết hạn hoặc thu muộn có 0 vé. Mã vé giữ nguyên khi mở lịch sử. |
| `DemoSeat.currentBookingId` | Đơn sở hữu của đúng ghế theo suất. Trong ca tranh, có một đơn giữ A01. Trong ca hết hạn, A01 trỏ về đơn mới của Minh sau khi giữ lại. |

## Vòng đời của lượt thử

1. **Chuẩn bị** · Sinh manifest của lượt mới, xác nhận project và trạng thái schema rồi thêm dữ liệu trong giao dịch. Nếu có cùng run ID, đối chiếu đủ định danh và dừng ở dữ liệu đã có. Nếu manifest hoặc dữ liệu khớp một phần, báo lỗi để người phụ trách đối chiếu.
2. **Chạy và đối chiếu** · Giữ ghế, thanh toán và phát vé qua API 001–003. Báo cáo chỉ lấy các hàng nối được với fixture, ghi chủ bằng vai Lan/Minh thay cho thông tin đăng nhập.
3. **Chạy lại** · Tạo run ID khác với ba sự kiện mới trên cùng URL. Chụp số liệu có thể so sánh của lượt trước và một bản ghi ngoài manifest trước/sau khi seed hoặc dọn để phát hiện thay đổi ngoài phạm vi.
4. **Dọn** · Preview số lượng và ID đã giới hạn vào đúng project/run. Trong giao dịch, xóa theo các quan hệ khóa ngoại và các đơn truy được từ đúng ghế theo suất trong manifest. Xác nhận không còn hàng fixture và bản ghi đối chứng còn nguyên. Giữ một lượt sẵn sàng trên URL khi bàn giao cho khách.
