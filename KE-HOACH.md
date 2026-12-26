# Kế Hoạch Xây Dựng Ứng Dụng Kiểm Tra Trắc Nghiệm

> **Trạng thái:** Đã chuyển sang kiến trúc **PHP 8+ API + MySQL** (loại bỏ hoàn toàn Google Apps Script & GitHub Pages). Sẵn sàng dán chuỗi kết nối MySQL vào `api/config.php` (hoặc `api/config.local.php`) và chạy `api/setup.php` để khởi tạo bảng.

---

## 1. Mục tiêu & Yêu cầu cốt lõi

1. **Công nghệ Frontend:** Thuần **HTML, CSS, JavaScript (ES Modules)** kết hợp **Tailwind CSS** (CDN Play), chạy trực tiếp cùng máy chủ PHP (Apache / Nginx / PHP built-in server / hosting PHP).
2. **Backend API bằng PHP thuần (`api/`) & Cơ sở dữ liệu MySQL (PDO):**
   - Không phụ thuộc framework nặng hay Composer; chỉ cần **PHP 8.0+** có extension `pdo_mysql`.
   - Toàn bộ dữ liệu lưu trong **MySQL** với 8 bảng quan hệ (`cai_dat`, `giao_vien`, `sinh_vien`, `bai_kiem_tra`, `cau_hoi`, `bai_lam`, `sessions`, `login_attempts`), chuẩn hóa bằng khóa ngoại và transaction.
   - Hỗ trợ cấu hình nhanh bằng **chuỗi kết nối MySQL** (`mysql://user:pass@host:3306/dbname` hoặc PDO DSN) trong [api/config.php](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/api/config.php) / `api/config.local.php` (đã bỏ qua trong `.gitignore`).
3. **Trang đăng nhập riêng cho Sinh viên ([index.html](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/index.html)):**
   - Sinh viên đăng nhập bằng **MSSV** và **mật khẩu riêng** (mã hóa `password_hash()` chuẩn bcrypt/argon2 của PHP).
   - **Không cho phép tự tạo tài khoản**; tài khoản do giáo viên thêm (đơn lẻ hoặc nhập hàng loạt từ Excel).
   - Sinh viên có thể **tự đổi mật khẩu**, xem bài kiểm tra đang mở, nhập **Pass bài thi** để làm bài và xem kết quả của chính mình.
4. **Trang Quản Lý Giáo Viên riêng ([giao-vien.html](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/giao-vien.html)):**
   - Giáo viên đăng nhập riêng bằng **MSNV** và **mật khẩu**, có thể tự đổi mật khẩu.
   - Quản lý toàn diện qua **4 tab**: **Chấm bài**, **Bài kiểm tra**, **Tài khoản**, **Cài đặt** (tên web, mô tả, thông báo sinh viên, thời gian làm bài mặc định, thang điểm, đảo đáp án/câu hỏi, nộp nhiều lần, ẩn/hiện điểm, tự động chấm khi nộp, độ dài mật khẩu tối thiểu, thời lượng phiên).
5. **Hình thức bài thi:**
   - **100% trắc nghiệm**, tự động đảo phương án (thuật toán Fisher-Yates), tùy chọn đảo câu hỏi.
   - **Không công bố đáp án đúng** sau khi nộp bài; điểm chỉ hiển thị cho sinh viên khi đã chấm và `showResultsToStudents = TRUE`.
6. **Quy tắc bảo trì kế hoạch:**
   - Mọi tính năng thêm mới hoặc chỉnh sửa đều phải được ghi lại vào mục **[Update](#9-update-nhật-ký-cập-nhật)** ở cuối tài liệu này.

---

## 2. Kiến trúc hệ thống (HTML/Tailwind/JS + PHP API + MySQL)

```text
┌─────────────────────────────┐         ┌─────────────────────────────┐
│  Cổng Sinh Viên             │         │  Trang Quản Lý Giáo Viên    │
│  index.html + student.js    │         │  giao-vien.html + teacher.js│
└──────────────┬──────────────┘         └──────────────┬──────────────┘
               │  GET  api/index.php (cài đặt công khai)
               │  POST api/index.php (JSON: { action, token, ... })
               └───────────────────┬───────────────────┘
                                   ▼
                 ┌───────────────────────────────────┐
                 │  Backend PHP API (api/)           │
                 │  ├── index.php   (Front Router)   │
                 │  ├── auth.php    (Đăng nhập/ĐMK)  │
                 │  ├── student.php (Đề/Nộp/KQ SV)   │
                 │  ├── teacher.php (Quản trị GV)    │
                 │  ├── helpers.php (Auth/Settings)  │
                 │  ├── db.php      (PDO MySQL)      │
                 │  ├── config.php  (Chuỗi kết nối)  │
                 │  └── setup.php   (Khởi tạo DB)    │
                 └─────────────────┬─────────────────┘
                                   ▼
                 ┌───────────────────────────────────┐
                 │  Cơ sở dữ liệu MySQL (utf8mb4)    │
                 │  cai_dat, giao_vien, sinh_vien,   │
                 │  bai_kiem_tra, cau_hoi, bai_lam,  │
                 │  sessions, login_attempts         │
                 └───────────────────────────────────┘
```

### Bảo mật & kỹ thuật
1. **Mật khẩu an toàn:** Dùng `password_hash($pw, PASSWORD_DEFAULT)` và `password_verify()` của PHP; chống dò mật khẩu qua bảng `login_attempts` (sai quá 5 lần khóa 5 phút).
2. **Phiên đăng nhập (Session Token):** Sinh ngẫu nhiên 64 ký tự hex (`random_bytes(32)`), lưu bảng `sessions` có thời hạn theo cài đặt `sessionHours` (1–6 giờ); phía trình duyệt lưu trong `sessionStorage`.
3. **Chống SQL Injection:** Toàn bộ truy vấn dùng **PDO Prepared Statements** (`ATTR_EMULATE_PREPARES => false`).
4. **Bảo vệ file nội bộ:** File [api/.htaccess](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/api/.htaccess) chặn truy cập trực tiếp `config.php`, `config.local.php`, `db.php`, `schema.sql`, `helpers.php`, `auth.php`, `student.php`, `teacher.php` qua HTTP.
5. **Bảo mật đáp án:** Cột `dap_an_dung` trong `cau_hoi` chỉ trả về cho phiên giáo viên (`requireAuth($p, 'teacher')`), tuyệt đối không gửi về trang sinh viên.

---

## 3. Cấu trúc thư mục dự án

```text
danh-gia-chuyen-can/
├── index.html                  # Cổng Sinh Viên (Đăng nhập, Danh sách đề, Làm bài, Xem kết quả)
├── giao-vien.html              # Trang Quản Lý Giáo Viên (Chấm bài, Đề thi, Tài khoản, Cài đặt)
├── KE-HOACH.md                 # Tài liệu kế hoạch & nhật ký cập nhật
├── README.md                   # Hướng dẫn cài đặt & sử dụng
├── api/                        # Backend PHP API + MySQL
│   ├── .htaccess               # Chặn truy cập trực tiếp file cấu hình & nội bộ
│   ├── config.php              # Cấu hình chuỗi kết nối MySQL, tài khoản GV đầu tiên
│   ├── config.local.php        # (Tùy chọn, gitignored) Ghi đè chuỗi kết nối cục bộ
│   ├── db.php                  # Kết nối PDO MySQL (hỗ trợ URL mysql://... & DSN)
│   ├── schema.sql              # DDL tạo 8 bảng MySQL (utf8mb4)
│   ├── setup.php               # Khởi tạo bảng & dữ liệu mẫu (chạy 1 lần)
│   ├── helpers.php             # JSON response, CORS, auth, settings, grading helpers
│   ├── auth.php                # API: login, logout, changePassword
│   ├── student.php             # API: listOpenQuizzes, startQuiz, submitQuiz, myResults
│   ├── teacher.php             # API: quản lý bài thi, chấm bài, tài khoản, cài đặt
│   └── index.php               # Router chính (GET publicSettings, POST actions)
└── assets/
    ├── bai-kiem-tra/           # File Excel mẫu câu hỏi
    ├── scripts/
    │   ├── config.js           # Đường dẫn API PHP (mặc định 'api/index.php')
    │   ├── api.js              # Gọi API PHP (GET / POST JSON)
    │   ├── common.js           # Tiện ích dùng chung (toast, modal, đổi mật khẩu, dán Excel)
    │   ├── storage.js          # Phiên đăng nhập (sessionStorage), nháp & hàng đợi gửi lại
    │   ├── shuffler.js         # Thuật toán Fisher-Yates đảo câu hỏi & đáp án
    │   ├── student.js          # Logic Cổng Sinh Viên
    │   └── teacher.js          # Logic Trang Quản Lý Giáo Viên
    └── styles/
        └── custom.css          # CSS bổ sung cho Tailwind CSS
```

---

## 4. Thiết kế Cơ sở dữ liệu MySQL ([api/schema.sql](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/api/schema.sql))

1. **`cai_dat`**: `key_name` (PK), `value`, `mo_ta` — lưu 12 thông số ứng dụng (`siteTitle`, `siteSubtitle`, `announcement`, `defaultDurationMinutes`, `defaultMaxScore`, `defaultShuffleQuestions`, `shuffleOptions`, `allowMultipleSubmissions`, `showResultsToStudents`, `autoGradeOnSubmit`, `minPasswordLength`, `sessionHours`).
2. **`giao_vien`**: `msnv` (PK), `ho_ten`, `email`, `password_hash`, `trang_thai` (`ACTIVE`/`LOCKED`), `ngay_tao`, `cap_nhat_luc`.
3. **`sinh_vien`**: `mssv` (PK), `ho_ten`, `lop`, `password_hash`, `trang_thai` (`ACTIVE`/`LOCKED`), `ngay_tao`, `cap_nhat_luc`.
4. **`bai_kiem_tra`**: `id` (PK), `title`, `description`, `pass` (UNIQUE), `duration_minutes` (NULL = dùng mặc định), `shuffle_questions` (NULL = dùng mặc định), `max_score` (NULL = dùng mặc định), `trang_thai` (`OPEN`/`CLOSED`), `ngay_tao`, `cap_nhat_luc`.
5. **`cau_hoi`**: `quiz_id`, `id` (PK kép), `thu_tu`, `question`, `opt_a`, `opt_b`, `opt_c`, `opt_d`, `dap_an_dung`, FK `quiz_id → bai_kiem_tra(id) ON DELETE CASCADE`.
6. **`bai_lam`**: `submission_id` (PK), `quiz_id`, `quiz_title`, `mssv`, `ho_ten`, `started_at`, `submitted_at`, `total_questions`, `answered_count`, `status` (`pending`/`graded`), `score`, `max_score`, `teacher_note`, `graded_at`, `graded_by`, `answers_json`.
7. **`sessions`**: `token` (PK), `role`, `user_id`, `ho_ten`, `expires_at`, `created_at`.
8. **`login_attempts`**: `throttle_key` (PK), `fail_count`, `locked_until`.

---

## 5. Thiết kế luồng giao diện (Tailwind CSS)

- **Cổng Sinh Viên ([index.html](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/index.html)):** Đăng nhập (MSSV + mật khẩu) → Bảng điều khiển (Thông báo, Bài kiểm tra đang mở, Kết quả của tôi, Đổi mật khẩu) → Làm bài trắc nghiệm (đảo đáp án, đếm ngược, lưu nháp, nộp bài) → Xác nhận hoàn thành (hỗ trợ gửi lại & tải JSON dự phòng nếu mất mạng).
- **Trang Quản Lý Giáo Viên ([giao-vien.html](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/giao-vien.html)):** Đăng nhập (MSNV + mật khẩu) → Bảng điều khiển 4 tab: **Chấm bài**, **Bài kiểm tra** (có dán từ Excel), **Tài khoản** (Sinh viên & Giáo viên, thêm đơn lẻ / nhập hàng loạt Excel), **Cài đặt** (chỉnh sửa toàn bộ 12 thông số hệ thống).

---

## 6. Hướng dẫn cấu hình MySQL & Triển khai PHP

### Bước 1: Cấu hình chuỗi kết nối MySQL
Tạo file `api/config.local.php` (để không commit mật khẩu lên Git) hoặc sửa trực tiếp [api/config.php](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/api/config.php):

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

### Bước 2: Khởi tạo bảng & dữ liệu ban đầu (chạy 1 lần)
- **Qua dòng lệnh (khuyên dùng):**
  ```bash
  php api/setup.php
  ```
- **Hoặc qua trình duyệt:** truy cập `http://<domain>/api/setup.php?key=SETUP_2026` (khóa `setup_key` trong `api/config.php`), sau khi chạy xong nên xóa hoặc đổi tên `api/setup.php`.

### Bước 3: Chạy ứng dụng
- **Trên máy cục bộ (PHP built-in server / XAMPP / Laragon):**
  ```bash
  php -S localhost:8080
  ```
  Mở `http://localhost:8080/index.html` (Sinh viên) và `http://localhost:8080/giao-vien.html` (Giáo viên).
- **Trên hosting PHP (Apache/Nginx):** upload toàn bộ mã nguồn lên thư mục `public_html` (hoặc `www`), đảm bảo PHP >= 8.0 và bật extension `pdo_mysql`.

---

## 7. Lộ trình triển khai

- [x] **Bước 1:** Loại bỏ Google Apps Script (`gas/`) và cấu hình GitHub Pages.
- [x] **Bước 2:** Xây dựng Backend PHP API (`api/config.php`, `api/db.php`, `api/schema.sql`, `api/setup.php`, `api/helpers.php`, `api/auth.php`, `api/student.php`, `api/teacher.php`, `api/index.php`, `api/.htaccess`).
- [x] **Bước 3:** Cập nhật Frontend ([config.js](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/assets/scripts/config.js), [api.js](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/assets/scripts/api.js), [index.html](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/index.html), [giao-vien.html](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/giao-vien.html), [student.js](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/assets/scripts/student.js), [teacher.js](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/assets/scripts/teacher.js)) kết nối trực tiếp tới `api/index.php`.
- [ ] **Bước 4 (Người dùng thực hiện):** Cung cấp / dán chuỗi kết nối MySQL vào `api/config.local.php` (hoặc `api/config.php`), chạy `api/setup.php` và kiểm thử trên máy chủ PHP.

---

## 8. Quy ước cập nhật tài liệu

Mỗi khi bổ sung chức năng, thay đổi cấu trúc dữ liệu, hoặc chỉnh sửa hành vi ứng dụng, bắt buộc phải thêm một mục mới vào phần **Update** bên dưới theo định dạng:
- **Ngày (YYYY-MM-DD):** Mô tả ngắn gọn nội dung thêm/sửa và danh sách file bị ảnh hưởng.

---

## 9. Update (Nhật ký cập nhật)

- **2026-12-19:** Khởi tạo tài liệu kế hoạch xây dựng ứng dụng kiểm tra trắc nghiệm (`KE-HOACH.md`).
- **2026-12-19 (v1 — GitHub Pages + Apps Script):** Triển khai phiên bản đầu tiên lưu trên Google Drive/Sheets qua Apps Script.
- **2026-12-19 (v2 — Đăng nhập Sinh viên & Tách trang Giáo viên):** Xây dựng Cổng Sinh Viên riêng (`index.html`, `student.js`) và Trang Quản Lý Giáo Viên riêng (`giao-vien.html`, `teacher.js`) gồm 4 tab Chấm bài, Bài kiểm tra, Tài khoản, Cài đặt.
- **2026-12-19 (v3 — Chuyển sang Backend PHP API + MySQL, gỡ bỏ Apps Script & GitHub Pages):**
  - Xóa thư mục `gas/` (Google Apps Script) và gỡ toàn bộ tham chiếu GitHub Pages.
  - Tạo thư mục `api/` với đầy đủ Backend PHP 8+ & MySQL PDO: [api/config.php](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/api/config.php), [api/db.php](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/api/db.php), [api/schema.sql](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/api/schema.sql), [api/setup.php](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/api/setup.php), [api/helpers.php](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/api/helpers.php), [api/auth.php](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/api/auth.php), [api/student.php](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/api/student.php), [api/teacher.php](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/api/teacher.php), [api/index.php](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/api/index.php), [api/.htaccess](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/api/.htaccess).
  - Cập nhật Frontend ([config.js](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/assets/scripts/config.js), [api.js](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/assets/scripts/api.js), [index.html](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/index.html), [giao-vien.html](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/giao-vien.html), [student.js](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/assets/scripts/student.js), [teacher.js](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/assets/scripts/teacher.js)), `.gitignore`, [KE-HOACH.md](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/KE-HOACH.md) và [README.md](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/README.md).
