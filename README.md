# khoadien — Kế hoạch giảng dạy & Thời khóa biểu Khoa

```
index.html           giao diện
css/style.css        kiểu dáng
firebase-config.js   cấu hình Firebase (điền theo SETUP-FIREBASE.md)
firestore.rules      quy tắc bảo mật dán vào Firestore
js/                  mã chương trình (nạp theo số thứ tự, 15-init-events.js cuối cùng)
  14-firebase-sync.js  đăng nhập, phân quyền, đồng bộ thời gian thực
```

Dữ liệu nằm trên Firestore, mỗi lớp trong một kỳ là một tài liệu. Hai người chỉ xung đột khi cùng sửa một lớp trong cùng một kỳ, khi đó app hỏi giữ bản nào. Hướng dẫn cài đặt: `SETUP-FIREBASE.md`.

Nút **Sao lưu JSON** trong thanh tài khoản tải toàn bộ dữ liệu về máy. Hãy sao lưu định kỳ.
