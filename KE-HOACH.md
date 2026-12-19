# Kế Hoạch Xây Dựng Ứng Dụng Kiểm Tra Trắc Nghiệm

> **Trạng thái:** Đã triển khai mã nguồn Frontend (HTML / Tailwind CSS / JavaScript) — Sẵn sàng cấu hình URL Google Apps Script và deploy lên GitHub Pages.

---

## 1. Mục tiêu & Yêu cầu cốt lõi

1. **Công nghệ Frontend:** Thuần **HTML, CSS, JavaScript** (không dùng framework frontend như React/Vue), sử dụng **Tailwind CSS** (qua CDN Play) và deploy miễn phí trên **GitHub Pages**.
2. **Backend lưu trữ không cần server riêng:** Sử dụng **Google Apps Script (GAS)** kết hợp **Google Drive** & **Google Sheets**:
   - **Kho đề thi:** Lưu trên **1 thư mục Google Drive**, trong đó **mỗi bài kiểm tra là 1 file Google Sheet** riêng biệt (có `pass` riêng). Khi giảng viên tạo/thêm file Google Sheet mới vào thư mục này, web tự động nhận diện bài mới ngay lập tức mà không cần sửa code hay deploy lại GitHub Pages.
   - **Kho bài làm:** Khi sinh viên nộp bài, ứng dụng gửi kết quả qua Google Apps Script để tự động tạo file `.json` lưu thẳng vào **thư mục Bài làm trên Google Drive** của giảng viên.
3. **Xác thực vào bài thi:** Sinh viên nhập **MSSV** và **Pass bài thi** (được giảng viên cung cấp tại mỗi buổi học). Hệ thống gửi `pass` lên Apps Script để đối chiếu và trả về đúng đề thi tương ứng.
4. **Tra cứu kết quả của sinh viên:** Sinh viên nhập **MSSV** tại mục **"Xem kết quả"** để xem lại các bài mình đã nộp (chi tiết các câu đã chọn), trạng thái chấm và **điểm số + nhận xét** sau khi giáo viên đã chấm.
5. **Chế độ Giáo viên chấm bài:** Giáo viên đăng nhập bằng **MSNV** (Mã số nhân viên) và **Mật khẩu** được khai báo trong **1 file Google Sheet riêng trên Google Drive** để xem danh sách bài làm, chấm điểm thủ công hoặc chấm tự động (nếu đề có cột đáp án), lưu điểm trực tiếp lên Drive để hiển thị cho sinh viên.
6. **Hình thức bài thi:**
   - **100% trắc nghiệm**.
   - **Đảo đáp án tự động** cho mỗi lượt làm bài (thuật toán Fisher-Yates).
   - **Không công bố đáp án đúng và điểm số** ngay sau khi sinh viên nộp; điểm chỉ hiển thị sau khi giảng viên chấm.
7. **Quy tắc bảo trì kế hoạch:**
   - Chỉ triển khai code khi được cho phép.
   - Mọi tính năng thêm mới hoặc chỉnh sửa đều phải được ghi lại vào mục **[Update](#9-update-nhật-ký-cập-nhật)** ở cuối tài liệu này.

---

## 2. Kiến trúc hệ thống (GitHub Pages + Google Apps Script)

```text
[Trình duyệt - GitHub Pages (HTML/CSS/JS + Tailwind)]
        │
        ├── 1. SV Làm bài (MSSV + Pass) ──► GET ?action=getQuiz
        │                                     └── Quét Drive "Bai-Kiem-Tra", khớp Pass
        │                                     └── Trả câu hỏi + A..D (ẩn cột G đáp án đúng)
        │
        ├── 2. SV Nộp bài ────────────────► POST (text/plain) action: "submitQuiz"
        │                                     └── Ghi <quizId>_<mssv>_<ts>.json vào Drive "Bai-Lam/<quizId>/"
        │
        ├── 3. SV Xem kết quả (MSSV) ─────► GET ?action=getStudentResults&mssv=...
        │                                     └── Đọc các file .json của MSSV trong "Bai-Lam"
        │                                     └── Trả bài đã chọn + điểm & nhận xét (nếu đã chấm)
        │
        └── 4. GV Chấm bài (MSNV + Pass GV)► POST (text/plain) action: "teacherLogin" / "listSubmissions" / "gradeSubmission" / "autoGradeQuiz"
                                              └── Đối chiếu file Google Sheet "TaiKhoanGiaoVien" trên Drive
                                              └── Cập nhật điểm & trạng thái "graded" vào file .json trên Drive
```

### Lưu ý kỹ thuật quan trọng khi dùng Google Apps Script + GitHub Pages
1. **Xử lý CORS cho `POST`:** Nếu frontend gửi `Content-Type: application/json`, trình duyệt sẽ gửi preflight `OPTIONS` mà Google Apps Script không hỗ trợ (gây lỗi CORS). Do đó, JS frontend sẽ gửi `POST` với header `Content-Type: text/plain;charset=utf-8` và thân chuỗi JSON (`JSON.stringify(...)`); phía GAS đọc qua `JSON.parse(e.postData.contents)`.
2. **Bảo mật đề thi, đáp án & tài khoản giáo viên:**
   - `pass` bài thi và tài khoản giáo viên (`msnv` + `matKhau`) được kiểm tra hoàn toàn trên Google Apps Script, không lộ trong mã nguồn GitHub Pages.
   - Mật khẩu giáo viên được gửi qua `POST` (không đưa lên URL `GET`); sau khi xác thực thành công, GAS cấp `teacherToken` tạm thời (lưu trong `CacheService` 2 giờ) cho các thao tác xem/chấm bài.
   - Cột đáp án đúng (cột G trong tab `CauHoi`, nếu có) bị ẩn hoàn toàn với sinh viên và chỉ dùng phía giáo viên khi chấm.
3. **Đồng bộ thư mục `assets/bai-lam/` (tùy chọn):** Giảng viên có thể đồng bộ thư mục Google Drive `Bai-Lam` về thư mục `assets/bai-lam/` trên máy bằng Google Drive Desktop để lưu trữ/chấm offline.

---

## 3. Cấu trúc thư mục dự án trên GitHub

```text
danh-gia-chuyen-can/
├── index.html                  # Giao diện chính (3 màn hình: Đăng nhập, Làm bài, Hoàn thành)
├── KE-HOACH.md                 # Tài liệu kế hoạch & nhật ký cập nhật
└── assets/
    ├── bai-kiem-tra/           # (Tùy chọn) Lưu mẫu hướng dẫn / backup cục bộ
    ├── bai-lam/                # (Tùy chọn) Nơi đồng bộ file bài làm từ Drive về máy để chấm
    ├── scripts/
    │   ├── config.js           # Chứa URL Web App của Google Apps Script
    │   ├── api.js              # Gọi GAS (lấy đề theo pass, nộp bài qua POST)
    │   ├── shuffler.js         # Thuật toán Fisher-Yates đảo đáp án & câu hỏi
    │   ├── storage.js          # Lưu nháp bài làm trong localStorage
    │   ├── ui.js               # Render giao diện Tailwind CSS & modal xác nhận
    │   └── app.js              # Điều phối luồng chính & bộ đếm thời gian
    └── styles/
        └── custom.css          # CSS bổ sung (nếu cần ngoài các class Tailwind CSS)
```

---

## 4. Thiết kế cấu trúc dữ liệu

### 4.1. Cấu trúc mỗi file Google Sheet đề kiểm tra (trong thư mục Drive `Bai-Kiem-Tra`)
Mỗi bài kiểm tra là **1 file Google Sheet** gồm **2 tab (trang tính)**:

#### Tab 1: `CauHinh` (Thông tin & mật khẩu bài thi)
| Cột A (`Key`) | Cột B (`Value`) | Ý nghĩa |
| :--- | :--- | :--- |
| `id` | `buoi-01` | Mã định danh bài thi (không dấu, viết liền, dùng để đặt tên file nộp) |
| `title` | `Kiểm tra chuyên cần Buổi 01` | Tên bài hiển thị cho sinh viên |
| `description` | `Kiến thức HTML & CSS cơ bản` | Mô tả ngắn gọn |
| `pass` | `BUOI01@2026` | Mật khẩu riêng của bài thi này |
| `durationMinutes` | `15` | Thời gian làm bài (phút). Nhập `0` nếu không giới hạn thời gian |
| `shuffleQuestions` | `FALSE` | `TRUE` nếu muốn đảo cả thứ tự câu hỏi; `FALSE` nếu chỉ đảo đáp án |

#### Tab 2: `CauHoi` (Danh sách câu hỏi 100% trắc nghiệm)
| Cột A (`id`) | Cột B (`question`) | Cột C (`A`) | Cột D (`B`) | Cột E (`C`) | Cột F (`D`) | Cột G (`DapAnDung` — Tùy chọn cho GV) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `q1` | `Thẻ nào tạo tiêu đề lớn nhất?` | `<h1>` | `<head>` | `<title>` | `<header>` | `A` *(ẩn với SV, dùng khi GV chấm)* |
| `q2` | `CSS viết tắt của từ nào?` | `Cascading Style Sheets` | `Color Style System` | `Creative Style Sheet` | `Computer Style Sheet` | `A` |

> Mỗi phương án giữ cố định `id` gốc (`A`, `B`, `C`, `D`). Khi hiển thị lên web, thứ tự phương án được đảo ngẫu nhiên nhưng bài nộp sẽ lưu `id` gốc để giảng viên chấm chính xác.

### 4.2. File kết quả bài làm lưu trên Drive (`<quizId>_<mssv>_<timestamp>.json`)

```json
{
  "mssv": "22110001",
  "quizId": "buoi-01",
  "quizTitle": "Kiểm tra chuyên cần Buổi 01",
  "passUsed": "BUOI01@2026",
  "startedAt": "2026-12-19T09:05:00+07:00",
  "submittedAt": "2026-12-19T09:14:32+07:00",
  "totalQuestions": 10,
  "answeredCount": 10,
  "status": "pending",
  "score": null,
  "maxScore": 10,
  "teacherNote": "",
  "gradedAt": null,
  "gradedBy": null,
  "answers": [
    {
      "questionId": "q1",
      "questionText": "Thẻ nào tạo tiêu đề lớn nhất?",
      "selectedOptionId": "A",
      "selectedOptionText": "<h1>",
      "displayedOrder": ["C", "A", "D", "B"]
    }
  ]
}
```

### 4.3. File Google Sheet tài khoản giáo viên (`TaiKhoanGiaoVien` trên Google Drive)
Đặt **bên ngoài** thư mục `Bai-Kiem-Tra` (tham chiếu qua `TEACHER_SHEET_ID` trong GAS), gồm 1 tab tên **`GiaoVien`**:

| Cột A (`msnv`) | Cột B (`matKhau`) | Cột C (`hoTen`) | Cột D (`trangThai`) |
| :--- | :--- | :--- | :--- |
| `GV001` | `MatKhauGV@2026` | `ThS. Nguyễn Văn A` | `ACTIVE` |

> Giảng viên có thể tạo nhiều dòng tài khoản hoặc đổi mật khẩu bất cứ lúc nào ngay trên Google Sheet này; chỉ các dòng có `trangThai` là `ACTIVE` mới được phép đăng nhập chấm bài.

---

## 5. Thiết kế luồng giao diện (Tailwind CSS)

### Màn hình 1: Trang chủ (3 Tab chức năng)
1. **Tab "Làm bài kiểm tra":**
   - Nhập **MSSV** và **Pass bài thi** → bấm **"Vào làm bài"**.
   - Sai `pass`: báo lỗi rõ ràng. Đúng `pass`: chuyển sang Màn hình 2 (khôi phục bản nháp `localStorage` nếu có).
2. **Tab "Xem kết quả" (Sinh viên tra cứu):**
   - Sinh viên nhập **MSSV** → bấm **"Tra cứu bài làm"**.
   - Hiển thị danh sách các bài kiểm tra sinh viên đã nộp (tên bài, thời gian nộp, số câu đã trả lời, trạng thái **`Chờ chấm`** hoặc **`Đã chấm: X / 10 điểm`** kèm nhận xét của giáo viên nếu có).
   - Bấm **"Xem chi tiết bài làm"** để xem lại từng câu hỏi và phương án mình đã chọn (không tự ý hiển thị đáp án đúng của đề).
3. **Tab "Giáo viên chấm bài":**
   - Giáo viên nhập **MSNV** và **Mật khẩu** (đối chiếu với file Google Sheet `TaiKhoanGiaoVien` trên Drive) → bấm **"Đăng nhập chấm bài"** để vào **Màn hình 4**.

### Màn hình 2: Làm bài kiểm tra trắc nghiệm
- **Thanh thông tin (Sticky Header):** Tên bài thi, MSSV, tiến độ (`Đã làm: X / N câu`), đồng hồ đếm ngược (tự động nộp khi hết giờ nếu `durationMinutes > 0`).
- **Danh sách câu hỏi trắc nghiệm:** Radio button, mỗi lượt làm bài mới tự động đảo thứ tự lựa chọn A/B/C/D.
- **Bảng điều hướng câu hỏi:** Đánh dấu câu đã làm / chưa làm, click để cuộn tới câu đó.
- **Nút "Nộp bài":** Có modal xác nhận (cảnh báo số câu chưa chọn), hiển thị trạng thái đang gửi bài lên Google Apps Script.

### Màn hình 3: Xác nhận hoàn thành
- Thông báo **"Nộp bài thành công!"**, hiển thị MSSV, tên bài kiểm tra, thời gian nộp, số câu đã chọn và mã/tên file đã lưu trên hệ thống.
- **Không hiển thị điểm số, không công bố đáp án đúng/sai** (sinh viên có thể vào tab **"Xem kết quả"** sau khi giáo viên chấm).
- Nếu gửi mạng bị lỗi tạm thời, cho phép bấm **"Gửi lại"** (dữ liệu vẫn còn trong `localStorage`) và dự phòng nút tải file `.json` về máy để không bao giờ mất bài của sinh viên.

### Màn hình 4: Bảng chấm bài dành cho Giáo viên
- **Bộ lọc & tìm kiếm:** Lọc theo bài kiểm tra (`quizId`), tìm kiếm theo `MSSV`, lọc trạng thái (`Tất cả` / `Chưa chấm` / `Đã chấm`).
- **Danh sách bài làm:** Bảng tổng hợp (`MSSV`, `Bài kiểm tra`, `Thời gian nộp`, `Số câu đã chọn`, `Trạng thái`, `Điểm`, nút `Chấm bài`).
- **Chấm tự động hàng loạt (tùy chọn):** Khi chọn 1 bài kiểm tra có cột G (`DapAnDung`) trong Google Sheet, giáo viên có thể bấm **"Chấm tự động bài chưa chấm"** để hệ thống tính điểm thang 10 và lưu cho tất cả sinh viên nộp bài đó.
- **Panel / Modal chấm chi tiết 1 bài:**
  - Hiển thị đầy đủ câu hỏi, phương án sinh viên đã chọn (nếu đề có cột `DapAnDung`, hiển thị kèm đối chiếu Đúng/Sai cho giáo viên dễ chấm).
  - Ô nhập **Điểm** (thang điểm chỉnh sửa tự do) và **Nhận xét của giáo viên**.
  - Nút **"Lưu điểm"** → cập nhật trực tiếp file `.json` trên Google Drive, đổi trạng thái sang `graded` để sinh viên xem được ngay khi tra cứu bằng `MSSV`.

---

## 6. Hướng dẫn chi tiết cách tạo & triển khai Google Apps Script

### Bước 1: Chuẩn bị thư mục & file cấu hình trên Google Drive
1. Truy cập [Google Drive](https://drive.google.com/) và tạo 2 thư mục:
   - Thư mục 1: **`Bai-Kiem-Tra`** (nơi chứa các file Google Sheet đề thi).
   - Thư mục 2: **`Bai-Lam`** (nơi nhận các file `.json` kết quả sinh viên nộp).
2. Mở từng thư mục và nhìn lên thanh địa chỉ trình duyệt để lấy **Folder ID** (đoạn ký tự sau `/folders/`):
   - Ví dụ URL: `https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz`
   - Thì `Folder ID` là: `1AbCdEfGhIjKlMnOpQrStUvWxYz`.
3. Tạo 1 file **Google Sheet** mẫu bên trong thư mục **`Bai-Kiem-Tra`**, đặt tên 2 tab đúng là **`CauHinh`** và **`CauHoi`** theo bảng cấu trúc ở **Mục 4.1**.
4. Tạo 1 file **Google Sheet** đặt tên **`TaiKhoanGiaoVien`** **bên ngoài** thư mục `Bai-Kiem-Tra` (để không bị quét nhầm là đề thi), tạo tab **`GiaoVien`** theo **Mục 4.3**, rồi lấy **Spreadsheet ID** trên URL (`.../spreadsheets/d/<SPREADSHEET_ID>/edit`).

### Bước 2: Tạo dự án Google Apps Script
1. Truy cập [https://script.google.com/](https://script.google.com/) bằng đúng tài khoản Google sở hữu các thư mục & file Drive trên.
2. Nhấn **New project (Dự án mới)**.
3. Đổi tên dự án (ví dụ: `API-Trac-Nghiem-Chuyen-Can`).
4. Xóa toàn bộ code mặc định trong file `Code.gs` và dán đoạn mã dưới đây (thay `QUIZ_FOLDER_ID`, `SUBMISSION_FOLDER_ID` và `TEACHER_SHEET_ID` bằng 3 ID bạn lấy ở Bước 1):

```javascript
const QUIZ_FOLDER_ID = 'DAN_FOLDER_ID_BAI_KIEM_TRA_VAO_DAY';
const SUBMISSION_FOLDER_ID = 'DAN_FOLDER_ID_BAI_LAM_VAO_DAY';
const TEACHER_SHEET_ID = 'DAN_SPREADSHEET_ID_TAI_KHOAN_GV_VAO_DAY';

/**
 * Trả về phản hồi JSON chuẩn cho frontend
 */
function jsonResponse(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Đọc tab CauHinh thành object key-value
 */
function readConfigSheet(sheet) {
  const rows = sheet.getDataRange().getValues();
  const config = {};
  for (let i = 1; i < rows.length; i++) {
    const key = String(rows[i][0] || '').trim();
    const val = rows[i][1];
    if (key) {
      config[key] = val;
    }
  }
  return config;
}

/**
 * Đọc tab CauHoi
 * - includeAnswerKey = false (mặc định cho SV): chỉ lấy cột A..F
 * - includeAnswerKey = true (chỉ dùng cho GV đã đăng nhập): lấy thêm cột G (DapAnDung)
 */
function readQuestionsSheet(sheet, includeAnswerKey) {
  const rows = sheet.getDataRange().getValues();
  const questions = [];
  const optionIds = ['A', 'B', 'C', 'D'];

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const questionText = String(row[1] || '').trim();
    if (!questionText) continue;

    const qId = String(row[0] || ('q' + i)).trim();
    const options = [];
    for (let j = 0; j < optionIds.length; j++) {
      const optText = String(row[2 + j] !== undefined ? row[2 + j] : '').trim();
      if (optText) {
        options.push({ id: optionIds[j], text: optText });
      }
    }

    if (options.length >= 2) {
      const item = {
        id: qId,
        question: questionText,
        options: options
      };
      if (includeAnswerKey) {
        item.correctOptionId = String(row[6] || '').trim().toUpperCase();
      }
      questions.push(item);
    }
  }
  return questions;
}

/**
 * Duyệt đệ quy tất cả file .json trong thư mục Bai-Lam và các thư mục con
 */
function collectJsonFiles(folder, result) {
  const files = folder.getFiles();
  while (files.hasNext()) {
    const file = files.next();
    if (file.getName().toLowerCase().endsWith('.json')) {
      result.push(file);
    }
  }
  const subFolders = folder.getFolders();
  while (subFolders.hasNext()) {
    collectJsonFiles(subFolders.next(), result);
  }
}

/**
 * Xác thực teacherToken trong CacheService (hết hạn sau 2 giờ)
 */
function verifyTeacherToken(token) {
  if (!token) return null;
  const raw = CacheService.getScriptCache().get('teacher_' + String(token).trim());
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

/**
 * Tìm đáp án đúng (cột G) của một bài kiểm tra theo quizId (chỉ dùng cho GV)
 */
function getQuizAnswerMap(quizId) {
  const folder = DriveApp.getFolderById(QUIZ_FOLDER_ID);
  const files = folder.getFilesByType(MimeType.GOOGLE_SHEETS);
  while (files.hasNext()) {
    const file = files.next();
    const ss = SpreadsheetApp.openById(file.getId());
    const configSheet = ss.getSheetByName('CauHinh');
    const questionsSheet = ss.getSheetByName('CauHoi');
    if (!configSheet || !questionsSheet) continue;

    const config = readConfigSheet(configSheet);
    const id = String(config.id || file.getId()).trim();
    if (id === quizId) {
      const questions = readQuestionsSheet(questionsSheet, true);
      const map = {};
      questions.forEach(function (q) {
        if (q.correctOptionId) {
          map[q.id] = q.correctOptionId;
        }
      });
      return map;
    }
  }
  return {};
}

/**
 * GET:
 * 1) ?action=getQuiz&pass=...&mssv=...            -> SV lấy đề thi
 * 2) ?action=getStudentResults&mssv=...           -> SV xem lại bài làm & điểm
 */
function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    const action = String(params.action || 'getQuiz').trim();

    if (action === 'getQuiz') {
      const pass = String(params.pass || '').trim();
      const mssv = String(params.mssv || '').trim();
      if (!mssv || !pass) {
        return jsonResponse({ ok: false, error: 'Vui lòng nhập đầy đủ MSSV và Pass bài thi.' });
      }

      const folder = DriveApp.getFolderById(QUIZ_FOLDER_ID);
      const files = folder.getFilesByType(MimeType.GOOGLE_SHEETS);

      while (files.hasNext()) {
        const file = files.next();
        const ss = SpreadsheetApp.openById(file.getId());
        const configSheet = ss.getSheetByName('CauHinh');
        const questionsSheet = ss.getSheetByName('CauHoi');
        if (!configSheet || !questionsSheet) continue;

        const config = readConfigSheet(configSheet);
        const sheetPass = String(config.pass || '').trim();
        if (sheetPass && sheetPass === pass) {
          const questions = readQuestionsSheet(questionsSheet, false);
          return jsonResponse({
            ok: true,
            quiz: {
              id: String(config.id || file.getId()).trim(),
              title: String(config.title || file.getName()).trim(),
              description: String(config.description || '').trim(),
              durationMinutes: Number(config.durationMinutes) || 0,
              shuffleQuestions: String(config.shuffleQuestions).toUpperCase() === 'TRUE',
              questions: questions
            }
          });
        }
      }
      return jsonResponse({ ok: false, error: 'Pass bài thi không đúng hoặc chưa có bài kiểm tra này.' });
    }

    if (action === 'getStudentResults') {
      const mssv = String(params.mssv || '').trim();
      if (!mssv) {
        return jsonResponse({ ok: false, error: 'Vui lòng nhập MSSV để tra cứu.' });
      }

      const safeMssv = mssv.replace(/[^a-zA-Z0-9_-]/g, '_');
      const rootFolder = DriveApp.getFolderById(SUBMISSION_FOLDER_ID);
      const files = [];
      collectJsonFiles(rootFolder, files);

      const results = [];
      files.forEach(function (file) {
        const name = file.getName();
        if (name.indexOf('_' + safeMssv + '_') === -1) return;

        try {
          const data = JSON.parse(file.getBlob().getDataAsString('UTF-8'));
          if (String(data.mssv || '').trim().toLowerCase() !== mssv.toLowerCase()) return;

          results.push({
            fileId: file.getId(),
            fileName: name,
            mssv: data.mssv,
            quizId: data.quizId,
            quizTitle: data.quizTitle,
            submittedAt: data.submittedAt,
            totalQuestions: data.totalQuestions,
            answeredCount: data.answeredCount,
            status: data.status || 'pending',
            score: data.score !== undefined ? data.score : null,
            maxScore: data.maxScore !== undefined ? data.maxScore : 10,
            teacherNote: data.teacherNote || '',
            gradedAt: data.gradedAt || null,
            answers: data.answers || []
          });
        } catch (parseErr) {
          // Bỏ qua file lỗi định dạng
        }
      });

      results.sort(function (a, b) {
        return String(b.submittedAt || '').localeCompare(String(a.submittedAt || ''));
      });

      return jsonResponse({ ok: true, results: results });
    }

    return jsonResponse({ ok: false, error: 'Action không hợp lệ.' });
  } catch (err) {
    return jsonResponse({ ok: false, error: 'Lỗi hệ thống: ' + err.message });
  }
}

/**
 * POST:
 * - submitQuiz: SV nộp bài -> ghi file .json vào Bai-Lam/<quizId>/
 * - teacherLogin: GV đăng nhập bằng MSNV + Mật khẩu trong file TaiKhoanGiaoVien
 * - listSubmissions: GV xem danh sách bài nộp
 * - gradeSubmission: GV chấm điểm & lưu vào file .json của SV
 * - autoGradeQuiz: GV chấm tự động theo cột G (DapAnDung) của đề thi
 */
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);

    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse({ ok: false, error: 'Không nhận được dữ liệu gửi lên.' });
    }

    const payload = JSON.parse(e.postData.contents);
    const action = String(payload.action || 'submitQuiz').trim();

    if (action === 'submitQuiz') {
      const rawMssv = String(payload.mssv || '').trim();
      const mssv = rawMssv.replace(/[^a-zA-Z0-9_-]/g, '_');
      const quizId = String(payload.quizId || 'unknown').trim().replace(/[^a-zA-Z0-9_-]/g, '_');

      if (!mssv || !Array.isArray(payload.answers)) {
        return jsonResponse({ ok: false, error: 'Dữ liệu bài làm không hợp lệ.' });
      }

      const submissionData = {
        mssv: rawMssv,
        quizId: String(payload.quizId || '').trim(),
        quizTitle: String(payload.quizTitle || '').trim(),
        passUsed: String(payload.passUsed || '').trim(),
        startedAt: payload.startedAt || null,
        submittedAt: payload.submittedAt || new Date().toISOString(),
        totalQuestions: Number(payload.totalQuestions) || payload.answers.length,
        answeredCount: Number(payload.answeredCount) || 0,
        status: 'pending',
        score: null,
        maxScore: 10,
        teacherNote: '',
        gradedAt: null,
        gradedBy: null,
        answers: payload.answers
      };

      const rootFolder = DriveApp.getFolderById(SUBMISSION_FOLDER_ID);
      const subFolders = rootFolder.getFoldersByName(quizId);
      const targetFolder = subFolders.hasNext()
        ? subFolders.next()
        : rootFolder.createFolder(quizId);

      const timestamp = Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'yyyyMMdd_HHmmss');
      const fileName = quizId + '_' + mssv + '_' + timestamp + '.json';
      const createdFile = targetFolder.createFile(fileName, JSON.stringify(submissionData, null, 2), 'application/json');

      return jsonResponse({
        ok: true,
        fileId: createdFile.getId(),
        fileName: fileName,
        savedAt: submissionData.submittedAt
      });
    }

    if (action === 'teacherLogin') {
      const msnv = String(payload.msnv || '').trim();
      const password = String(payload.password || '').trim();
      if (!msnv || !password) {
        return jsonResponse({ ok: false, error: 'Vui lòng nhập đầy đủ MSNV và mật khẩu.' });
      }

      const ss = SpreadsheetApp.openById(TEACHER_SHEET_ID);
      const sheet = ss.getSheetByName('GiaoVien');
      if (!sheet) {
        return jsonResponse({ ok: false, error: 'Không tìm thấy tab GiaoVien trong file tài khoản.' });
      }

      const rows = sheet.getDataRange().getValues();
      for (let i = 1; i < rows.length; i++) {
        const rowMsnv = String(rows[i][0] || '').trim();
        const rowPass = String(rows[i][1] || '').trim();
        const rowName = String(rows[i][2] || rowMsnv).trim();
        const rowStatus = String(rows[i][3] || 'ACTIVE').trim().toUpperCase();

        if (rowMsnv === msnv && rowPass === password) {
          if (rowStatus !== 'ACTIVE') {
            return jsonResponse({ ok: false, error: 'Tài khoản giáo viên đang bị khóa.' });
          }
          const token = Utilities.getUuid();
          const teacherInfo = { msnv: rowMsnv, hoTen: rowName };
          CacheService.getScriptCache().put('teacher_' + token, JSON.stringify(teacherInfo), 7200);
          return jsonResponse({ ok: true, token: token, teacher: teacherInfo });
        }
      }

      return jsonResponse({ ok: false, error: 'Sai MSNV hoặc mật khẩu giáo viên.' });
    }

    // Các action bên dưới yêu cầu teacherToken hợp lệ
    const teacher = verifyTeacherToken(payload.token);
    if (!teacher) {
      return jsonResponse({ ok: false, error: 'Phiên đăng nhập giáo viên đã hết hạn hoặc không hợp lệ.' });
    }

    if (action === 'listSubmissions') {
      const filterQuizId = String(payload.quizId || '').trim();
      const filterMssv = String(payload.mssv || '').trim().toLowerCase();

      const rootFolder = DriveApp.getFolderById(SUBMISSION_FOLDER_ID);
      const files = [];
      collectJsonFiles(rootFolder, files);

      const submissions = [];
      const answerMapsCache = {};

      files.forEach(function (file) {
        try {
          const data = JSON.parse(file.getBlob().getDataAsString('UTF-8'));
          if (filterQuizId && String(data.quizId || '') !== filterQuizId) return;
          if (filterMssv && String(data.mssv || '').toLowerCase().indexOf(filterMssv) === -1) return;

          const qId = String(data.quizId || '');
          if (qId && !answerMapsCache[qId]) {
            answerMapsCache[qId] = getQuizAnswerMap(qId);
          }

          submissions.push({
            fileId: file.getId(),
            fileName: file.getName(),
            mssv: data.mssv,
            quizId: data.quizId,
            quizTitle: data.quizTitle,
            submittedAt: data.submittedAt,
            totalQuestions: data.totalQuestions,
            answeredCount: data.answeredCount,
            status: data.status || 'pending',
            score: data.score !== undefined ? data.score : null,
            maxScore: data.maxScore !== undefined ? data.maxScore : 10,
            teacherNote: data.teacherNote || '',
            gradedAt: data.gradedAt || null,
            gradedBy: data.gradedBy || null,
            answers: data.answers || [],
            answerKeyMap: answerMapsCache[qId] || {}
          });
        } catch (err) {
          // Bỏ qua file không hợp lệ
        }
      });

      submissions.sort(function (a, b) {
        return String(b.submittedAt || '').localeCompare(String(a.submittedAt || ''));
      });

      return jsonResponse({ ok: true, submissions: submissions });
    }

    if (action === 'gradeSubmission') {
      const fileId = String(payload.fileId || '').trim();
      const score = Number(payload.score);
      const maxScore = Number(payload.maxScore) || 10;
      const teacherNote = String(payload.teacherNote || '').trim();

      if (!fileId || isNaN(score)) {
        return jsonResponse({ ok: false, error: 'Thiếu fileId hoặc điểm số không hợp lệ.' });
      }

      const file = DriveApp.getFileById(fileId);
      const data = JSON.parse(file.getBlob().getDataAsString('UTF-8'));

      data.status = 'graded';
      data.score = score;
      data.maxScore = maxScore;
      data.teacherNote = teacherNote;
      data.gradedAt = new Date().toISOString();
      data.gradedBy = teacher.msnv;

      file.setContent(JSON.stringify(data, null, 2));

      return jsonResponse({ ok: true, gradedAt: data.gradedAt, gradedBy: data.gradedBy });
    }

    if (action === 'autoGradeQuiz') {
      const quizId = String(payload.quizId || '').trim();
      const onlyPending = payload.onlyPending !== false;
      if (!quizId) {
        return jsonResponse({ ok: false, error: 'Vui lòng chọn bài kiểm tra để chấm tự động.' });
      }

      const answerMap = getQuizAnswerMap(quizId);
      if (Object.keys(answerMap).length === 0) {
        return jsonResponse({ ok: false, error: 'Đề thi này chưa có cột G (DapAnDung) để chấm tự động.' });
      }

      const rootFolder = DriveApp.getFolderById(SUBMISSION_FOLDER_ID);
      const files = [];
      collectJsonFiles(rootFolder, files);

      let gradedCount = 0;
      files.forEach(function (file) {
        try {
          const data = JSON.parse(file.getBlob().getDataAsString('UTF-8'));
          if (String(data.quizId || '') !== quizId) return;
          if (onlyPending && data.status === 'graded') return;

          const total = Number(data.totalQuestions) || (data.answers ? data.answers.length : 0);
          let correct = 0;
          (data.answers || []).forEach(function (ans) {
            const key = answerMap[ans.questionId];
            if (key && String(ans.selectedOptionId || '').toUpperCase() === key) {
              correct++;
            }
          });

          const score = total > 0 ? Math.round((correct / total) * 10 * 100) / 100 : 0;
          data.status = 'graded';
          data.score = score;
          data.maxScore = 10;
          data.teacherNote = data.teacherNote || ('Đúng ' + correct + '/' + total + ' câu');
          data.gradedAt = new Date().toISOString();
          data.gradedBy = teacher.msnv;

          file.setContent(JSON.stringify(data, null, 2));
          gradedCount++;
        } catch (err) {
          // Bỏ qua file lỗi
        }
      });

      return jsonResponse({ ok: true, gradedCount: gradedCount });
    }

    return jsonResponse({ ok: false, error: 'Action không hợp lệ.' });
  } catch (err) {
    return jsonResponse({ ok: false, error: 'Lỗi xử lý: ' + err.message });
  } finally {
    lock.releaseLock();
  }
}
```

### Bước 3: Lưu và Triển khai (Deploy) thành Web App
1. Nhấn **Save (Lưu)** (`Ctrl + S`).
2. Ở góc trên bên phải, nhấn **Deploy (Triển khai)** → **New deployment (Tạo bản triển khai mới)**.
3. Nhấn biểu tượng bánh răng ở mục **Select type** → chọn **Web app (Ứng dụng web)**.
4. Cấu hình bắt buộc:
   - **Description:** `Quiz API v1` (tùy ý).
   - **Execute as (Thực thi dưới dạng):** **`Me` (Tôi)** — *quan trọng để script ghi được vào Drive của bạn*.
   - **Who has access (Ai có quyền truy cập):** **`Anyone` (Bất kỳ ai)** — *để sinh viên truy cập từ GitHub Pages không cần đăng nhập*.
5. Nhấn **Deploy**.

### Bước 4: Cấp quyền truy cập Google Drive & Sheets (chỉ làm 1 lần đầu)
1. Google sẽ hiện cửa sổ **Authorize access (Ủy quyền truy cập)** → Chọn tài khoản Google của bạn.
2. Nếu hiện cảnh báo *"Google hasn't verified this app" (Google chưa xác minh ứng dụng này)*:
   - Nhấn **Advanced (Nâng cao)**.
   - Nhấn **Go to API-Trac-Nghiem-Chuyen-Can (unsafe)**.
   - Nhấn **Allow (Cho phép)** để script được đọc Google Sheet và tạo file trong Google Drive của bạn.
3. Sau khi hoàn tất, copy đường dẫn **Web app URL** (có dạng `https://script.google.com/macros/s/....../exec`) để dán vào file `assets/scripts/config.js`.

### Bước 5: Lưu ý khi cập nhật code Apps Script sau này
- Mỗi khi sửa code trong `Code.gs`, bạn **không** cần tạo URL mới mà vào **Deploy** → **Manage deployments** → nhấn biểu tượng **cây bút (Edit)** → ở mục **Version** chọn **New version** → nhấn **Deploy**. URL cũ vẫn giữ nguyên!
- Còn khi **thêm bài kiểm tra mới**, bạn chỉ cần tạo/nhân bản thêm file Google Sheet trong thư mục Drive **`Bai-Kiem-Tra`** và đặt `pass` mới — **không cần sửa hay deploy lại** cả Apps Script lẫn GitHub Pages.

---

## 6.1. Hướng dẫn triển khai Frontend lên GitHub Pages

> Repo: `git@github.com:longho-lhu/Trac-Nghiem-Chuyen-Can.git` — Trang web sau khi deploy: `https://longho-lhu.github.io/Trac-Nghiem-Chuyen-Can/`

### Bước 1: Cấu hình URL Google Apps Script
1. Hoàn tất **Mục 6** và copy **Web app URL** (dạng `https://script.google.com/macros/s/.../exec`).
2. Mở `assets/scripts/config.js`, gán URL vào hằng `DEFAULT_GAS_WEB_APP_URL`.
3. Lưu file rồi đẩy code lên GitHub:

```bash
git add -A
git commit -m "Cap nhat URL Apps Script"
git push
```

### Bước 2: Bật GitHub Pages
1. Vào repo trên GitHub → **Settings** → **Pages** (menu bên trái).
2. Mục **Build and deployment** → **Source**: chọn **Deploy from a branch**.
3. Mục **Branch**: chọn **`main`**, thư mục **`/ (root)`** → nhấn **Save**.
4. Chờ khoảng 1–2 phút (theo dõi tại tab **Actions**, workflow `pages build and deployment`). Khi xong, trang **Settings → Pages** hiển thị đường dẫn website.

### Bước 3: Kiểm tra sau khi deploy
1. Mở `https://longho-lhu.github.io/Trac-Nghiem-Chuyen-Can/` (nếu cache cũ, nhấn `Ctrl + F5`).
2. Thử lần lượt: **Làm bài** (MSSV + Pass), **Xem kết quả** (MSSV), **Giáo viên chấm bài** (MSNV + mật khẩu).
3. Nếu lỗi, nhấn `F12` → tab **Console/Network** để xem; các lỗi thường gặp:

| Triệu chứng | Nguyên nhân & cách xử lý |
| :--- | :--- |
| Trang 404 | Chưa bật Pages hoặc chọn sai nhánh/thư mục; `index.html` phải nằm ở thư mục gốc repo. |
| Mất giao diện / không chạy JS | Đường dẫn file trong `index.html` phải là đường dẫn tương đối (`assets/...`), không bắt đầu bằng `/`. |
| Lỗi CORS / không gọi được API | Apps Script chưa deploy với **Execute as: Me** và **Who has access: Anyone**; kiểm tra lại URL kết thúc bằng `/exec`. |
| Đã sửa `Code.gs` nhưng không đổi | Phải **Manage deployments → Edit → New version → Deploy** (xem Mục 6, Bước 5). |
| Đã push nhưng web chưa cập nhật | Đợi workflow ở tab **Actions** chạy xong rồi nhấn `Ctrl + F5`. |

### Bước 4 (Tùy chọn): Dùng tên miền riêng
Tại **Settings → Pages → Custom domain**, nhập tên miền, trỏ bản ghi `CNAME` về `longho-lhu.github.io`, rồi bật **Enforce HTTPS**.

> [!NOTE]
> Repo public thì mã nguồn ai cũng xem được. Vì vậy **không** ghi `pass` bài thi hay mật khẩu giáo viên vào code — các thông tin này chỉ nằm trong Google Sheet và được kiểm tra ở Apps Script.

---

## 7. Lộ trình triển khai

- [x] **Bước 1:** Tạo cấu trúc file frontend ([index.html](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/index.html), [custom.css](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/assets/styles/custom.css), [config.js](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/assets/scripts/config.js), [api.js](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/assets/scripts/api.js), [shuffler.js](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/assets/scripts/shuffler.js), [storage.js](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/assets/scripts/storage.js), [ui.js](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/assets/scripts/ui.js), [app.js](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/assets/scripts/app.js)).
- [x] **Bước 2:** Xây dựng giao diện Tailwind CSS cho 4 màn hình (Trang chủ 3 tab, Làm bài, Hoàn thành, Bảng chấm bài Giáo viên).
- [x] **Bước 3:** Kết nối `api.js` với Google Apps Script Web App URL (`getQuiz`, `submitQuiz`, `getStudentResults`, `teacherLogin`, `listSubmissions`, `gradeSubmission`, `autoGradeQuiz`).
- [x] **Bước 4:** Hoàn thiện thuật toán đảo đáp án Fisher-Yates, lưu nháp `localStorage`, bộ đếm thời gian, hàng đợi gửi lại & tải JSON dự phòng khi mất mạng.
- [ ] **Bước 5 (Người dùng thực hiện):** Triển khai Google Apps Script theo Mục 6, dán URL Web App vào `assets/scripts/config.js` và push lên GitHub Pages để kiểm thử thực tế với Google Drive/Sheets.

---

## 8. Quy ước cập nhật tài liệu

Mỗi khi bổ sung chức năng, thay đổi cấu trúc dữ liệu, hoặc chỉnh sửa hành vi ứng dụng, bắt buộc phải thêm một mục mới vào phần **Update** bên dưới theo định dạng:
- **Ngày (YYYY-MM-DD):** Mô tả ngắn gọn nội dung thêm/sửa và danh sách file bị ảnh hưởng.

---

## 9. Update (Nhật ký cập nhật)

- **2026-12-19:** Khởi tạo tài liệu kế hoạch xây dựng ứng dụng kiểm tra trắc nghiệm (`KE-HOACH.md`), chưa triển khai mã nguồn (chờ xác nhận từ người dùng).
- **2026-12-19 (Cập nhật phương án GitHub Pages + Google Apps Script):** Chuyển phương án lưu đề thi từ file JSON cục bộ sang **Google Sheet (mỗi bài 1 file lưu trong 1 thư mục Google Drive)**; chuyển cơ chế nộp bài sang **Google Apps Script** ghi file `.json` kết quả vào thư mục Google Drive để chạy được hoàn toàn trên **GitHub Pages**; bổ sung **Mục 6: Hướng dẫn chi tiết cách tạo, viết `Code.gs` và triển khai Google Apps Script Web App** trong [KE-HOACH.md](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/KE-HOACH.md).
- **2026-12-19 (Bổ sung chức năng Xem kết quả & Giáo viên chấm bài):** Thêm chức năng **sinh viên nhập MSSV xem lại bài làm & điểm số**; thêm chức năng **giáo viên đăng nhập bằng MSSV/Mã GV và mật khẩu từ file Google Sheet `TaiKhoanGiaoVien` trên Drive** để chấm bài (thủ công hoặc chấm tự động theo cột G `DapAnDung`) và cập nhật điểm trực tiếp vào file `.json` bài làm trên Drive (`KE-HOACH.md`, cập nhật kiến trúc, cấu trúc JSON, 4 màn hình UI và `Code.gs`).
- **2026-12-19 (Cập nhật định danh đăng nhập Giáo viên):** Đổi thông tin đăng nhập của giáo viên từ `MSSV / Mã GV` sang **`MSNV`** (`msnv` trong tab `GiaoVien` của `TaiKhoanGiaoVien`, `teacherLogin`, và trường `gradedBy` lưu trong file bài làm) trong [KE-HOACH.md](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/KE-HOACH.md).
- **2026-12-19 (Triển khai hoàn chỉnh mã nguồn Frontend):** Xây dựng toàn bộ giao diện Tailwind CSS và logic JavaScript thuần (`index.html`, `assets/styles/custom.css`, `assets/scripts/config.js`, `assets/scripts/api.js`, `assets/scripts/shuffler.js`, `assets/scripts/storage.js`, `assets/scripts/ui.js`, `assets/scripts/app.js`), hỗ trợ đầy đủ 4 màn hình (Làm bài thi đảo đáp án + lưu nháp + đếm giờ + dự phòng mất mạng, Tra cứu kết quả theo MSSV, Xác nhận nộp bài không lộ đáp án, và Bảng chấm bài Giáo viên bằng MSNV).
- **2026-12-19 (Bổ sung hướng dẫn GitHub Pages):** Thêm **Mục 6.1: Hướng dẫn triển khai Frontend lên GitHub Pages** (cấu hình URL Apps Script, bật Pages, kiểm tra và xử lý lỗi thường gặp) trong [KE-HOACH.md](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/KE-HOACH.md).
- **2026-12-19 (Bổ sung README):** Thêm [README.md](file:///c:/Users/Admin/Desktop/danh-gia-chuyen-can/README.md) hướng dẫn sử dụng ứng dụng cho sinh viên (làm bài, xem kết quả) và giáo viên (tạo đề, quản lý tài khoản, chấm bài), tóm tắt cài đặt/triển khai và câu hỏi thường gặp.
