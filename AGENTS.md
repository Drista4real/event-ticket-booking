# Quy ước Git của dự án

## Nhánh và Pull Request

| Nhánh | Mục đích | Quy tắc |
|---|---|---|
| `main` | Chứa phiên bản ổn định, sẵn sàng cho production. | Chỉ merge từ `develop`. Không commit trực tiếp. |
| `develop` | Nhánh phát triển chính, dùng để kiểm thử tích hợp trước khi đưa lên `main`. | Nhận thay đổi từ `feature/*` và `defect/*`. |
| `feature/xxx` | Phát triển tính năng mới, ví dụ `feature/authentication`. | Khi hoàn thành, mở Pull Request vào `develop`. |
| `defect/xxx` | Sửa lỗi, ví dụ `defect/login-bug`. | Mở Pull Request sửa lỗi vào `develop`. |

## Commit message

Với tính năng giữ ghế theo suất diễn, dùng mã `001` khi đặt tên nhánh, viết tiêu đề PR, commit và tài liệu. `A01` là số ghế trong ví dụ nghiệp vụ và dữ liệu kiểm thử.

Dùng định dạng `<type>: <short description>` với một dấu cách sau dấu hai chấm.

| Type | Mục đích |
|---|---|
| `feat` | Thêm tính năng |
| `fix` | Sửa lỗi |
| `docs` | Viết hoặc cập nhật tài liệu |
| `refactor` | Tái cấu trúc hoặc tối ưu code |
| `test` | Viết hoặc cập nhật kiểm thử |
| `chore` | Thay đổi cấu hình, build hoặc CI |

Ví dụ:

- `feat: implement JWT authentication`
- `fix: resolve token validation bug`
