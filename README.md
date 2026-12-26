# Trắc Nghiệm Chuyên Cần

Ứng dụng web kiểm tra trắc nghiệm chuyên cần cho lớp học. Frontend thuần **HTML / Tailwind CSS / JavaScript**, Backend **PHP 8+ API** kết nối **MySQL (PDO)** — gọn nhẹ, dễ triển khai trên mọi hosting PHP hoặc máy chủ cục bộ (XAMPP / Laragon / Docker / VPS).

- **Cổng Sinh Viên:** `index.html`
- **Trang Quản Lý Giáo Viên:** `giao-vien.html`
- **Backend API:** `api/index.php`

---

## Tính năng chính

- **Backend PHP + MySQL (`api/`):** 8 bảng chuẩn hóa (`cai_dat`, `giao_vien`, `sinh_vien`, `bai_kiem_tra`, `cau_hoi`, `bai_lam`, `sessions`, `login_attempts`), mật khẩu băm `password_hash()`, PDO Prepared Statements, chống dò mật khẩu.
- **Cổng Sinh Viên riêng (`index.html`):**
  - Đăng nhập bằng **MSSV + mật khẩu riêng** (không thể tự tạo tài khoản; có thể **tự đổi mật khẩu**).
  - Xem danh sách bài kiểm tra đang mở, nhập **Pass bài thi** để làm bài, tự động đảo đáp án, đếm ngược, tự lưu nháp và chống mất bài khi lỗi mạng.
  - Xem lịch sử bài làm, điểm số và nhận xét của riêng mình.
- **Trang Quản Lý Giáo Viên riêng (`giao-vien.html`):**
  - **Chấm bài:** Lọc bài nộp, chấm thủ công (có gợi ý đúng/sai), chấm tự động hàng loạt, xóa bài làm.
  - **Bài kiểm tra:** Tạo/sửa/xóa đề thi & câu hỏi (hỗ trợ **dán trực tiếp từ Excel**), mở/đóng bài thi.
  - **Tài khoản:** Thêm tài khoản sinh viên/giáo viên đơn lẻ hoặc **nhập hàng loạt từ Excel/CSV**, khóa/mở khóa, đặt lại mật khẩu.
  - **Cài đặt hệ thống:** Tên web, mô tả, thông báo sinh viên, thời gian làm bài mặc định, thang điểm, đảo đáp án/câu hỏi, cho phép nộp nhiều lần, ẩn/hiện điểm, tự động chấm khi nộp, độ dài mật khẩu tối thiểu, thời lượng phiên.

---

## Cài đặt & chạy nhanh

### 1. Yêu cầu
- PHP **8.0+** (bật extension `pdo_mysql`)
- MySQL **5.7+ / 8.0+** hoặc MariaDB **10.3+**

### 2. Cấu hình chuỗi kết nối MySQL
Tạo file `api/config.local.php` (file này nằm trong `.gitignore` để không lộ mật khẩu):

```php
<?php
return [
    'db_url' => 'mysql://USER:PASSWORD@HOST:3306/TEN_DATABASE',
    'initial_teacher' => [
        'msnv'     => 'GV001',
        'ho_ten'   => 'Quản trị viên',
        'password' => 'DoiMatKhau@2026',
    ],
];
```

*(Hoặc bạn có thể dán trực tiếp vào `api/config.php` hay truyền qua biến môi trường `DATABASE_URL` / `MYSQL_URL`.)*

### 3. Khởi tạo cơ sở dữ liệu (chạy 1 lần)
```bash
php api/setup.php
```
Hoặc mở trình duyệt tới `http://<domain>/api/setup.php?key=SETUP_2026` (sau đó nên xóa `api/setup.php` trên môi trường thật).

### 4. Chạy trên máy cục bộ
```bash
php -S localhost:8080
```
Sau đó mở:
- Sinh viên: `http://localhost:8080/index.html`
- Giáo viên: `http://localhost:8080/giao-vien.html`

---

## Cấu trúc thư mục

```text
├── index.html                  # Cổng Sinh Viên
├── giao-vien.html              # Trang Quản Lý Giáo Viên
├── README.md                   # Hướng dẫn cài đặt & sử dụng
├── KE-HOACH.md                 # Kế hoạch, kiến trúc & nhật ký cập nhật
├── api/                        # Backend PHP API + MySQL
│   ├── .htaccess               # Bảo vệ file cấu hình & nội bộ
│   ├── config.php              # Cấu hình kết nối MySQL
│   ├── db.php                  # Kết nối PDO MySQL
│   ├── schema.sql              # Cấu trúc 8 bảng MySQL
│   ├── setup.php               # Script khởi tạo DB (chạy 1 lần)
│   ├── helpers.php             # Tiện ích chung, auth, settings
│   ├── auth.php                # API đăng nhập / đăng xuất / đổi mật khẩu
│   ├── student.php             # API cho sinh viên
│   ├── teacher.php             # API quản trị cho giáo viên
│   └── index.php               # Router chính
└── assets/
    ├── bai-kiem-tra/           # File Excel mẫu câu hỏi
    ├── scripts/                # config, api, common, storage, shuffler, student, teacher
    └── styles/custom.css
```
