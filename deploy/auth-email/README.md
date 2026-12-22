# Email tài khoản VéPop

Hai mẫu thư tiếng Việt dành cho xác nhận đăng ký và đặt lại mật khẩu. Supabase Auth cung cấp liên kết dùng một lần qua `{{ .ConfirmationURL }}`. Không thay liên kết bằng URL tĩnh hoặc thêm tham số theo dõi. Cấu hình này tách biệt với SMTP, khóa API và thiết lập của các môi trường khác.

## Cập nhật trên demo

Tên người gửi SMTP được quản lý riêng trong Supabase Auth. Khi phát hành thương hiệu VéPop, đồng bộ tên người gửi với mẫu thư và trang đăng nhập.

Từ thư mục gốc của kho mã, dùng Supabase CLI v3 đã đăng nhập. Kiểm tra mã dự án demo trước khi xác nhận lệnh cuối.

```sh
supabase config validate --workdir deploy/auth-email
supabase config diff --workdir deploy/auth-email --remote=ykhzpymomvfewgagwckv
supabase config push --workdir deploy/auth-email --remote=ykhzpymomvfewgagwckv
```

CLI v3.4 hiển thị khác biệt của tiêu đề trong `config diff`. Bước `config push` đọc cả hai tệp HTML từ `content_path`. Xem lại nội dung tệp trước khi xác nhận. Việc triển khai ứng dụng trên Render không tự động cập nhật các mẫu này.

## Kiểm tra sau khi cập nhật

- Dùng địa chỉ thử riêng để đăng ký và yêu cầu đặt lại mật khẩu. Chờ hết thời gian gửi lại giữa hai yêu cầu.
- Kiểm tra tiêu đề, nội dung, tên người gửi và vị trí thư trong hộp thư đến hoặc thư rác. Nút phải trỏ tới dự án Supabase demo và chuyển hướng về trang chủ Render của demo.
- Không đưa liên kết thật, mã xác nhận hoặc mật khẩu vào ảnh chụp, nhật ký hay Git.
- Để khôi phục một phiên bản đã lưu, áp dụng lại cấu hình và hai tệp HTML từ phiên bản đó trên cùng dự án demo.
