# Trắc Nghiệm Chuyên Cần

Ứng dụng web kiểm tra trắc nghiệm chuyên cần cho lớp học. Frontend thuần **HTML / Tailwind CSS / JavaScript** chạy trên **GitHub Pages**; toàn bộ dữ liệu (cài đặt, tài khoản giáo viên/sinh viên, đề thi, câu hỏi, bài làm) được lưu trong **1 file Google Sheet duy nhất (Database)** thông qua **Google Apps Script** — không cần server riêng.

🌐 Cổng Sinh Viên: `https://longho-lhu.github.io/Trac-Nghiem-Chuyen-Can/` (`index.html`)  
🛠️ Trang Quản Lý Giáo Viên: `https://longho-lhu.github.io/Trac-Nghiem-Chuyen-Can/giao-vien.html`

---

## Tính năng chính

- **1 file Google Sheet làm Database duy nhất** gồm 6 tab: `CaiDat`, `GiaoVien`, `SinhVien`, `BaiKiemTra`, `CauHoi`, `BaiLam`.
- **Cổng Sinh Viên riêng (`index.html`):**
  - Đăng nhập bằng **MSSV + mật khẩu riêng** (mã hóa `SHA-256 + salt`).
  - Không thể tự tạo tài khoản — tài khoản do giáo viên cấp, sinh viên có thể **tự đổi mật khẩu**.
  - Xem danh sách bài kiểm tra đang mở, nhập **Pass bài thi** để làm bài, tự động đảo đáp án, đếm ngược, tự lưu nháp và chống mất bài khi lỗi mạng.
  - Xem lại lịch sử bài làm, điểm số và nhận xét của riêng mình.
- **Trang Quản Lý Giáo Viên riêng (`giao-vien.html`):**
  - **Chấm bài:** Lọc bài nộp, chấm thủ công (có gợi ý đúng/sai), chấm tự động hàng loạt, xóa bài làm.
  - **Bài kiểm tra:** Tạo/sửa/xóa đề thi & câu hỏi (hỗ trợ dán nhanh từ Excel), mở/đóng bài thi.
  - **Tài khoản:** Thêm tài khoản sinh viên/giáo viên đơn lẻ hoặc **nhập hàng loạt từ Excel/CSV**, khóa/mở khóa, đặt lại mật khẩu.
  - **Cài đặt hệ thống:** Tùy chỉnh tên web, mô tả, thông báo sinh viên, thời gian làm bài mặc định, thang điểm, đảo đáp án/câu hỏi, cho phép nộp nhiều lần, ẩn/hiện điểm, tự động chấm khi nộp, độ dài mật khẩu tối thiểu, thời lượng phiên.

---

## Hướng dẫn cho Sinh viên

1. Mở `index.html`, đăng nhập bằng **MSSV** và **mật khẩu** do giảng viên cấp (mặc định ban đầu thường trùng MSSV — hãy bấm **Đổi mật khẩu** ở góc trên sau khi đăng nhập).
2. Tại tab **Bài kiểm tra đang mở**, chọn bài thi → bấm **Vào làm bài** → nhập **Pass bài thi** do giảng viên cung cấp tại buổi học.
3. Làm bài và bấm **Nộp bài kiểm tra**. Nếu hết giờ hệ thống tự nộp; nếu lỗi mạng hãy bấm **Gửi lại bài làm** hoặc **Tải file JSON dự phòng**.
4. Chuyển sang tab **Kết quả của tôi** để xem lại bài đã nộp và điểm số sau khi giảng viên chấm.

---

## Hướng dẫn cho Giáo viên

1. Mở `giao-vien.html` và đăng nhập bằng **MSNV** + **mật khẩu**.
2. **Thêm sinh viên (tab Tài khoản):** Bấm **+ Thêm tài khoản** hoặc **Nhập hàng loạt (Excel)** theo cột `MSSV, Họ tên, Lớp, Mật khẩu` (bỏ trống mật khẩu sẽ đặt mặc định trùng MSSV).
3. **Tạo bài kiểm tra (tab Bài kiểm tra):** Bấm **+ Tạo bài kiểm tra**, nhập thông tin & Pass (để trống thời gian/thang điểm sẽ dùng giá trị mặc định trong Cài đặt), nhập hoặc **Dán từ Excel** danh sách câu hỏi → lưu và bấm **Mở bài** khi bắt đầu buổi học.
4. **Chấm bài (tab Chấm bài):** Chọn bài kiểm tra → bấm **Chấm tự động bài chưa chấm** (nếu đề có đáp án) hoặc bấm **Chấm bài** từng sinh viên để nhập điểm và nhận xét.
5. **Cài đặt (tab Cài đặt):** Điều chỉnh thông tin trang web, thời gian làm bài mặc định và các quy tắc thi bất cứ lúc nào.

---

## Cài đặt & triển khai (lần đầu)

Chi tiết từng bước xem [KE-HOACH.md](KE-HOACH.md) (Mục 6 và 6.1):

1. **Tạo Google Sheet Database:** Tạo 1 file Google Sheet trống và lấy **Spreadsheet ID** trên URL.
2. **Triển khai Google Apps Script:**
   - Mở [script.google.com](https://script.google.com/), tạo project mới và dán toàn bộ mã từ [`gas/Code.gs`](gas/Code.gs).
   - Điền `DB_SHEET_ID` và thông tin tài khoản giáo viên đầu tiên `INITIAL_TEACHER`.
   - Chọn hàm **`setupDatabase`** → bấm **Run** (chạy 1 lần để tự tạo 6 tab, cài đặt mặc định, tài khoản GV đầu tiên và đề mẫu).
   - **Deploy → New deployment → Web app** (*Execute as: Me*, *Who has access: Anyone*) → copy **Web app URL**.
3. **Cấu hình Frontend:** Dán Web app URL vào `GAS_WEB_APP_URL` trong [`assets/scripts/config.js`](assets/scripts/config.js), commit & push lên GitHub.
4. **Bật GitHub Pages:** Repo → **Settings → Pages** → *Deploy from a branch* → `main` / `/ (root)` → **Save**.

### Chạy thử trên máy
Vì dùng ES modules, cần mở qua web server cục bộ (không mở trực tiếp bằng `file://`):

```bash
npx serve .
# hoặc
python -m http.server 8080
```

---

## Cấu trúc thư mục

```text
├── index.html                  # Cổng Sinh Viên
├── giao-vien.html              # Trang Quản Lý Giáo Viên
├── README.md                   # Hướng dẫn sử dụng
├── KE-HOACH.md                 # Kế hoạch, kiến trúc & nhật ký cập nhật
├── gas/
│   └── Code.gs                 # Mã nguồn Google Apps Script (Database API)
└── assets/
    ├── bai-kiem-tra/           # File Excel mẫu câu hỏi
    ├── scripts/
    │   ├── config.js           # URL Web App Apps Script
    │   ├── api.js              # Gọi API Apps Script
    │   ├── common.js           # Tiện ích dùng chung & modal đổi mật khẩu
    │   ├── storage.js          # Phiên đăng nhập, nháp & hàng đợi gửi lại
    │   ├── shuffler.js         # Đảo câu hỏi & đáp án (Fisher-Yates)
    │   ├── student.js          # Logic trang sinh viên
    │   └── teacher.js          # Logic trang quản lý giáo viên
    └── styles/custom.css
```
