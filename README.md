# Event Ticket Booking System

Ứng dụng đặt ghế theo số cho từng suất diễn. Tính năng đầu tiên cho phép mỗi yêu cầu giữ một ghế, sử dụng Spring Boot và PostgreSQL trên Supabase.

| Thư mục | Nội dung |
|---|---|
| `specs/` | Mỗi tính năng có một thư mục đánh số chứa đặc tả, kế hoạch, mô hình dữ liệu và hợp đồng API. |
| [backend/](backend/README.md) | Ứng dụng Spring Boot, migration Flyway, cách cấu hình Supabase và chạy kiểm thử PostgreSQL. |
| `frontend/` | Dành cho ứng dụng React và TypeScript. |
| `.specify/` | Cấu hình dự án, workflow, script PowerShell và mẫu của Spec Kit. |
| `.agents/skills/` | Các skill Spec Kit cài cho Codex trong dự án này. |

**Tính năng 001:** [Đặc tả A01 đã duyệt](specs/001-session-seat-hold/spec.md) · [Kế hoạch](specs/001-session-seat-hold/plan.md) · [Danh sách task](specs/001-session-seat-hold/tasks.md) · [Mô hình dữ liệu](specs/001-session-seat-hold/data-model.md) · [Hợp đồng API](specs/001-session-seat-hold/contracts/seat-holds.md).

## Chọn tính năng A01 trong Spec Kit bằng PowerShell

Sau khi clone, mở PowerShell tại thư mục gốc `event-ticket-booking`. Để xem A01 khi PR #1 đang chờ duyệt, chạy `git switch feature/session-seat-hold`. Sau khi PR được merge, bạn có thể dùng các lệnh dưới đây ngay trên nhánh `develop` đã cập nhật.

```powershell
$env:SPECIFY_FEATURE_DIRECTORY = 'specs/001-session-seat-hold'
./.specify/scripts/powershell/check-prerequisites.ps1 -RequireSpec -Json
```

Khi thành công, `FEATURE_DIR` trỏ tới thư mục `specs/001-session-seat-hold` trong bản clone của bạn và `AVAILABLE_DOCS` liệt kê `data-model.md`, `contracts/`. Script kiểm tra cả `spec.md` và `plan.md`, đồng thời lưu lựa chọn vào `.specify/feature.json` ở máy bạn. Lần sau mở PowerShell trong cùng bản clone, chỉ cần chạy lại dòng kiểm tra.
