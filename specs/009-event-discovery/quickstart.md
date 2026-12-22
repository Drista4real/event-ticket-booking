# 009 · Kiểm tra danh mục và tìm kiếm

## Dữ liệu và quyền truy cập

Flyway V11 bổ sung các cột tùy chọn. Với role JDBC chỉ có quyền cập nhật theo cột như hướng dẫn 006, cấp thêm quyền sau khi chạy migration. Thay `booking_runtime` bằng tên role thực tế.

```sql
GRANT UPDATE (category, city, address) ON booking_app.organizer_events TO booking_runtime;
```

Các sự kiện mẫu của `scripts/demo/seed-public-catalog.sql` và bản demo tháng 1 có địa điểm, địa chỉ và mô tả minh họa. V11 chỉ điền thông tin cho các mã mẫu công khai khớp tên và không có bản ghi tổ chức. Không chạy lại script tạo dữ liệu để cập nhật demo.

## Hợp đồng dữ liệu

Tạo bản nháp bằng `POST /api/v1/organizer/events` với tên như 006. Chủ sự kiện bổ sung dữ liệu bằng `PATCH /api/v1/organizer/events/{id}`.

```json
{
  "category": "ART",
  "location": "Xưởng Mộc",
  "address": "12 đường Đề Thám",
  "city": "Cần Thơ",
  "description": "Cùng thực hành kỹ thuật in khắc gỗ."
}
```

| Trường | Quy tắc |
|---|---|
| `category` | `MUSIC` (Âm nhạc), `WORKSHOP`, `SPORT` (Thể thao), `ART` (Nghệ thuật), `CONFERENCE` (Hội thảo), `FILM` (Điện ảnh), `OTHER` (Khác) |
| `location` | Tên địa điểm hoặc địa điểm dạng văn bản như 006, bắt buộc khi xuất bản |
| `city` | Tỉnh hoặc thành phố, tối đa 80 ký tự |
| `address` | Địa chỉ một dòng, tối đa 240 ký tự |

Bỏ qua trường khi muốn giữ giá trị cũ, gửi `null` để xóa trong bản nháp. Trường sai kiểu, mã danh mục lạ hoặc vượt giới hạn trả 400. Gửi trường đã khóa sau xuất bản trả 409. Hai API `GET /api/v1/catalog/events` và `GET /api/v1/catalog/events/{id}` đều trả các trường mới khi có dữ liệu. Mô tả chỉ xuất hiện ở chi tiết. Trình duyệt tìm và lọc trên danh sách công khai đã tải.

## Thử theo luồng

1. Tạo bản nháp tên “Workshop bên sông”, nhập dữ liệu trên, lưu và mở lại. Khách chưa thấy bản nháp.
2. Thêm suất tương lai, giá và số ghế, rồi xuất bản. Kiểm tra các trường mới đã khóa và mô tả vẫn có thể sửa.
3. Ở cửa sổ khách, gõ `DE THAM moc`. Chọn **Nghệ thuật** và **Cần Thơ**, kiểm tra thẻ, mở chi tiết và chọn suất.
4. Thử một từ khóa không khớp rồi bấm **Xóa bộ lọc**. Kiểm tra cả tìm theo địa chỉ không dấu, lịch và sự kiện cũ không có ảnh.
5. Chạy các lệnh kiểm thử trong [README](../../README.md#chạy-kiểm-thử-cục-bộ). Backend dùng PostgreSQL Testcontainers trong GitHub Actions.
