# Backend đặt vé sự kiện

## Chạy mốc 1 của tính năng 001 trên máy phát triển

Cần JDK 25 và Docker Engine chạy Linux containers. Mở PowerShell trong thư mục `backend/`.

```powershell
.\mvnw.cmd '-Dtest=SeatSchemaTest' test
.\mvnw.cmd verify
```

Testcontainers khởi tạo PostgreSQL trống, Flyway dựng schema `booking_app`, rồi bộ test thêm A01 vào hai suất 19:00 và 21:00. Hai phép thử xác nhận có thể mở bán cùng ghế vật lý ở hai suất và PostgreSQL từ chối bản ghi trùng trong cùng suất. Mỗi test tự rollback dữ liệu. Image mặc định là `postgres:18-alpine`. Để đối chiếu với phiên bản chính của project Supabase, dùng ví dụ `-Dtest.postgres.image=postgres:17-alpine` nếu project chạy PostgreSQL 17.

## Hết hạn và tranh ghế của tính năng 001

Chạy `.\mvnw.cmd '-Dtest=SeatExpiryTest,SeatContentionTest' test` trong `backend/`. Các test điều khiển đồng hồ backend và gọi tác vụ dọn trực tiếp. Ca tranh ghế cho 2 hoặc 100 khách xuất phát cùng lúc tại service; các giao dịch dùng pool kết nối PostgreSQL của ứng dụng. Test đối chiếu người thắng với chủ ghế và đếm số đơn, dòng đơn thực tế.

Khi ứng dụng chạy, tác vụ nền mặc định xét tối đa 100 lượt quá hạn mỗi 30 giây và bỏ qua ghế đang bị khóa ở lượt quét đó. Có thể cấu hình lịch bằng `booking.expiry-cron`. Đọc đơn hoặc đặt lại ghế sẽ kiểm tra hạn ngay trong giao dịch, kể cả giữa hai lần quét.

## Kết nối project Supabase phát triển

Trong mục **Connect**, lấy endpoint direct của project phát triển, hoặc dùng **Session pooler** khi máy chỉ có IPv4. Dùng tài khoản PostgreSQL cho JDBC. Lấy chứng chỉ gốc từ **Database settings** và đặt `sslmode=verify-full`, `sslrootcert` trong JDBC URL. Lấy tên người dùng theo đúng loại endpoint đã chọn. [Kết nối PostgreSQL trên Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres)

| Biến môi trường của tiến trình backend | Giá trị cần cung cấp |
|---|---|
| `SPRING_DATASOURCE_URL` | JDBC URL của ứng dụng, dạng `jdbc:postgresql://HOST:5432/postgres?sslmode=verify-full&sslrootcert=C:/certs/supabase.crt` |
| `SPRING_DATASOURCE_USERNAME`, `SPRING_DATASOURCE_PASSWORD` | Thông tin tài khoản ứng dụng |
| `SPRING_FLYWAY_URL`, `SPRING_FLYWAY_USER`, `SPRING_FLYWAY_PASSWORD` | JDBC URL và tài khoản migration của cùng database |
| `DB_POOL_SIZE` | Số kết nối tối đa cho mỗi tiến trình ứng dụng, mặc định 5 |

Trong project phát triển, tài khoản migration cần quyền tạo schema `booking_app` hoặc sở hữu schema đã chuẩn bị sẵn. Tài khoản ứng dụng cần `USAGE` trên schema và quyền đọc/ghi các bảng nghiệp vụ theo chức năng. Giữ schema này ngoài danh sách schema exposed của Data API. Cung cấp mật khẩu qua môi trường hoặc secret manager của máy chạy.

Khi đã chọn đúng project phát triển và thiết lập các biến trên, chạy `.\mvnw.cmd spring-boot:run`. Khi khởi động, Flyway áp dụng các migration còn thiếu và Hibernate kiểm tra mapping. Dữ liệu mẫu chỉ nằm trong `src/test/resources/fixtures/`.

## API giữ ghế của tính năng 001

Trước khi khởi động backend, đặt `BOOKING_JWT_ISSUER` thành `https://<project-ref>.supabase.co/auth/v1` và `BOOKING_JWT_JWKS_URI` thành URL issuer nối với `/.well-known/jwks.json`. Dùng signing key bất đối xứng ES256 hoặc RS256. Backend xác minh chữ ký, issuer, audience, thời hạn và UUID khách trong `sub`. Audience mặc định là `authenticated` và có thể cấu hình qua `BOOKING_JWT_AUDIENCE`. [JWT của Supabase Auth](https://supabase.com/docs/guides/auth/jwts)

Chạy `.\mvnw.cmd '-Dtest=SeatHoldApiTest' test` để thử hai API trên PostgreSQL trong Docker. Xem [các bước kiểm chứng với hai khách trên Supabase](../specs/001-session-seat-hold/quickstart.md).

## Tra cứu khoản thanh toán cần đối soát (002)

Flyway V3 tạo view `booking_app.payment_reconciliation`. Quản trị viên chạy các lệnh sau một lần và thay `operator_login` bằng tài khoản PostgreSQL riêng của người phụ trách. Tài khoản này chỉ nên kế thừa quyền của nhóm đối soát. Giữ schema ngoài Data API và chỉ cấp nhóm này cho vận hành.

```sql
CREATE ROLE booking_payment_reviewer NOLOGIN;
GRANT USAGE ON SCHEMA booking_app TO booking_payment_reviewer;
GRANT SELECT ON booking_app.payment_reconciliation TO booking_payment_reviewer;
GRANT booking_payment_reviewer TO operator_login;
```

Đăng nhập bằng tài khoản vận hành rồi tra mã giao dịch. Ví dụ trong một phiên SQL:

```sql
PREPARE lookup_payment(text) AS
SELECT reference, reason, booking_id, amount, currency, evidence,
       original_outcome, original_amount, original_currency, applied_booking_id
FROM booking_app.payment_reconciliation
WHERE reference = $1;
EXECUTE lookup_payment('charge-b');
```

Mỗi dòng là một bằng chứng cần xử lý. `EXTRA_PAYMENT` là khoản thu riêng cho đơn đã xác nhận. `CONFLICTING_RESULT` là thông báo khác nội dung nhưng dùng lại mã giao dịch. Đối chiếu `evidence` với các cột `original_*` để xem sai lệch. `booking_id` trống khi chưa khớp được lần thử và đơn trong bằng chứng. `applied_booking_id` cho biết khoản gốc đã được dùng để xác nhận đơn nào. Gửi lại cùng bằng chứng giữ nguyên số hồ sơ. Việc hoàn tiền thuộc phạm vi đặc tả sau.

## Ảnh bìa sự kiện V9

Trong **Quản trị sự kiện**, chọn sự kiện rồi dùng **Thêm ảnh** hoặc **Thay ảnh**, xem trước và chọn **Lưu ảnh**. Chấp nhận JPEG hoặc PNG tối đa 2 MiB. **Gỡ ảnh** yêu cầu xác nhận. Trang công khai dùng hình mặc định sau khi tải lại. Với ảnh từ đường dẫn bên ngoài, thao tác gỡ chỉ bỏ liên kết.

Admin quản lý ảnh của các sự kiện đã xuất bản, kể cả sự kiện chưa có chủ hoặc đang ngừng bán. Trạng thái bán vé giữ nguyên. Chủ sự kiện vẫn có thể thay ảnh của mình. Bản nháp vẫn thuộc khu vực tổ chức.

Triển khai backend và frontend cùng phiên bản. Trước khi chuyển sang V9, tạm dừng các tiến trình cũ có thể ghi ảnh hoặc xuất bản sự kiện. Flyway chuyển ảnh đã xuất bản vào `booking_app.event_covers`, giữ nguyên mã phiên bản và đường dẫn. Ảnh nháp ở lại `booking_app.organizer_covers`. Khi dùng tài khoản runtime tách biệt với tài khoản migration, cấp thêm các quyền sau cho role backend thực tế sau khi chạy V9.

```sql
GRANT SELECT, INSERT, UPDATE, DELETE ON booking_app.event_covers TO booking_runtime;
GRANT DELETE ON booking_app.organizer_covers TO booking_runtime;
```

Chi tiết sự kiện cho admin trả về `cover.version` và `cover.imageUrl`. Tại `/api/v1/admin/events/{eventId}/cover`, dùng GET kèm `?v={version}` để xem ảnh đã tải lên. PUT nhận trực tiếp dữ liệu ảnh. PUT và DELETE cần header `If-Match` chứa mã phiên bản trong dấu ngoặc kép, hoặc `"none"` khi chưa có phiên bản. Nếu nhận HTTP 412, tải lại chi tiết để kiểm tra ảnh hiện tại trước khi thao tác tiếp.

## Ảnh đại diện V10

Áp dụng [V10](src/main/resources/db/migration/V10__account_avatars.sql) trước khi triển khai phiên bản có ảnh đại diện. Profile `demo` tắt Flyway, nên cần chạy migration riêng. Nếu backend dùng role runtime khác với role migration, thay `booking_runtime` bằng tên role thực tế và cấp quyền sau khi chạy V10.

```sql
GRANT SELECT, INSERT, UPDATE, DELETE ON booking_app.account_avatars TO booking_runtime;
```

Mọi thao tác tại `/api/v1/me/avatar` dùng tài khoản trong phiên đăng nhập. GET trả JPEG hoặc HTTP 204 khi chưa có ảnh. PUT nhận trực tiếp JPEG 256 × 256 px, tối đa 128 KiB. Máy chủ giải mã và ghi lại ảnh trước khi thay bản cũ. DELETE xóa ảnh của tài khoản hiện tại.
