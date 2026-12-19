# Kế Hoạch Xây Dựng Ứng Dụng Kiểm Tra Trắc Nghiệm

> **Trạng thái:** Đã nâng cấp lên kiến trúc **Google Sheet Database duy nhất**, bổ sung **đăng nhập riêng cho sinh viên** và tách **trang quản lý giáo viên** (`giao-vien.html`). Sẵn sàng tạo Google Sheet Database, chạy `setupDatabase()`, deploy Google Apps Script (`gas/Code.gs`) và đẩy lên GitHub Pages.

---

## 1. Mục tiêu & Yêu cầu cốt lõi

1. **Công nghệ Frontend:** Thuần **HTML, CSS, JavaScript (ES Modules)** (không dùng framework frontend như React/Vue), sử dụng **Tailwind CSS** (qua CDN Play) và deploy miễn phí trên **GitHub Pages**.
2. **Backend & Cơ sở dữ liệu bằng 1 file Google Sheet duy nhất:**
   - Thay thế toàn bộ mô hình nhiều thư mục/file Drive rời rạc trước đây bằng **1 file Google Sheet đóng vai trò Database** (`DB_SHEET_ID`) kết nối qua **Google Apps Script** ([gas/Code.gs](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/gas/Code.gs)).
   - Gồm **6 tab (bảng dữ liệu)**: `CaiDat`, `GiaoVien`, `SinhVien`, `BaiKiemTra`, `CauHoi`, `BaiLam`.
   - Có hàm `setupDatabase()` chạy 1 lần trong Apps Script để tự động khởi tạo đầy đủ 6 tab, cài đặt mặc định, tài khoản giáo viên đầu tiên và bài kiểm tra mẫu.
3. **Trang đăng nhập riêng cho Sinh viên (`index.html`):**
   - Sinh viên đăng nhập bằng **MSSV** và **mật khẩu riêng** của từng tài khoản (lưu dạng băm `SHA-256` kèm `salt` riêng trong tab `SinhVien`).
   - **Không cho phép tự tạo tài khoản**; tài khoản sinh viên do giáo viên thêm (từng người hoặc nhập hàng loạt từ Excel).
   - Sinh viên sau khi đăng nhập có thể **tự đổi mật khẩu**, xem danh sách bài kiểm tra đang mở, nhập **Pass bài thi** để vào làm bài và xem lại lịch sử bài làm + điểm số của chính mình.
4. **Tách trang Quản lý Giáo viên thành file riêng (`giao-vien.html`):**
   - Giáo viên đăng nhập riêng bằng **MSNV** và **mật khẩu** (tab `GiaoVien`), có thể tự đổi mật khẩu.
   - Quản lý toàn diện qua **4 tab**:
     1. **Chấm bài:** Lọc theo bài/MSSV/trạng thái, chấm thủ công, chấm tự động theo cột `DapAnDung`, xóa bài làm.
     2. **Bài kiểm tra:** Tạo/sửa/xóa đề thi & câu hỏi (hỗ trợ dán nhanh từ Excel), bật/tắt trạng thái `OPEN` / `CLOSED`.
     3. **Tài khoản:** Thêm từng tài khoản hoặc nhập hàng loạt (Sinh viên & Giáo viên), sửa thông tin, khóa/mở khóa, đặt lại mật khẩu, xóa tài khoản.
     4. **Cài đặt:** Cấu hình tên ứng dụng, mô tả, thông báo sinh viên, **thời gian làm bài mặc định**, thang điểm mặc định, đảo đáp án/câu hỏi, cho phép nộp nhiều lần, ẩn/hiện điểm sinh viên, tự động chấm khi nộp, độ dài mật khẩu tối thiểu, thời lượng phiên đăng nhập.
5. **Hình thức bài thi:**
   - **100% trắc nghiệm**, tự động đảo phương án (thuật toán Fisher-Yates), tùy chọn đảo câu hỏi.
   - **Không công bố đáp án đúng** sau khi nộp bài; điểm chỉ hiển thị cho sinh viên khi đã chấm và cài đặt `showResultsToStudents = TRUE`.
6. **Quy tắc bảo trì kế hoạch:**
   - Mọi tính năng thêm mới hoặc chỉnh sửa đều phải được ghi lại vào mục **[Update](#9-update-nhật-ký-cập-nhật)** ở cuối tài liệu này.

---

## 2. Kiến trúc hệ thống (GitHub Pages + Google Apps Script + Google Sheet DB)

```text
┌─────────────────────────────┐         ┌─────────────────────────────┐
│  Cổng Sinh Viên             │         │  Trang Quản Lý Giáo Viên    │
│  index.html + student.js    │         │  giao-vien.html + teacher.js│
└──────────────┬──────────────┘         └──────────────┬──────────────┘
               │  GET (cài đặt công khai)              │
               │  POST text/plain { action, token... } │
               └───────────────────┬───────────────────┘
                                   ▼
                 ┌───────────────────────────────────┐
                 │  Google Apps Script (gas/Code.gs) │
                 │  • Xác thực SHA-256 + salt        │
                 │  • Session Token (CacheService)   │
                 │  • Chống brute-force (5 lần/5p)   │
                 │  • LockService khi ghi dữ liệu    │
                 └─────────────────┬─────────────────┘
                                   ▼
                 ┌───────────────────────────────────┐
                 │  1 File Google Sheet (Database)   │
                 │  ├── CaiDat      (Cài đặt app)    │
                 │  ├── GiaoVien    (TK giáo viên)   │
                 │  ├── SinhVien    (TK sinh viên)   │
                 │  ├── BaiKiemTra  (Danh sách đề)   │
                 │  ├── CauHoi      (Câu hỏi & ĐA)   │
                 │  └── BaiLam      (Kết quả nộp)    │
                 └───────────────────────────────────┘
```

### Lưu ý kỹ thuật & Bảo mật
1. **Xử lý CORS cho `POST`:** Frontend gửi `POST` với `Content-Type: text/plain;charset=utf-8` và thân chuỗi JSON (`JSON.stringify(...)`) để tránh preflight `OPTIONS` mà Google Apps Script không hỗ trợ.
2. **Bảo mật mật khẩu & phiên đăng nhập:**
   - Mật khẩu của cả sinh viên và giáo viên **không lưu dạng rõ** mà băm bằng `SHA-256(salt + '::' + password)`.
   - Chống dò mật khẩu: sai quá 5 lần liên tiếp bị tạm khóa đăng nhập trong 5 phút.
   - Token phiên lưu trên `CacheService` (thời hạn theo cài đặt `sessionHours`, tối đa 6 giờ) và phía trình duyệt lưu trong `sessionStorage` (tự xóa khi đóng tab).
3. **Đồng thời ghi dữ liệu:** Mọi action ghi (`submitQuiz`, `saveQuiz`, `saveSettings`, `addAccounts`, `gradeSubmission`...) đều đi qua `LockService.getScriptLock()` để tránh ghi đè dữ liệu khi nhiều sinh viên nộp bài cùng lúc.
4. **Bảo mật đáp án:** Cột `DapAnDung` trong tab `CauHoi` chỉ trả về cho phiên giáo viên (`requireAuth(p, 'teacher')`), tuyệt đối không gửi về trang sinh viên.

---

## 3. Cấu trúc thư mục dự án

```text
danh-gia-chuyen-can/
├── index.html                  # Cổng Sinh Viên (Đăng nhập, Danh sách đề, Làm bài, Xem kết quả)
├── giao-vien.html              # Trang Quản Lý Giáo Viên (Chấm bài, Đề thi, Tài khoản, Cài đặt)
├── KE-HOACH.md                 # Tài liệu kế hoạch & nhật ký cập nhật
├── README.md                   # Hướng dẫn sử dụng & triển khai
├── gas/
│   └── Code.gs                 # Mã nguồn Google Apps Script Web App (Database API)
└── assets/
    ├── bai-kiem-tra/           # File Excel mẫu câu hỏi
    ├── scripts/
    │   ├── config.js           # URL Web App Google Apps Script
    │   ├── api.js              # Gọi API Apps Script (GET public settings, POST actions)
    │   ├── common.js           # Tiện ích dùng chung (toast, modal, đổi mật khẩu, dán Excel...)
    │   ├── storage.js          # Phiên đăng nhập (sessionStorage), nháp & hàng đợi gửi lại
    │   ├── shuffler.js         # Thuật toán Fisher-Yates đảo câu hỏi & đáp án
    │   ├── student.js          # Logic Cổng Sinh Viên
    │   └── teacher.js          # Logic Trang Quản Lý Giáo Viên
    └── styles/
        └── custom.css          # CSS bổ sung cho Tailwind CSS (tab, input, button, option)
```

---

## 4. Thiết kế Database (1 file Google Sheet gồm 6 tab)

Toàn bộ dữ liệu được định dạng văn bản thuần (`@`) để giữ nguyên MSSV có số `0` ở đầu, Pass bài thi, `TRUE`/`FALSE`...

### 4.1. Tab `CaiDat` (Cài đặt ứng dụng)
| Cột | Ý nghĩa |
| :--- | :--- |
| `key` | Khóa cấu hình |
| `value` | Giá trị cấu hình |
| `moTa` | Mô tả hiển thị trong Sheet |

Các khóa cài đặt mặc định:
- `siteTitle`: Tên ứng dụng hiển thị trên đầu trang (mặc định `Kiểm Tra Trắc Nghiệm`).
- `siteSubtitle`: Mô tả ngắn dưới tên ứng dụng.
- `announcement`: Thông báo hiển thị cho sinh viên sau khi đăng nhập.
- `defaultDurationMinutes`: Thời gian làm bài mặc định (phút, `0` = không giới hạn) khi đề thi để trống.
- `defaultMaxScore`: Thang điểm mặc định (mặc định `10`).
- `defaultShuffleQuestions`: Mặc định có đảo thứ tự câu hỏi không (`TRUE`/`FALSE`).
- `shuffleOptions`: Đảo thứ tự phương án A/B/C/D mỗi lượt làm bài (`TRUE`/`FALSE`).
- `allowMultipleSubmissions`: Cho phép sinh viên nộp 1 bài nhiều lần (`TRUE`/`FALSE`).
- `showResultsToStudents`: Cho phép sinh viên xem điểm & nhận xét sau khi chấm (`TRUE`/`FALSE`).
- `autoGradeOnSubmit`: Tự động chấm ngay khi nộp nếu đề có đáp án (`TRUE`/`FALSE`).
- `minPasswordLength`: Độ dài tối thiểu khi người dùng tự đổi mật khẩu (tối thiểu `4`, mặc định `6`).
- `sessionHours`: Thời lượng phiên đăng nhập (giờ, từ `1` đến `6`, mặc định `4`).

### 4.2. Tab `GiaoVien` (Tài khoản giáo viên)
`msnv` | `hoTen` | `email` | `salt` | `matKhauHash` | `trangThai` (`ACTIVE`/`LOCKED`) | `ngayTao` | `capNhatLuc`

### 4.3. Tab `SinhVien` (Tài khoản sinh viên)
`mssv` | `hoTen` | `lop` | `salt` | `matKhauHash` | `trangThai` (`ACTIVE`/`LOCKED`) | `ngayTao` | `capNhatLuc`

### 4.4. Tab `BaiKiemTra` (Danh sách đề thi)
`id` | `title` | `description` | `pass` | `durationMinutes` *(trống = dùng mặc định)* | `shuffleQuestions` *(trống = dùng mặc định)* | `maxScore` *(trống = dùng mặc định)* | `trangThai` (`OPEN`/`CLOSED`) | `ngayTao` | `capNhatLuc`

### 4.5. Tab `CauHoi` (Ngân hàng câu hỏi của các đề)
`quizId` | `id` | `question` | `A` | `B` | `C` | `D` | `DapAnDung` *(tùy chọn, ẩn với sinh viên)*

### 4.6. Tab `BaiLam` (Lịch sử bài nộp & điểm)
`submissionId` | `quizId` | `quizTitle` | `mssv` | `hoTen` | `startedAt` | `submittedAt` | `totalQuestions` | `answeredCount` | `status` (`pending`/`graded`) | `score` | `maxScore` | `teacherNote` | `gradedAt` | `gradedBy` | `answersJson`

---

## 5. Thiết kế luồng giao diện (Tailwind CSS)

### 5.1. Cổng Sinh Viên (`index.html`)
1. **Màn hình Đăng nhập:**
   - Nhập **MSSV** và **Mật khẩu** (không có nút tự đăng ký; có ghi chú tài khoản do giảng viên cấp).
   - Có nút dẫn sang `giao-vien.html` ở header/footer.
2. **Màn hình Bảng điều khiển Sinh viên:**
   - Header hiển thị tên, MSSV, lớp, nút **Đổi mật khẩu** và **Đăng xuất**.
   - Banner **Thông báo** từ giáo viên (nếu có) và banner **Gửi lại bài lỗi mạng** (nếu còn bài trong hàng đợi `localStorage`).
   - **Tab "Bài kiểm tra đang mở":** Hiển thị các đề có `trangThai = OPEN` (tên, mô tả, số câu, thời gian làm bài, trạng thái đã nộp/chưa nộp). Bấm **Vào làm bài** → mở modal nhập **Pass bài thi** → vào màn hình Làm bài.
   - **Tab "Kết quả của tôi":** Hiển thị danh sách bài sinh viên đã nộp, điểm + nhận xét (hoặc "Điểm đang được ẩn" / "Chờ giáo viên chấm") và nút **Xem bài làm**.
3. **Màn hình Làm bài kiểm tra:**
   - Sticky header hiển thị sinh viên, tên bài, tiến độ (`X / N câu`), đồng hồ đếm ngược (tự nộp khi hết giờ).
   - Tự động lưu nháp trong `localStorage` để khôi phục nếu tải lại trang.
   - Bảng điều hướng câu hỏi, modal xác nhận nộp bài.
4. **Màn hình Hoàn thành:**
   - Xác nhận nộp thành công, hiển thị mã bài nộp và tóm tắt (không công bố đáp án đúng).
   - Nếu lỗi mạng: lưu vào hàng đợi gửi lại + nút **Gửi lại bài làm** và **Tải file JSON dự phòng**.

### 5.2. Trang Quản Lý Giáo Viên (`giao-vien.html`)
1. **Màn hình Đăng nhập Giáo viên:** Đăng nhập bằng **MSNV** + **Mật khẩu**.
2. **Bảng điều khiển 4 Tab:**
   - **Tab 1 — Chấm bài:** Thống kê nhanh, lọc theo bài/MSSV/trạng thái, chấm tự động hàng loạt, modal chấm chi tiết (hiển thị đối chiếu đúng/sai & gợi ý điểm nếu đề có `DapAnDung`), xóa bài làm.
   - **Tab 2 — Bài kiểm tra:** Danh sách đề, bật/tắt `Mở bài`/`Đóng bài`, modal tạo/sửa đề & câu hỏi (hỗ trợ **Dán từ Excel**), xóa đề.
   - **Tab 3 — Tài khoản:** Chuyển đổi quản lý **Sinh viên** / **Giáo viên**, tìm kiếm, thêm từng tài khoản, **Nhập hàng loạt (Excel/CSV)**, sửa thông tin, khóa/mở khóa, đặt lại mật khẩu, xóa tài khoản.
   - **Tab 4 — Cài đặt:** Chỉnh sửa toàn bộ 12 thông số trong tab `CaiDat` (thông tin trang web, thời gian làm bài mặc định, thang điểm, đảo đáp án/câu hỏi, nộp nhiều lần, ẩn/hiện điểm, tự động chấm, độ dài mật khẩu, thời lượng phiên).

---

## 6. Hướng dẫn triển khai Google Sheet Database & Apps Script

### Bước 1: Tạo file Google Sheet Database
1. Truy cập [Google Sheets](https://sheets.google.com/) → tạo **1 file Google Sheet mới** (ví dụ đặt tên `DB-Trac-Nghiem-Chuyen-Can`).
2. Copy **Spreadsheet ID** trên thanh địa chỉ (`https://docs.google.com/spreadsheets/d/<SPREADSHEET_ID>/edit`).

### Bước 2: Triển khai mã nguồn Apps Script
1. Mở [https://script.google.com/](https://script.google.com/) (hoặc trong file Google Sheet vừa tạo chọn **Extensions → Apps Script**).
2. Copy toàn bộ mã nguồn từ file [gas/Code.gs](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/gas/Code.gs) dán vào `Code.gs`.
3. Cập nhật 2 dòng đầu file:
   - `DB_SHEET_ID`: dán Spreadsheet ID vừa copy ở Bước 1.
   - `INITIAL_TEACHER`: đặt `msnv`, `hoTen`, `password` cho tài khoản giáo viên đầu tiên.
4. Lưu (`Ctrl + S`), chọn hàm **`setupDatabase`** trên thanh công cụ → nhấn **Run** (cấp quyền truy cập Google Sheets ở lần chạy đầu).
   - Kiểm tra file Google Sheet: sẽ tự động có đủ 6 tab (`CaiDat`, `GiaoVien`, `SinhVien`, `BaiKiemTra`, `CauHoi`, `BaiLam`) kèm tài khoản giáo viên ban đầu và 1 bài mẫu.

### Bước 3: Deploy Web App
1. Nhấn **Deploy → New deployment** → chọn loại **Web app**.
2. Cấu hình:
   - **Execute as:** `Me` (Tôi).
   - **Who has access:** `Anyone` (Bất kỳ ai).
3. Nhấn **Deploy** → copy **Web app URL** (dạng `https://script.google.com/macros/s/.../exec`).
4. Khi cập nhật code sau này: **Deploy → Manage deployments → Edit → Version: New version → Deploy** để giữ nguyên URL cũ.

---

## 6.1. Hướng dẫn triển khai Frontend lên GitHub Pages

1. Mở [assets/scripts/config.js](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/assets/scripts/config.js), dán Web app URL vào hằng `GAS_WEB_APP_URL`.
2. Đẩy code lên nhánh `main` của GitHub (`git add -A`, `git commit`, `git push`).
3. Vào repo → **Settings → Pages** → **Deploy from a branch** → nhánh `main`, thư mục `/ (root)` → **Save**.
4. Truy cập:
   - Trang sinh viên: `https://<username>.github.io/<repo>/` (tức `index.html`)
   - Trang giáo viên: `https://<username>.github.io/<repo>/giao-vien.html`

---

## 7. Lộ trình triển khai

- [x] **Bước 1:** Thiết kế và triển khai backend Google Sheet Database 6 tab trong [gas/Code.gs](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/gas/Code.gs) (`setupDatabase`, xác thực SHA-256 + salt, API sinh viên & giáo viên).
- [x] **Bước 2:** Cập nhật tầng dùng chung Frontend ([config.js](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/assets/scripts/config.js), [api.js](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/assets/scripts/api.js), [storage.js](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/assets/scripts/storage.js), [shuffler.js](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/assets/scripts/shuffler.js), [common.js](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/assets/scripts/common.js), [custom.css](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/assets/styles/custom.css)).
- [x] **Bước 3:** Xây dựng Cổng Sinh Viên riêng ([index.html](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/index.html), [student.js](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/assets/scripts/student.js)) với đăng nhập riêng, đổi mật khẩu, làm bài & xem kết quả.
- [x] **Bước 4:** Tách Trang Quản Lý Giáo Viên riêng ([giao-vien.html](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/giao-vien.html), [teacher.js](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/assets/scripts/teacher.js)) với đầy đủ 4 tab: Chấm bài, Bài kiểm tra, Tài khoản, Cài đặt.
- [ ] **Bước 5 (Người dùng thực hiện):** Tạo Google Sheet Database, điền `DB_SHEET_ID` vào `gas/Code.gs`, chạy `setupDatabase()`, deploy Web App mới và cập nhật URL trong `assets/scripts/config.js` rồi push lên GitHub Pages.

---

## 8. Quy ước cập nhật tài liệu

Mỗi khi bổ sung chức năng, thay đổi cấu trúc dữ liệu, hoặc chỉnh sửa hành vi ứng dụng, bắt buộc phải thêm một mục mới vào phần **Update** bên dưới theo định dạng:
- **Ngày (YYYY-MM-DD):** Mô tả ngắn gọn nội dung thêm/sửa và danh sách file bị ảnh hưởng.

---

## 9. Update (Nhật ký cập nhật)

- **2026-12-19:** Khởi tạo tài liệu kế hoạch xây dựng ứng dụng kiểm tra trắc nghiệm (`KE-HOACH.md`), chưa triển khai mã nguồn (chờ xác nhận từ người dùng).
- **2026-12-19 (Cập nhật phương án GitHub Pages + Google Apps Script):** Chuyển phương án lưu đề thi từ file JSON cục bộ sang Google Sheet (mỗi bài 1 file lưu trong thư mục Drive) và nộp bài `.json` qua Google Apps Script (`KE-HOACH.md`).
- **2026-12-19 (Bổ sung chức năng Xem kết quả & Giáo viên chấm bài):** Thêm chức năng sinh viên nhập MSSV xem bài làm & điểm, giáo viên đăng nhập chấm bài (`KE-HOACH.md`).
- **2026-12-19 (Cập nhật định danh đăng nhập Giáo viên):** Đổi thông tin đăng nhập giáo viên sang `MSNV` (`KE-HOACH.md`).
- **2026-12-19 (Triển khai hoàn chỉnh mã nguồn Frontend v1):** Xây dựng giao diện Tailwind CSS và logic JavaScript thuần (`index.html`, `assets/styles/custom.css`, `assets/scripts/*`).
- **2026-12-19 (Bổ sung hướng dẫn GitHub Pages & README):** Thêm mục 6.1 trong `KE-HOACH.md` và khởi tạo `README.md`.
- **2026-12-19 (Nâng cấp v2 — Google Sheet Database duy nhất, Đăng nhập Sinh viên & Tách trang Giáo viên):**
  - Chuyển toàn bộ lưu trữ sang **1 file Google Sheet Database duy nhất** gồm 6 tab (`CaiDat`, `GiaoVien`, `SinhVien`, `BaiKiemTra`, `CauHoi`, `BaiLam`) trong [gas/Code.gs](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/gas/Code.gs) kèm hàm khởi tạo `setupDatabase()` và mã hóa mật khẩu `SHA-256 + salt`.
  - Xây dựng lại [index.html](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/index.html) và [assets/scripts/student.js](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/assets/scripts/student.js) thành **Cổng Sinh Viên riêng**: bắt buộc đăng nhập bằng MSSV + mật khẩu riêng (không tự đăng ký), hỗ trợ tự đổi mật khẩu, xem bài đang mở, nhập Pass làm bài và xem kết quả cá nhân.
  - Tách **Trang Quản Lý Giáo Viên** ra file riêng [giao-vien.html](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/giao-vien.html) và [assets/scripts/teacher.js](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/assets/scripts/teacher.js) gồm 4 tab: Chấm bài, Quản lý bài kiểm tra (có dán từ Excel), Quản lý tài khoản Sinh viên/Giáo viên (thêm đơn lẻ, nhập hàng loạt, khóa/mở khóa, đặt lại mật khẩu) và Cài đặt hệ thống (tên web, thông báo, thời gian làm bài mặc định, thang điểm, đảo đáp án/câu hỏi, ẩn/hiện điểm...).
  - Gỡ bỏ `assets/scripts/app.js` và `assets/scripts/ui.js` bản cũ, cập nhật [KE-HOACH.md](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/KE-HOACH.md) và [README.md](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/README.md).
