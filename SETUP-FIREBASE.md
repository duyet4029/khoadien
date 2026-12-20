# Cài đặt Firebase (làm một lần, khoảng 20 phút)

1. Vào https://console.firebase.google.com, chọn **Add project**, đặt tên, có thể tắt Google Analytics.
2. **Build > Authentication > Get started > Sign-in method**, bật **Email/Password**.
3. **Build > Firestore Database > Create database**. Chọn vị trí gần (ví dụ `asia-southeast1`), chế độ **Production**.
4. Vào tab **Rules** của Firestore, xóa nội dung cũ, dán toàn bộ tệp `firestore.rules`, bấm **Publish**.
5. **Authentication > Users > Add user**: nhập email và mật khẩu của bạn (tài khoản Admin). Bấm vào dòng vừa tạo và **sao chép User UID**.
6. **Firestore > Data > Start collection** tên `members`. Document ID dán đúng UID vừa chép. Thêm các trường:
   - `name` (string): họ tên
   - `email` (string): email vừa dùng
   - `role` (string): `admin`
   - `disabled` (boolean): `false`
7. **Project settings (biểu tượng bánh răng) > Your apps > Web (</>)**, đăng ký ứng dụng, chép 4 giá trị `apiKey`, `authDomain`, `projectId`, `appId` vào `firebase-config.js`. Các giá trị này không phải bí mật.
8. **Authentication > Settings > Authorized domains**: thêm tên miền bạn dùng để mở trang (ví dụ `khoadiencdvh.ddns.net`).
9. Đưa thư mục lên GitHub Pages, mở trang, đăng nhập Admin. Firebase đang trống, nên mở file `.json` cũ bằng nút nhập sẵn có của chương trình, rồi bấm **Đẩy toàn bộ lên Firebase**.
10. Bấm **Thành viên** để thêm người dùng: nhập email, app tạo tài khoản và gửi email để họ tự đặt mật khẩu. Tick loại dữ liệu mỗi người được sửa.

## Kiểm tra quy tắc bảo mật
Trong Firestore > Rules > **Rules Playground**, thử đọc `data/core_settings` khi chưa đăng nhập (phải bị từ chối), và ghi bằng tài khoản không có quyền (phải bị từ chối).

## Hạn mức miễn phí
Theo trang hạn mức Firestore lúc tôi kiểm tra: 1 GiB dung lượng, 50.000 lượt đọc và 20.000 lượt ghi mỗi ngày. Với dữ liệu hiện tại, mỗi lần mở trang đọc khoảng 70 tài liệu. Sau đó chỉ tài liệu thay đổi mới tính thêm lượt đọc.
