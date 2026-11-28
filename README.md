# Event Ticket Booking System

Ứng dụng đặt ghế theo số cho từng suất diễn. Tính năng đầu tiên cho phép mỗi yêu cầu giữ một ghế, sử dụng Spring Boot và PostgreSQL trên Supabase.

| Thư mục | Nội dung |
|---|---|
| `specs/` | Mỗi tính năng có một thư mục đánh số chứa đặc tả, kế hoạch, mô hình dữ liệu và hợp đồng API. |
| `backend/` | Dành cho ứng dụng Java, migration Flyway và kiểm thử PostgreSQL. |
| `frontend/` | Dành cho ứng dụng React và TypeScript. |
| `.specify/` | Cấu hình dự án, workflow, script PowerShell và mẫu của Spec Kit. |
| `.agents/skills/` | Các skill Spec Kit cài cho Codex trong dự án này. |

**Tính năng 001:** [Đặc tả A01 đã duyệt](specs/001-session-seat-hold/spec.md) · [Kế hoạch chờ duyệt](specs/001-session-seat-hold/plan.md) · [Mô hình dữ liệu](specs/001-session-seat-hold/data-model.md) · [Hợp đồng API](specs/001-session-seat-hold/contracts/seat-holds.md).
