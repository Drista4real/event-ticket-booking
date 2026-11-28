# Kế hoạch triển khai 001 · Giữ một ghế theo suất diễn

**Mốc 1 đến mốc 3 đã được duyệt triển khai · 28/11/2026**

**Đầu vào:** [Đặc tả tính năng 001 đã duyệt](spec.md). **Mục tiêu:** khách giữ được một ghế trong 10 phút, thấy hạn giữ và có thể đặt lại ghế ngay khi lượt giữ cũ hết hạn.

## Cấu trúc dự án

Dùng một repo cho ứng dụng fullstack. Backend Spring Boot là một ứng dụng triển khai duy nhất, chia package theo nghiệp vụ. Các đường dẫn Java, SQL và cấu hình dưới đây là thiết kế dự kiến cho giai đoạn triển khai.

```text
event-ticket-booking/
├── .agents/skills/                     Skill Spec Kit cho Codex
├── .specify/                           Workflow, script PowerShell, mẫu đặc tả
├── specs/001-session-seat-hold/
│   ├── spec.md                         Phạm vi và tiêu chí đã duyệt
│   ├── plan.md                         Thứ tự triển khai và kiểm chứng
│   ├── data-model.md                   Quan hệ ghế, đơn và quyền giữ
│   └── contracts/seat-holds.md         Giao ước giữa frontend và backend
├── backend/
│   ├── pom.xml                         Java 25, Spring Boot 4.x, Maven
│   └── src/
│       ├── main/java/vn/eventbooking/
│       │   ├── session/                Suất diễn và điều kiện mở bán
│       │   ├── inventory/              Ghế theo suất, truy vấn và khóa ghế
│       │   └── booking/                Đơn, quy trình giữ và hết hạn
│       │       ├── api/                HTTP, DTO, ánh xạ lỗi
│       │       ├── application/        Giao dịch giữ ghế và thu hồi lượt giữ
│       │       ├── domain/             Trạng thái và điều kiện chuyển trạng thái
│       │       └── persistence/        Lưu và đọc đơn cùng các mục trong đơn
│       ├── main/resources/
│       │   ├── application.yaml        URL, giới hạn pool và thời gian giữ
│       │   └── db/migration/           Lịch sử schema do Flyway quản lý
│       ├── test/java/vn/eventbooking/  Test theo module tương ứng
│       └── test/resources/fixtures/    Dữ liệu thử với ghế A01 ở hai suất diễn
└── frontend/                           React và TypeScript ở giai đoạn giao diện
```

## Giao dịch nào quyết định ai giữ được A01?

1. Backend nhận danh tính từ người dùng đã xác thực và nhận đúng một mã ghế trong suất. Mở một giao dịch ngắn. Kiểm tra suất còn mở bán dưới khóa đọc dùng chung để thao tác đóng bán và giữ ghế có thứ tự rõ ràng.
2. Khóa **dòng ghế của suất** bằng PostgreSQL `SELECT … FOR UPDATE` qua JPA. Sau khi lấy được khóa mới đọc giờ hiện tại của backend. Hai yêu cầu cho cùng A01 suất 19:00 lần lượt xét trạng thái đã cam kết. A01 suất 21:00 là một dòng riêng.
3. Nếu gặp lượt giữ hết hạn, kết thúc đơn cũ và giải phóng đúng ghế mà đơn cũ còn giữ. Nếu ghế trống, tạo đơn, ghi giá tại thời điểm đặt và gắn ghế với đơn mới trong cùng giao dịch. Trả kết quả cho khách sau khi commit. Nếu chỉ ghi được một phần, rollback cả lượt đặt.
4. Khi ghế còn được giữ hoặc đã bán, trả lý do tương ứng. Một tác vụ định kỳ dọn các lượt quá hạn theo lô. API vẫn áp dụng hạn trên đường đọc và đặt ghế, kể cả khi tác vụ chưa chạy. Tác vụ phải khóa lại ghế và so lại mã đơn, trạng thái, hạn giữ trước khi ghi để tránh nhả ghế đã thuộc về Minh.
5. Quy ước chung cho các thao tác cần nhiều khóa là suất (nếu cần), ghế của suất, rồi đơn. Luồng xác nhận thanh toán sau này cũng khóa ghế rồi kiểm tra đơn và hạn. Trao đổi với cổng thanh toán diễn ra ngoài giao dịch đang giữ khóa.

## Supabase trong các môi trường

| Môi trường | Kết nối và dữ liệu | Kiểm tra |
|---|---|---|
| Test tự động | Testcontainers tạo PostgreSQL riêng, cùng phiên bản chính với project Supabase đã chọn. Flyway áp dụng cùng bộ migration. Mỗi test chuẩn bị dữ liệu riêng. | Chạy được trên máy có Docker. Test tranh ghế dùng các kết nối và giao dịch độc lập. |
| Phát triển tích hợp | Spring Boot dùng JDBC tới Supabase. Ưu tiên direct connection cho backend chạy lâu dài và Flyway. Dùng session pooler nếu máy phát triển chỉ có IPv4 và endpoint trực tiếp không truy cập được. | Lấy host/user từ mục **Connect** của đúng project phát triển. Kiểm tra phiên bản PostgreSQL, SSL và giới hạn kết nối trước khi chốt cấu hình HikariCP. [Hướng dẫn kết nối Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres) |

Đề xuất đặt bảng nghiệp vụ trong schema riêng `booking_app` ngoài các schema công khai qua Data API. Frontend gọi REST API của Spring Boot. Backend đọc thông tin JDBC từ môi trường, kết nối SSL xác thực máy chủ, dùng tài khoản ứng dụng có quyền đọc/ghi cần thiết. Flyway dùng thông tin kết nối dành cho migration. Ở mốc 4, project phát triển dùng Supabase Auth để cấp JWT cho hai khách thử. Spring Security kiểm tra chữ ký và claims trước khi dùng UUID trong sub làm mã khách. [Kiểm soát truy cập Data API](https://supabase.com/docs/guides/api/securing-your-api)

## Các mốc triển khai sau khi duyệt

Mỗi mốc bắt đầu bằng ca kiểm thử tái hiện hành vi cần đạt, sau đó triển khai và chạy lại. Các lệnh dưới đây chạy từ thư mục `backend/` sau khi tạo Maven Wrapper. Dùng hậu tố `Test` để Maven Surefire chạy cả các test tích hợp trong mốc đầu.

| Mốc | Công việc và đầu ra | Bằng chứng hoàn thành |
|---|---|---|
| 1. Nền dữ liệu | Tạo dự án Maven, migration đầu tiên, fixture hai suất 19:00 và 21:00, cùng ghế A01. Gắn Hibernate ở chế độ kiểm tra schema. | `.\mvnw.cmd -Dtest=SeatSchemaTest test` áp dụng migration trên DB trống. Chấp nhận A01 ở hai suất, từ chối hai dòng A01 cho cùng suất. |
| 2. Giữ ghế | Trong `booking/application/SeatHoldService`, triển khai `hold(customerId, sessionId, seatId)`. Lấy khóa qua module inventory, tạo đúng một đơn cho một yêu cầu hợp lệ. Chuẩn bị riêng ca ghế đã bán và suất đóng bán. | `.\mvnw.cmd -Dtest=SeatHoldServiceTest test`. Kiểm AC-01, AC-08, AC-09. Lỗi giữa lúc tạo đơn và ghi ghế phải rollback, còn 0 đơn mới. |
| 3. Hết hạn và tranh ghế | Dùng `Clock` của backend để kiểm thử sát hạn mà không phải đợi thật. Dùng cùng quy tắc hết hạn trong service, đường đọc và tác vụ dọn. Đồng bộ lúc bắt đầu hai yêu cầu bằng barrier. | `.\mvnw.cmd -Dtest=SeatExpiryTest,SeatContentionTest test` (trên PowerShell đặt toàn bộ đối số `-Dtest=…` trong dấu nháy). AC-04, AC-05, AC-07 phải đạt. Kiểm thêm tác vụ dọn chạy muộn sau khi Minh đã giữ lại ghế. |
| 4. API và kiểm chứng tích hợp | Nối controller với danh tính từ Spring Security, chỉ cho khách đọc đơn của mình. Kiểm hợp đồng API với principal kiểm thử. Môi trường tích hợp dùng JWT từ nhà phát hành đã cấu hình. | `.\mvnw.cmd verify` chạy toàn bộ test. Khi có project Supabase phát triển, chạy Flyway validate sau migrate rồi thử hai khách giữ A01 bằng hai phiên riêng. Kiểm ở DB có đúng một đơn đang giữ và không có đơn thừa. |

**Điều kiện duyệt mốc giữ ghế:** AC-01, AC-04, AC-05, AC-07, AC-08 và AC-09 đạt trên PostgreSQL. Với AC-08 và AC-09 dùng fixture ghế đã bán. Trước khi kết luận đáp ứng tải, chạy thêm 100 yêu cầu hợp lệ cùng tranh một ghế trong thời hạn giữ và đếm kết quả cuối cùng. Đây là mục tiêu kiểm thử.

**Mốc tích hợp thanh toán tiếp theo:** AC-02 xác minh giao dịch đúng đơn, tiền, hạn và quyền giữ trước khi bán ghế và phát hành vé. AC-03 gửi lại kết quả cùng mã giao dịch và đếm đúng một vé. AC-06 xác minh tiền tới sau hạn, ghi đối soát và bảo toàn lượt giữ mới. Ba ca này thuộc kế hoạch thanh toán và vé.
