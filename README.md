# Trắc Nghiệm Chuyên Cần

Ứng dụng web kiểm tra trắc nghiệm chuyên cần cho lớp học. Frontend thuần **HTML / Tailwind CSS / JavaScript** chạy trên **GitHub Pages**; đề thi, bài làm và tài khoản giáo viên được lưu trên **Google Drive / Google Sheets** thông qua **Google Apps Script** — không cần server riêng.

🌐 Website: https://longho-lhu.github.io/Trac-Nghiem-Chuyen-Can/

---

## Tính năng chính

- **Sinh viên làm bài:** nhập MSSV + Pass bài thi do giảng viên cung cấp tại buổi học.
- **Đảo đáp án tự động** mỗi lượt làm bài (tùy chọn đảo cả thứ tự câu hỏi).
- **Đồng hồ đếm ngược**, tự nộp khi hết giờ; **tự lưu nháp** trên trình duyệt khi lỡ tải lại trang.
- **Không công bố đáp án / điểm** ngay sau khi nộp — điểm chỉ hiện sau khi giáo viên chấm.
- **Chống mất bài:** khi lỗi mạng có nút **Gửi lại** và **Tải file JSON dự phòng**.
- **Sinh viên tra cứu kết quả** bằng MSSV: xem lại các câu đã chọn, điểm và nhận xét.
- **Giáo viên chấm bài** bằng MSNV + mật khẩu: chấm thủ công hoặc **chấm tự động** theo cột đáp án đúng.
- **Thêm bài kiểm tra mới chỉ bằng cách thêm file Google Sheet** vào thư mục Drive — không cần sửa code.

---

## Hướng dẫn cho Sinh viên

### 1. Làm bài kiểm tra
1. Mở website, chọn tab **Làm bài kiểm tra**.
2. Nhập **MSSV** và **Pass bài thi** (giảng viên đọc/ghi lên bảng tại buổi học) → bấm **Vào làm bài**.
3. Chọn đáp án cho từng câu. Thanh trên cùng hiển thị tiến độ (`Đã làm: X / N câu`) và thời gian còn lại; bảng điều hướng giúp nhảy nhanh đến câu chưa làm.
4. Bấm **Nộp bài kiểm tra** → kiểm tra cảnh báo số câu chưa chọn → xác nhận nộp.
5. Màn hình **Nộp bài thành công!** hiển thị MSSV, tên bài, thời gian nộp và số câu đã chọn.

> ⚠️ Nếu hết giờ, hệ thống **tự động nộp** bài. Nếu báo lỗi mạng, **không đóng trình duyệt** — bấm **Gửi lại bài làm**; nếu vẫn lỗi, bấm **Tải file JSON dự phòng** và gửi file đó cho giảng viên.

### 2. Xem kết quả
1. Chọn tab **Xem kết quả**, nhập **MSSV** → bấm **Tra cứu**.
2. Danh sách bài đã nộp hiển thị trạng thái **Chờ chấm** hoặc **Điểm: X / 10** kèm nhận xét.
3. Bấm **Xem bài làm** để xem lại các phương án mình đã chọn.

---

## Hướng dẫn cho Giáo viên

### 1. Tạo bài kiểm tra mới
1. Tải file mẫu [`assets/bai-kiem-tra/mau-bai-kiem-tra.xlsx`](assets/bai-kiem-tra/mau-bai-kiem-tra.xlsx), sửa nội dung rồi tải lên thư mục Drive **`Bai-Kiem-Tra`** và **mở bằng Google Sheets** (File → Save as Google Sheets). Hoặc nhân bản (Make a copy) một đề có sẵn trong thư mục đó.
2. File gồm 2 tab (giữ đúng tên tab):

**Tab `CauHinh`**

| Key | Ví dụ Value | Ý nghĩa |
| :--- | :--- | :--- |
| `id` | `buoi-01` | Mã bài thi (không dấu, viết liền, **không trùng** bài khác) |
| `title` | `Kiểm tra chuyên cần Buổi 01` | Tên hiển thị cho sinh viên |
| `description` | `Kiến thức HTML & CSS cơ bản` | Mô tả ngắn |
| `pass` | `BUOI01@2026` | Mật khẩu vào bài (**không trùng** bài khác) |
| `durationMinutes` | `15` | Số phút làm bài, `0` = không giới hạn |
| `shuffleQuestions` | `FALSE` | `TRUE` để đảo cả thứ tự câu hỏi |

**Tab `CauHoi`** (dòng 1 là tiêu đề, mỗi dòng sau là 1 câu)

| id | question | A | B | C | D | DapAnDung |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `q1` | Thẻ nào tạo tiêu đề lớn nhất? | `<h1>` | `<head>` | `<title>` | `<header>` | `A` |

- Mỗi câu cần ít nhất 2 phương án; cột `DapAnDung` (A/B/C/D) là tùy chọn, chỉ dùng khi chấm và **không bao giờ gửi cho sinh viên**.
- Ngay khi file được lưu trong thư mục, sinh viên có thể vào bài bằng `pass` mới. Muốn đóng bài, đổi `pass` hoặc chuyển file ra khỏi thư mục.

### 2. Quản lý tài khoản giáo viên
Mở file Google Sheet **`TaiKhoanGiaoVien`**, tab **`GiaoVien`**:

| msnv | matKhau | hoTen | trangThai |
| :--- | :--- | :--- | :--- |
| `GV001` | `MatKhauGV@2026` | `ThS. Nguyễn Văn A` | `ACTIVE` |

Chỉ tài khoản có `trangThai = ACTIVE` mới đăng nhập được. Có thể thêm dòng, đổi mật khẩu hoặc khóa tài khoản bất cứ lúc nào.

### 3. Chấm bài
1. Chọn tab **Giáo viên chấm bài**, nhập **MSNV** + **Mật khẩu** → **Đăng nhập chấm bài** (phiên đăng nhập có hiệu lực 2 giờ).
2. Lọc theo bài kiểm tra, tìm theo MSSV hoặc trạng thái **Chưa chấm / Đã chấm**; bấm **Tải lại danh sách** để cập nhật bài mới nộp.
3. **Chấm tự động:** chọn một bài kiểm tra (đề có cột `DapAnDung`) → bấm **Chấm tự động bài chưa chấm**. Điểm tính theo thang 10, nhận xét mặc định `Đúng x/y câu`.
4. **Chấm thủ công:** bấm **Chấm bài** (hoặc **Sửa điểm** với bài đã chấm) ở từng dòng → xem các câu sinh viên chọn (có đối chiếu Đúng/Sai nếu đề có đáp án) → nhập **Điểm** và **Nhận xét** → **Lưu điểm**.
5. Sinh viên thấy điểm ngay khi tra cứu bằng MSSV.

Bài làm được lưu dạng file `.json` trong thư mục Drive **`Bai-Lam/<id bài thi>/`**, tên file `<id>_<MSSV>_<thời gian>.json`.

---

## Cài đặt & triển khai (lần đầu)

Tóm tắt — chi tiết từng bước xem [KE-HOACH.md](KE-HOACH.md) (Mục 6 và 6.1):

1. **Google Drive:** tạo thư mục `Bai-Kiem-Tra`, `Bai-Lam` và file Google Sheet `TaiKhoanGiaoVien` (đặt ngoài `Bai-Kiem-Tra`); ghi lại 3 ID.
2. **Google Apps Script:** tạo project mới, dán mã `Code.gs` trong `KE-HOACH.md`, điền 3 ID → **Deploy → Web app** với *Execute as: Me*, *Who has access: Anyone* → copy **Web app URL**.
3. **Frontend:** dán URL vào `DEFAULT_GAS_WEB_APP_URL` trong [`assets/scripts/config.js`](assets/scripts/config.js), commit & push.
4. **GitHub Pages:** repo → **Settings → Pages** → *Deploy from a branch* → `main` / `/ (root)` → **Save**.

### Chạy thử trên máy
Vì dùng ES modules, cần mở qua web server (không mở trực tiếp file `index.html`):

```bash
npx serve .
# hoặc
python -m http.server 8080
```

---

## Cấu trúc thư mục

```text
├── index.html                 # Giao diện chính
├── README.md                  # Hướng dẫn sử dụng (file này)
├── KE-HOACH.md                # Kế hoạch, thiết kế & mã Code.gs
└── assets/
    ├── bai-kiem-tra/          # File Excel mẫu đề kiểm tra
    ├── scripts/               # config, api, shuffler, storage, ui, app
    └── styles/custom.css
```

## Câu hỏi thường gặp

| Vấn đề | Cách xử lý |
| :--- | :--- |
| Báo sai Pass dù nhập đúng | Kiểm tra khoảng trắng/chữ hoa trong ô `pass`, tab phải tên đúng `CauHinh`/`CauHoi`, file phải là Google Sheet (không phải `.xlsx`) nằm trong `Bai-Kiem-Tra`. |
| Không gọi được API / lỗi CORS | Kiểm tra URL trong `config.js` kết thúc bằng `/exec` và Web app đang để *Anyone*. |
| Sửa `Code.gs` nhưng không có tác dụng | **Deploy → Manage deployments → Edit → New version → Deploy**. |
| Không chấm tự động được | Đề chưa có cột G `DapAnDung`, hoặc `id` câu hỏi đã bị sửa sau khi sinh viên nộp. |
| Sinh viên lỡ tải lại trang | Đăng nhập lại cùng MSSV + Pass, bài nháp được khôi phục tự động. |
