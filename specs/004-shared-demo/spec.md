# 004 · Chia sẻ bản demo đặt vé

- **Nhánh đặc tả** · `feature/004-shared-demo-spec`
- **Ngày tạo** · 08/12/2026
- **Trạng thái** · [Đã nghiệm thu và bàn giao](quickstart.md)

Lan và Minh nhận cùng một đường dẫn để tự dùng thử ứng dụng đặt vé qua trình duyệt. Đây là chặng 4 của [lộ trình MVP](../../docs/mvp-roadmap.md), tiếp nối [luồng web đã nghiệm thu ở 003](../003-web-booking/quickstart.md#kết-quả-nghiệm-thu).

## Tình huống người dùng và nghiệm thu

### 1. Mở cùng đường dẫn và thử mua vé (P1)

Người phụ trách gửi cho Lan và Minh cùng một URL HTTPS của bản demo và gửi riêng thông tin đăng nhập của từng khách. Cả hai mở URL đó từ mạng Internet thông thường, có thể trên hai thiết bị hoặc hai hồ sơ trình duyệt riêng. Sau khi đăng nhập, họ nhìn thấy cùng sự kiện, suất diễn, giá và tình trạng ghế. Lan giữ A01 suất 19:00 trong bộ dữ liệu dùng để thử mua, thanh toán mô phỏng và tìm lại vé của mình sau khi đăng nhập lại.

Kiểm thử độc lập bằng hai phiên mới và một bộ ghế dành riêng cho ca mua.

| Mã | Thao tác | Kết quả quan sát được |
|---|---|---|
| AC-01 | Lan và Minh mở đúng cùng một URL từ hai phiên trình duyệt mới trên Internet. Mỗi người dùng tài khoản đã được cấp riêng. | Cả hai đến trang đăng nhập qua HTTPS, vào được bản demo từ trình duyệt và thấy cùng tên sự kiện, hai suất 19:00 và 21:00 theo giờ Việt Nam, A01 theo từng suất và giá VND. |
| AC-02 | Lan giữ A01 suất 19:00 ở ca mua, rồi thanh toán mô phỏng trước hạn. | Khi giữ thành công, Lan thấy đơn chờ thanh toán, giá chốt và hạn giữ. Sau khi trả trong hạn, trang hiển thị riêng **Đã thu tiền** và **Đã xác nhận**. Đơn có đúng 1 vé A01 suất 19:00. Trang ghi rõ giao dịch mô phỏng và khách không cung cấp thông tin thanh toán thật. |
| AC-03 | Lan đóng trình duyệt, mở lại URL gốc trong hồ sơ mới, đăng nhập và vào **Đơn/vé của tôi**. | Lan tìm được đơn theo sự kiện, suất và ghế. Mã vé trùng mã đã nhận. Minh đăng nhập bằng tài khoản của mình và thấy 0 đơn, 0 vé của Lan. |

### 2. Hai khách tranh một ghế trên cùng bản demo (P1)

Lan và Minh chuẩn bị ở hai phiên đăng nhập riêng để cùng chọn A01 suất 19:00 đang trống trong bộ dữ liệu tranh ghế. Ca thử dùng dữ liệu khác với ca mua, để họ có thể tự chọn thứ tự thực hiện.

| Mã | Thao tác | Kết quả quan sát được |
|---|---|---|
| AC-04 | Cả hai mở cùng danh sách ghế khi A01 còn trống, chọn A01 suất 19:00 rồi bấm giữ gần đồng thời. | Đúng 1 yêu cầu giữ thành công, ghế thuộc đúng 1 đơn. Người còn lại thấy thông báo A01 vừa có người giữ và có 0 đơn mới từ yêu cầu thua. Một trong hai khách có thể thắng. |
| AC-05 | Người thua nạp lại danh sách và xem suất 21:00, rồi quay về suất 19:00. | A01 suất 21:00 vẫn có thể chọn nếu chưa ai giữ. A01 suất 19:00 hiển thị đã có người giữ và khách có thể chọn A02 còn trống. |

### 3. Chờ hết hạn và giữ lại đúng ghế (P1)

Ở bộ dữ liệu hết hạn, Lan giữ A01 suất 19:00 và để đơn chờ thanh toán. Minh thử giữ cùng ghế trước và sau hạn hiển thị. Cả hai quan sát kết quả trên cùng URL.

| Mã | Thao tác | Kết quả quan sát được |
|---|---|---|
| AC-06 | Lan giữ A01, tải lại trước hạn. Minh bấm giữ từ danh sách mở trước đó trong lúc đơn Lan còn hạn. | Lan thấy cùng đơn và hạn gốc, đồng hồ tiếp tục đếm. Minh nhận thông báo xung đột và có 0 đơn mới từ yêu cầu này. |
| AC-07 | Lan để đồng hồ về 0 và đọc lại đơn. Minh làm mới danh sách rồi giữ A01 suất 19:00. | Từ đúng hạn do hệ thống quyết định, đơn Lan hiển thị **Đã hết hạn**, có 0 vé và dừng nhận thanh toán mới. Minh giữ được A01 bằng một đơn mới. Lan vẫn tìm được đơn hết hạn trong lịch sử của mình. |

### 4. Chia sẻ an toàn và chuẩn bị lượt demo tiếp theo (P1)

Người phụ trách chuẩn bị dữ liệu và tài khoản trước buổi demo, sau đó người thử tự thực hiện ba ca trên. Hướng dẫn kèm URL chỉ rõ tài khoản nào thuộc vai Lan hoặc Minh, cách dùng hai phiên, bộ sự kiện và suất cho từng ca, cùng kết quả cần quan sát.

| Mã | Thao tác | Kết quả quan sát được |
|---|---|---|
| AC-08 | Một người chỉ có URL và mở bản demo trên trình duyệt mới. Sau đó Minh đăng nhập rồi mở link chi tiết cũ của Lan, kể cả dùng nút Back trên trình duyệt từng đăng nhập Lan. | Khi chưa đăng nhập, người đó chỉ thấy trang vào demo hoặc đăng nhập. Khi đăng nhập bằng Minh, trang chi tiết của Lan báo không tìm thấy hoặc không truy cập được. Minh thấy 0 thông tin đơn, vé và kết quả thanh toán của Lan. |
| AC-09 | Sau một lượt hoàn chỉnh, người phụ trách chuẩn bị lượt mới theo hướng dẫn và gửi lại cùng URL. | Lan và Minh có bộ dữ liệu sẵn sàng với A01 trống cho cả ba ca. Đơn, vé và ghế ngoài bộ dữ liệu được chọn cho demo giữ nguyên. Tài khoản khách tiếp tục chỉ có quyền của khách. |
| AC-10 | Khách mở URL với thông tin đăng nhập sai, hoặc đang dùng thử thì mất kết nối hay hết phiên. | Trang báo lỗi hoặc yêu cầu đăng nhập lại. Sau khi kết nối và đăng nhập lại, khách tra được đơn của mình theo trạng thái đã ghi. Việc tải lại hoặc mở lại URL tạo thêm 0 đơn và 0 vé. |

### Trường hợp biên và hồi quy

| Mã | Thao tác | Kết quả quan sát được |
|---|---|---|
| AC-11 | Trong ca hồi quy có kết quả mô phỏng đến muộn, để đơn Lan hết hạn khi lần thanh toán còn chờ. Cho Minh giữ lại đúng ghế trước khi cổng báo đã thu của Lan. | Trước kết quả, Lan thấy đơn hết hạn, mã lần thử, kết quả chưa rõ và 0 vé. Sau khi báo thu, Lan thấy đơn hết hạn, 0 vé và khoản thu cần đối soát. Minh vẫn giữ ghế. |

- Nếu một khách đã dùng hết ghế chuẩn bị cho một ca, người phụ trách xác định đúng bộ dữ liệu theo ca và chuẩn bị lượt mới. Quyền giữ và cấp vé của các đơn đã có tuân theo 001–003.
- Ca AC-11 kiểm hồi quy [quy tắc 002](../002-booking-payment/spec.md) bằng dữ liệu thử riêng. Luồng tự dùng thử của Lan và Minh chỉ cần ba ca mua, tranh ghế và hết hạn.
- Hai phiên có thể đọc trạng thái ghế khác nhau trong lúc một khách thao tác. Kết quả được quyết định khi hệ thống nhận yêu cầu giữ. Người thua tải lại để xem trạng thái mới.

## Yêu cầu

### Yêu cầu chức năng

| Mã | Quy tắc | Nghiệm thu |
|---|---|---|
| FR-01 | Bản demo có một URL HTTPS ổn định trong thời gian dùng thử. Khách mở được URL từ Internet bằng trình duyệt, không cần cài công cụ hay kết nối vào máy của người phụ trách. | AC-01, AC-09 |
| FR-02 | Lan và Minh có hai tài khoản khách được chuẩn bị sẵn. Thông tin đăng nhập được cấp riêng. Chỉ người có tài khoản hợp lệ mới thực hiện được thao tác đặt vé từ URL chung. Mỗi tài khoản chỉ thấy đơn, vé và thanh toán của chính mình, kể cả khi mở link cũ hoặc đổi người dùng. | AC-03, AC-08, AC-10 |
| FR-03 | Hai khách dùng chung dữ liệu sự kiện, suất, ghế và giá VND của bản demo. Dữ liệu cho ba ca mua, tranh ghế và hết hạn độc lập. Mỗi ca có A01 theo suất, có hai suất để chứng minh cùng số ghế vẫn độc lập, và có A02 còn trống cho khách thua ở ca tranh ghế. | AC-01, AC-04, AC-05, AC-09 |
| FR-04 | Chủ đơn trả đủ bằng thanh toán mô phỏng trong hạn nhận đúng 1 vé cho đúng ghế và suất. Lịch sử cho phép tìm lại đúng mã vé sau khi đăng nhập lại. Thanh toán demo không phát sinh thu tiền thật. | AC-02, AC-03 |
| FR-05 | Hai yêu cầu cùng giữ một ghế của một suất tạo tối đa 1 đơn giữ thành công. Yêu cầu thua nhận thông báo và có thể chọn ghế còn trống. Khi hết hạn, đơn cũ có 0 vé và ghế có thể được khách khác giữ. Trả tiền muộn tiếp tục theo quy tắc 002. | AC-04–AC-07, AC-11 |
| FR-06 | Người thử có hướng dẫn vào demo, tách phiên, chọn đúng bộ dữ liệu và tự quan sát kết quả từng ca. Người phụ trách có cách chuẩn bị lượt mới chỉ tác động đến dữ liệu demo đã chọn. Dữ liệu cá nhân hoặc giao dịch thật nằm ngoài dữ liệu dùng thử. | AC-01–AC-09 |
| FR-07 | Khách nhận được phản hồi rõ khi đăng nhập sai, hết phiên hoặc mất kết nối. Khách tiếp tục từ trạng thái đã ghi sau khi đăng nhập hoặc kết nối lại. | AC-10 |

### Đối tượng nghiệp vụ

- **Đường dẫn demo** · Điểm vào chung để Lan và Minh mở cùng một bản ứng dụng.
- **Tài khoản khách demo** · Danh tính riêng của Lan hoặc Minh, xác định quyền xem đơn, thanh toán và vé.
- **Bộ dữ liệu theo ca** · Sự kiện, suất, ghế và giá thử được chuẩn bị cho ca mua, tranh ghế hoặc hết hạn. Các bộ có quyền giữ ghế độc lập.
- **Đơn, lần thanh toán và vé** · Kết quả theo chủ đơn và ghế của suất, áp dụng quy tắc 001–003.

## Tiêu chí thành công

| Mã | Kết quả đo được |
|---|---|
| SC-01 | 2/2 khách từ hai phiên mới mở đúng cùng URL, đăng nhập bằng thông tin được cấp riêng và thấy cùng dữ liệu. Không cần hỗ trợ kỹ thuật hoặc thao tác quản trị giữa các bước. |
| SC-02 | Từ URL gốc, Lan mua thành công và tìm lại 1 vé có cùng mã, đúng A01 và suất 19:00 sau khi đăng nhập lại. |
| SC-03 | Trong một lượt tranh ghế, ghi nhận đúng 1 người thắng và 0 đơn mới cho yêu cầu thua. Người thua vẫn xem được A01 suất còn lại và chọn được A02 suất đang tranh khi còn trống. |
| SC-04 | Trong một lượt hết hạn, đơn Lan hết hạn theo mốc đã hiển thị và có 0 vé. Minh giữ được A01 suất 19:00 sau hạn bằng 1 đơn mới. |
| SC-05 | Minh thấy 0 đơn, 0 vé và 0 kết quả thanh toán của Lan qua danh sách, link cũ và nút Back. Người chưa đăng nhập thấy 0 dữ liệu cá nhân khi dùng URL. |
| SC-06 | Người phụ trách chuẩn bị được lượt thứ hai trên cùng URL. Cả ba ca chạy lại từ dữ liệu sẵn sàng, với 0 thay đổi ở dữ liệu ngoài bộ demo được chọn. |

## Giả định, phụ thuộc và phạm vi

- **Tài khoản.** Đề xuất dùng hai tài khoản thử có sẵn hoặc do người phụ trách cấp trước buổi demo. Đăng ký công khai và khôi phục mật khẩu nằm ngoài 004.
- **Dữ liệu.** Đề xuất dùng bộ dữ liệu chuyên cho demo và có ít nhất một lượt tiếp theo có thể chuẩn bị. Tên sự kiện, số lượng ngoài dữ liệu tối thiểu, nơi lưu và cách chuẩn bị sẽ chốt trong kế hoạch.
- **Nghiệp vụ.** Phụ thuộc vào luồng [giữ ghế 001](../001-session-seat-hold/spec.md), [thanh toán 002](../002-booking-payment/spec.md) và [web 003](../003-web-booking/spec.md). Ba ca tự thử gồm mua, tranh ghế và hết hạn. Thu muộn và thử lại thanh toán tiếp tục được kiểm tra hồi quy theo 002–003.
- **Phạm vi triển khai.** 004 bàn giao khả năng mở và chạy demo qua một đường dẫn chia sẻ. Nhà cung cấp hosting, tên miền và cấu hình vận hành thuộc bước lập kế hoạch. Thanh toán thật, hoàn tiền, QR soát vé, sơ đồ rạp và giao diện quản trị sự kiện để sau.
