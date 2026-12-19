/**
 * API Trắc Nghiệm Chuyên Cần — Google Apps Script
 * ------------------------------------------------------------
 * Toàn bộ dữ liệu được lưu trong 1 file Google Sheet duy nhất (database) gồm các tab:
 *   CaiDat, GiaoVien, SinhVien, BaiKiemTra, CauHoi, BaiLam
 *
 * Cách dùng:
 *   1. Tạo 1 file Google Sheet trống, copy Spreadsheet ID dán vào DB_SHEET_ID.
 *   2. Sửa INITIAL_TEACHER (tài khoản giáo viên đầu tiên).
 *   3. Chọn hàm setupDatabase trên thanh công cụ → Run (chạy 1 lần để tạo các tab).
 *   4. Deploy → Web app (Execute as: Me, Who has access: Anyone).
 */

const DB_SHEET_ID = 'DAN_SPREADSHEET_ID_DATABASE_VAO_DAY';

// Tài khoản giáo viên đầu tiên (chỉ được tạo khi tab GiaoVien đang trống). Hãy đổi mật khẩu sau khi đăng nhập.
const INITIAL_TEACHER = { msnv: 'GV001', hoTen: 'Quản trị viên', password: 'DoiMatKhau@2026' };

const TABLES = {
  CaiDat: ['key', 'value', 'moTa'],
  GiaoVien: ['msnv', 'hoTen', 'email', 'salt', 'matKhauHash', 'trangThai', 'ngayTao', 'capNhatLuc'],
  SinhVien: ['mssv', 'hoTen', 'lop', 'salt', 'matKhauHash', 'trangThai', 'ngayTao', 'capNhatLuc'],
  BaiKiemTra: ['id', 'title', 'description', 'pass', 'durationMinutes', 'shuffleQuestions', 'maxScore', 'trangThai', 'ngayTao', 'capNhatLuc'],
  CauHoi: ['quizId', 'id', 'question', 'A', 'B', 'C', 'D', 'DapAnDung'],
  BaiLam: ['submissionId', 'quizId', 'quizTitle', 'mssv', 'hoTen', 'startedAt', 'submittedAt', 'totalQuestions', 'answeredCount', 'status', 'score', 'maxScore', 'teacherNote', 'gradedAt', 'gradedBy', 'answersJson']
};

const DEFAULT_SETTINGS = [
  ['siteTitle', 'Kiểm Tra Trắc Nghiệm', 'Tên ứng dụng hiển thị trên đầu trang'],
  ['siteSubtitle', 'Đánh giá chuyên cần', 'Dòng mô tả ngắn dưới tên ứng dụng'],
  ['announcement', '', 'Thông báo hiển thị cho sinh viên sau khi đăng nhập (để trống nếu không có)'],
  ['defaultDurationMinutes', '15', 'Thời gian làm bài mặc định (phút) khi bài kiểm tra để trống; 0 = không giới hạn'],
  ['defaultMaxScore', '10', 'Thang điểm mặc định'],
  ['defaultShuffleQuestions', 'FALSE', 'Mặc định có đảo thứ tự câu hỏi không (TRUE/FALSE)'],
  ['shuffleOptions', 'TRUE', 'Đảo thứ tự phương án A/B/C/D mỗi lượt làm bài (TRUE/FALSE)'],
  ['allowMultipleSubmissions', 'FALSE', 'Cho phép sinh viên nộp 1 bài nhiều lần (TRUE/FALSE)'],
  ['showResultsToStudents', 'TRUE', 'Cho phép sinh viên xem điểm và nhận xét sau khi chấm (TRUE/FALSE)'],
  ['autoGradeOnSubmit', 'FALSE', 'Tự động chấm ngay khi nộp nếu bài có đáp án (TRUE/FALSE)'],
  ['minPasswordLength', '6', 'Độ dài tối thiểu khi người dùng tự đổi mật khẩu'],
  ['sessionHours', '4', 'Thời gian giữ phiên đăng nhập (giờ, tối đa 6)']
];

const PUBLIC_SETTING_KEYS = ['siteTitle', 'siteSubtitle', 'minPasswordLength'];
const ID_PATTERN = /^[a-zA-Z0-9_.-]+$/;
const OPTION_IDS = ['A', 'B', 'C', 'D'];

/* ============================================================
 * TIỆN ÍCH CHUNG
 * ============================================================ */

function jsonResponse(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

function AppError(message, code) {
  const err = new Error(message);
  err.code = code || 'ERROR';
  return err;
}

function nowIso() {
  return new Date().toISOString();
}

function str(v) {
  return v === null || v === undefined ? '' : String(v).trim();
}

function toBool(v, fallback) {
  const s = str(v).toUpperCase();
  if (s === 'TRUE' || s === '1' || s === 'YES' || s === 'CO') return true;
  if (s === 'FALSE' || s === '0' || s === 'NO' || s === 'KHONG') return false;
  return Boolean(fallback);
}

function toNumber(v, fallback) {
  const s = str(v);
  if (s === '') return fallback;
  const n = Number(s.replace(',', '.'));
  return isNaN(n) ? fallback : n;
}

function sameId(a, b) {
  return str(a).toLowerCase() === str(b).toLowerCase();
}

function sha256Hex(text) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

function newSalt() {
  return Utilities.getUuid().replace(/-/g, '');
}

function hashPassword(password, salt) {
  return sha256Hex(salt + '::' + password);
}

/* ============================================================
 * TRUY CẬP DATABASE (GOOGLE SHEET)
 * ============================================================ */

let _ss = null;
function db() {
  if (!_ss) _ss = SpreadsheetApp.openById(DB_SHEET_ID);
  return _ss;
}

function getSheet(name) {
  const sh = db().getSheetByName(name);
  if (!sh) throw AppError('Thiếu tab "' + name + '" trong database. Hãy chạy hàm setupDatabase() trong Apps Script.');
  return sh;
}

function headerMap(sh) {
  const lastCol = Math.max(sh.getLastColumn(), 1);
  const headers = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(str);
  const map = {};
  headers.forEach(function (h, i) { if (h) map[h] = i; });
  return { map: map, width: lastCol };
}

/** Đọc toàn bộ tab thành mảng object (kèm _row là số dòng thực tế trên Sheet). */
function readTable(name) {
  const sh = getSheet(name);
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return [];
  const hm = headerMap(sh);
  const values = sh.getRange(2, 1, lastRow - 1, hm.width).getValues();
  const rows = [];
  values.forEach(function (r, i) {
    if (r.every(function (c) { return str(c) === ''; })) return;
    const obj = { _row: i + 2 };
    TABLES[name].forEach(function (h) {
      obj[h] = hm.map[h] !== undefined ? r[hm.map[h]] : '';
    });
    rows.push(obj);
  });
  return rows;
}

function toRowArray(name, obj, hm) {
  const arr = new Array(hm.width).fill('');
  TABLES[name].forEach(function (h) {
    if (hm.map[h] !== undefined) {
      const v = obj[h];
      arr[hm.map[h]] = v === null || v === undefined ? '' : String(v);
    }
  });
  return arr;
}

function ensureRows(sh, lastNeededRow) {
  const max = sh.getMaxRows();
  if (lastNeededRow > max) sh.insertRowsAfter(max, lastNeededRow - max);
}

function appendRows(name, objs) {
  if (!objs.length) return;
  const sh = getSheet(name);
  const hm = headerMap(sh);
  const start = sh.getLastRow() + 1;
  ensureRows(sh, start + objs.length - 1);
  const data = objs.map(function (o) { return toRowArray(name, o, hm); });
  sh.getRange(start, 1, data.length, hm.width).setNumberFormat('@').setValues(data);
}

function updateRow(name, obj) {
  const sh = getSheet(name);
  const hm = headerMap(sh);
  sh.getRange(obj._row, 1, 1, hm.width).setNumberFormat('@').setValues([toRowArray(name, obj, hm)]);
}

/** Ghi đè toàn bộ dữ liệu của tab (giữ dòng tiêu đề). Dùng khi cần xóa / thay thế nhiều dòng. */
function rewriteTable(name, objs) {
  const sh = getSheet(name);
  const hm = headerMap(sh);
  const lastRow = sh.getLastRow();
  if (lastRow >= 2) sh.getRange(2, 1, lastRow - 1, hm.width).clearContent();
  if (!objs.length) return;
  ensureRows(sh, objs.length + 1);
  const data = objs.map(function (o) { return toRowArray(name, o, hm); });
  sh.getRange(2, 1, data.length, hm.width).setNumberFormat('@').setValues(data);
}

/* ============================================================
 * CÀI ĐẶT ỨNG DỤNG
 * ============================================================ */

function getSettings() {
  const raw = {};
  DEFAULT_SETTINGS.forEach(function (s) { raw[s[0]] = s[1]; });
  readTable('CaiDat').forEach(function (r) {
    const k = str(r.key);
    if (k) raw[k] = r.value;
  });
  return {
    siteTitle: str(raw.siteTitle) || 'Kiểm Tra Trắc Nghiệm',
    siteSubtitle: str(raw.siteSubtitle),
    announcement: str(raw.announcement),
    defaultDurationMinutes: Math.max(0, toNumber(raw.defaultDurationMinutes, 15)),
    defaultMaxScore: Math.max(1, toNumber(raw.defaultMaxScore, 10)),
    defaultShuffleQuestions: toBool(raw.defaultShuffleQuestions, false),
    shuffleOptions: toBool(raw.shuffleOptions, true),
    allowMultipleSubmissions: toBool(raw.allowMultipleSubmissions, false),
    showResultsToStudents: toBool(raw.showResultsToStudents, true),
    autoGradeOnSubmit: toBool(raw.autoGradeOnSubmit, false),
    minPasswordLength: Math.max(4, toNumber(raw.minPasswordLength, 6)),
    sessionHours: Math.min(6, Math.max(1, toNumber(raw.sessionHours, 4)))
  };
}

function publicSettings() {
  const s = getSettings();
  const out = {};
  PUBLIC_SETTING_KEYS.forEach(function (k) { out[k] = s[k]; });
  return out;
}

function saveSettings(values) {
  const rows = readTable('CaiDat');
  const toAppend = [];
  DEFAULT_SETTINGS.forEach(function (def) {
    const key = def[0];
    if (!Object.prototype.hasOwnProperty.call(values, key)) return;
    let v = values[key];
    if (typeof v === 'boolean') v = v ? 'TRUE' : 'FALSE';
    const existing = rows.find(function (r) { return str(r.key) === key; });
    if (existing) {
      existing.value = str(v);
      if (!str(existing.moTa)) existing.moTa = def[2];
      updateRow('CaiDat', existing);
    } else {
      toAppend.push({ key: key, value: str(v), moTa: def[2] });
    }
  });
  appendRows('CaiDat', toAppend);
}

/* ============================================================
 * TÀI KHOẢN & PHIÊN ĐĂNG NHẬP
 * ============================================================ */

function accountMeta(role) {
  if (role === 'teacher') return { table: 'GiaoVien', idField: 'msnv', label: 'MSNV' };
  if (role === 'student') return { table: 'SinhVien', idField: 'mssv', label: 'MSSV' };
  throw AppError('Loại tài khoản không hợp lệ.');
}

function findAccount(role, id) {
  const meta = accountMeta(role);
  return readTable(meta.table).find(function (r) { return sameId(r[meta.idField], id); }) || null;
}

function publicAccount(role, row) {
  const meta = accountMeta(role);
  const out = {
    id: str(row[meta.idField]),
    hoTen: str(row.hoTen),
    trangThai: str(row.trangThai).toUpperCase() || 'ACTIVE',
    ngayTao: str(row.ngayTao),
    capNhatLuc: str(row.capNhatLuc)
  };
  if (role === 'student') out.lop = str(row.lop);
  if (role === 'teacher') out.email = str(row.email);
  return out;
}

function isActive(row) {
  const s = str(row.trangThai).toUpperCase();
  return s === '' || s === 'ACTIVE';
}

function cache() {
  return CacheService.getScriptCache();
}

function createSession(role, row) {
  const meta = accountMeta(role);
  const settings = getSettings();
  const token = Utilities.getUuid() + '-' + newSalt().slice(0, 12);
  const session = { role: role, id: str(row[meta.idField]), hoTen: str(row.hoTen) };
  const seconds = Math.round(settings.sessionHours * 3600);
  cache().put('sess_' + token, JSON.stringify(session), seconds);
  return { token: token, expiresAt: new Date(Date.now() + seconds * 1000).toISOString() };
}

function getSession(token) {
  const t = str(token);
  if (!t) return null;
  const raw = cache().get('sess_' + t);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}

/** Kiểm tra token + vai trò + tài khoản còn hoạt động. Trả về { session, row }. */
function requireAuth(payload, role) {
  const session = getSession(payload.token);
  if (!session || (role && session.role !== role)) {
    throw AppError('Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.', 'AUTH');
  }
  const row = findAccount(session.role, session.id);
  if (!row || !isActive(row)) {
    cache().remove('sess_' + str(payload.token));
    throw AppError('Tài khoản không còn hoạt động. Vui lòng liên hệ giáo viên.', 'AUTH');
  }
  return { session: session, row: row };
}

function checkLoginThrottle(role, id) {
  const key = 'fail_' + role + '_' + str(id).toLowerCase();
  const count = Number(cache().get(key) || 0);
  if (count >= 5) throw AppError('Bạn đã nhập sai quá 5 lần. Vui lòng thử lại sau 5 phút.');
  return key;
}

function handleLogin(p) {
  const role = p.role === 'teacher' ? 'teacher' : 'student';
  const meta = accountMeta(role);
  const username = str(p.username);
  const password = String(p.password || '');
  if (!username || !password) throw AppError('Vui lòng nhập đầy đủ ' + meta.label + ' và mật khẩu.');

  const throttleKey = checkLoginThrottle(role, username);
  const row = findAccount(role, username);
  if (!row || !str(row.salt) || hashPassword(password, str(row.salt)) !== str(row.matKhauHash)) {
    const count = Number(cache().get(throttleKey) || 0) + 1;
    cache().put(throttleKey, String(count), 300);
    throw AppError('Sai ' + meta.label + ' hoặc mật khẩu.');
  }
  if (!isActive(row)) throw AppError('Tài khoản đang bị khóa. Vui lòng liên hệ giáo viên.');
  cache().remove(throttleKey);

  const sess = createSession(role, row);
  return { token: sess.token, expiresAt: sess.expiresAt, user: Object.assign({ role: role }, publicAccount(role, row)) };
}

function handleLogout(p) {
  if (str(p.token)) cache().remove('sess_' + str(p.token));
  return {};
}

function handleChangePassword(p) {
  const auth = requireAuth(p, null);
  const role = auth.session.role;
  const row = auth.row;
  const oldPassword = String(p.oldPassword || '');
  const newPassword = String(p.newPassword || '');
  const settings = getSettings();

  if (hashPassword(oldPassword, str(row.salt)) !== str(row.matKhauHash)) throw AppError('Mật khẩu hiện tại không đúng.');
  if (newPassword.length < settings.minPasswordLength) throw AppError('Mật khẩu mới phải có ít nhất ' + settings.minPasswordLength + ' ký tự.');
  if (newPassword === oldPassword) throw AppError('Mật khẩu mới phải khác mật khẩu hiện tại.');

  setPassword(row, newPassword);
  updateRow(accountMeta(role).table, row);
  return {};
}

function setPassword(row, password) {
  row.salt = newSalt();
  row.matKhauHash = hashPassword(password, row.salt);
  row.capNhatLuc = nowIso();
}

/* ============================================================
 * BÀI KIỂM TRA & CÂU HỎI
 * ============================================================ */

function findQuiz(quizId) {
  return readTable('BaiKiemTra').find(function (q) { return sameId(q.id, quizId); }) || null;
}

function quizQuestions(quizId, includeKey) {
  return readTable('CauHoi')
    .filter(function (r) { return sameId(r.quizId, quizId) && str(r.question); })
    .map(function (r, idx) {
      const options = [];
      OPTION_IDS.forEach(function (oid) {
        const text = str(r[oid]);
        if (text) options.push({ id: oid, text: text });
      });
      const item = { id: str(r.id) || ('q' + (idx + 1)), question: str(r.question), options: options };
      if (includeKey) item.correctOptionId = str(r.DapAnDung).toUpperCase();
      return item;
    })
    .filter(function (q) { return q.options.length >= 2; });
}

function resolveQuiz(row, settings) {
  const duration = str(row.durationMinutes) === '' ? settings.defaultDurationMinutes : Math.max(0, toNumber(row.durationMinutes, settings.defaultDurationMinutes));
  const shuffle = str(row.shuffleQuestions) === '' ? settings.defaultShuffleQuestions : toBool(row.shuffleQuestions, false);
  const maxScore = str(row.maxScore) === '' ? settings.defaultMaxScore : Math.max(1, toNumber(row.maxScore, settings.defaultMaxScore));
  return {
    id: str(row.id),
    title: str(row.title) || str(row.id),
    description: str(row.description),
    durationMinutes: duration,
    shuffleQuestions: shuffle,
    maxScore: maxScore,
    trangThai: str(row.trangThai).toUpperCase() === 'OPEN' ? 'OPEN' : 'CLOSED'
  };
}

function answerKeyMap(quizId) {
  const map = {};
  quizQuestions(quizId, true).forEach(function (q) {
    if (q.correctOptionId) map[q.id] = q.correctOptionId;
  });
  return map;
}

/* ============================================================
 * BÀI LÀM
 * ============================================================ */

function parseSubmission(row, includeAnswers) {
  const out = {
    submissionId: str(row.submissionId),
    quizId: str(row.quizId),
    quizTitle: str(row.quizTitle),
    mssv: str(row.mssv),
    hoTen: str(row.hoTen),
    startedAt: str(row.startedAt),
    submittedAt: str(row.submittedAt),
    totalQuestions: toNumber(row.totalQuestions, 0),
    answeredCount: toNumber(row.answeredCount, 0),
    status: str(row.status) || 'pending',
    score: str(row.score) === '' ? null : toNumber(row.score, null),
    maxScore: toNumber(row.maxScore, 10),
    teacherNote: str(row.teacherNote),
    gradedAt: str(row.gradedAt) || null,
    gradedBy: str(row.gradedBy) || null
  };
  if (includeAnswers) {
    try { out.answers = JSON.parse(str(row.answersJson) || '[]'); } catch (e) { out.answers = []; }
  }
  return out;
}

function gradeAnswers(answers, keyMap, total, maxScore) {
  let correct = 0;
  answers.forEach(function (a) {
    const key = keyMap[a.questionId];
    if (key && str(a.selectedOptionId).toUpperCase() === key) correct++;
  });
  const score = total > 0 ? Math.round((correct / total) * maxScore * 100) / 100 : 0;
  return { correct: correct, score: score };
}

/* ============================================================
 * API SINH VIÊN
 * ============================================================ */

function handleListOpenQuizzes(p) {
  const auth = requireAuth(p, 'student');
  const settings = getSettings();
  const mssv = auth.session.id;

  const questionCounts = {};
  readTable('CauHoi').forEach(function (r) {
    const k = str(r.quizId).toLowerCase();
    if (str(r.question)) questionCounts[k] = (questionCounts[k] || 0) + 1;
  });
  const submitted = {};
  readTable('BaiLam').forEach(function (r) {
    if (sameId(r.mssv, mssv)) submitted[str(r.quizId).toLowerCase()] = true;
  });

  const quizzes = readTable('BaiKiemTra')
    .map(function (row) { return resolveQuiz(row, settings); })
    .filter(function (q) { return q.trangThai === 'OPEN'; })
    .map(function (q) {
      const key = q.id.toLowerCase();
      const done = Boolean(submitted[key]);
      return {
        id: q.id,
        title: q.title,
        description: q.description,
        durationMinutes: q.durationMinutes,
        questionCount: questionCounts[key] || 0,
        submitted: done,
        canStart: !done || settings.allowMultipleSubmissions
      };
    });

  return { quizzes: quizzes, announcement: settings.announcement, settings: { siteTitle: settings.siteTitle, siteSubtitle: settings.siteSubtitle, showResultsToStudents: settings.showResultsToStudents } };
}

function hasSubmitted(quizId, mssv) {
  return readTable('BaiLam').some(function (r) { return sameId(r.quizId, quizId) && sameId(r.mssv, mssv); });
}

function handleStartQuiz(p) {
  const auth = requireAuth(p, 'student');
  const settings = getSettings();
  const row = findQuiz(p.quizId);
  if (!row) throw AppError('Không tìm thấy bài kiểm tra.');
  const quiz = resolveQuiz(row, settings);
  if (quiz.trangThai !== 'OPEN') throw AppError('Bài kiểm tra này đã đóng.');
  if (str(row.pass) !== str(p.pass)) throw AppError('Pass bài thi không đúng.');
  if (!settings.allowMultipleSubmissions && hasSubmitted(quiz.id, auth.session.id)) {
    throw AppError('Bạn đã nộp bài kiểm tra này rồi.');
  }
  const questions = quizQuestions(quiz.id, false);
  if (!questions.length) throw AppError('Bài kiểm tra này chưa có câu hỏi.');

  return {
    quiz: {
      id: quiz.id,
      title: quiz.title,
      description: quiz.description,
      durationMinutes: quiz.durationMinutes,
      shuffleQuestions: quiz.shuffleQuestions,
      shuffleOptions: settings.shuffleOptions,
      questions: questions
    }
  };
}

function handleSubmitQuiz(p) {
  const auth = requireAuth(p, 'student');
  const settings = getSettings();
  const mssv = auth.session.id;
  const quizRow = findQuiz(p.quizId);
  if (!quizRow) throw AppError('Không tìm thấy bài kiểm tra.');
  const quiz = resolveQuiz(quizRow, settings);

  const submissionId = str(p.submissionId).replace(/[^a-zA-Z0-9_.-]/g, '_') ||
    (quiz.id + '_' + mssv + '_' + Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'yyyyMMdd_HHmmss'));

  const allRows = readTable('BaiLam');
  const existing = allRows.find(function (r) { return str(r.submissionId) === submissionId; });
  if (existing) {
    // Gửi lại cùng một bài (do lỗi mạng trước đó) → coi như đã nộp thành công.
    return { submissionId: submissionId, savedAt: str(existing.submittedAt), duplicated: true };
  }
  if (!settings.allowMultipleSubmissions && allRows.some(function (r) { return sameId(r.quizId, quiz.id) && sameId(r.mssv, mssv); })) {
    throw AppError('Bạn đã nộp bài kiểm tra này rồi.');
  }

  const questions = quizQuestions(quiz.id, true);
  const submittedMap = {};
  (Array.isArray(p.answers) ? p.answers : []).forEach(function (a) {
    if (a && a.questionId) submittedMap[str(a.questionId)] = a;
  });

  const answers = questions.map(function (q) {
    const a = submittedMap[q.id] || {};
    const selectedId = str(a.selectedOptionId).toUpperCase();
    const opt = q.options.find(function (o) { return o.id === selectedId; });
    return {
      questionId: q.id,
      questionText: q.question,
      selectedOptionId: opt ? opt.id : null,
      selectedOptionText: opt ? opt.text : null,
      displayedOrder: Array.isArray(a.displayedOrder) ? a.displayedOrder.slice(0, 6) : q.options.map(function (o) { return o.id; })
    };
  });

  const record = {
    submissionId: submissionId,
    quizId: quiz.id,
    quizTitle: quiz.title,
    mssv: mssv,
    hoTen: str(auth.row.hoTen),
    startedAt: str(p.startedAt),
    submittedAt: nowIso(),
    totalQuestions: answers.length,
    answeredCount: answers.filter(function (a) { return a.selectedOptionId; }).length,
    status: 'pending',
    score: '',
    maxScore: quiz.maxScore,
    teacherNote: '',
    gradedAt: '',
    gradedBy: '',
    answersJson: JSON.stringify(answers)
  };

  if (settings.autoGradeOnSubmit) {
    const keyMap = {};
    questions.forEach(function (q) { if (q.correctOptionId) keyMap[q.id] = q.correctOptionId; });
    if (Object.keys(keyMap).length) {
      const g = gradeAnswers(answers, keyMap, answers.length, quiz.maxScore);
      record.status = 'graded';
      record.score = g.score;
      record.teacherNote = 'Đúng ' + g.correct + '/' + answers.length + ' câu (chấm tự động)';
      record.gradedAt = nowIso();
      record.gradedBy = 'AUTO';
    }
  }

  appendRows('BaiLam', [record]);
  return { submissionId: submissionId, savedAt: record.submittedAt };
}

function handleMyResults(p) {
  const auth = requireAuth(p, 'student');
  const settings = getSettings();
  const results = readTable('BaiLam')
    .filter(function (r) { return sameId(r.mssv, auth.session.id); })
    .map(function (r) {
      const s = parseSubmission(r, true);
      if (!settings.showResultsToStudents) {
        s.status = 'hidden';
        s.score = null;
        s.teacherNote = '';
      }
      return s;
    })
    .sort(function (a, b) { return b.submittedAt.localeCompare(a.submittedAt); });
  return { results: results, showResultsToStudents: settings.showResultsToStudents };
}

/* ============================================================
 * API GIÁO VIÊN
 * ============================================================ */

function handleGetSettings(p) {
  requireAuth(p, 'teacher');
  return { settings: getSettings() };
}

function handleSaveSettings(p) {
  requireAuth(p, 'teacher');
  saveSettings(p.settings || {});
  return { settings: getSettings() };
}

function handleListQuizzes(p) {
  requireAuth(p, 'teacher');
  const settings = getSettings();
  const qStats = {};
  readTable('CauHoi').forEach(function (r) {
    const k = str(r.quizId).toLowerCase();
    if (!str(r.question)) return;
    qStats[k] = qStats[k] || { count: 0, keys: 0 };
    qStats[k].count++;
    if (str(r.DapAnDung)) qStats[k].keys++;
  });
  const sStats = {};
  readTable('BaiLam').forEach(function (r) {
    const k = str(r.quizId).toLowerCase();
    sStats[k] = sStats[k] || { total: 0, pending: 0 };
    sStats[k].total++;
    if (str(r.status) !== 'graded') sStats[k].pending++;
  });

  const quizzes = readTable('BaiKiemTra').map(function (row) {
    const q = resolveQuiz(row, settings);
    const k = q.id.toLowerCase();
    return Object.assign(q, {
      pass: str(row.pass),
      rawDurationMinutes: str(row.durationMinutes),
      rawShuffleQuestions: str(row.shuffleQuestions),
      rawMaxScore: str(row.maxScore),
      questionCount: qStats[k] ? qStats[k].count : 0,
      hasAnswerKey: Boolean(qStats[k] && qStats[k].keys > 0),
      submissionCount: sStats[k] ? sStats[k].total : 0,
      pendingCount: sStats[k] ? sStats[k].pending : 0,
      ngayTao: str(row.ngayTao),
      capNhatLuc: str(row.capNhatLuc)
    });
  });
  return { quizzes: quizzes };
}

function handleGetQuizDetail(p) {
  requireAuth(p, 'teacher');
  const row = findQuiz(p.quizId);
  if (!row) throw AppError('Không tìm thấy bài kiểm tra.');
  return {
    quiz: {
      id: str(row.id),
      title: str(row.title),
      description: str(row.description),
      pass: str(row.pass),
      durationMinutes: str(row.durationMinutes),
      shuffleQuestions: str(row.shuffleQuestions),
      maxScore: str(row.maxScore),
      trangThai: str(row.trangThai).toUpperCase() === 'OPEN' ? 'OPEN' : 'CLOSED'
    },
    questions: quizQuestions(str(row.id), true)
  };
}

function handleSaveQuiz(p) {
  requireAuth(p, 'teacher');
  const q = p.quiz || {};
  const isNew = !str(p.originalId);
  const id = isNew ? str(q.id) : str(p.originalId);

  if (!id || !ID_PATTERN.test(id)) throw AppError('Mã bài kiểm tra chỉ gồm chữ không dấu, số, dấu gạch ngang/gạch dưới/chấm.');
  if (!str(q.title)) throw AppError('Vui lòng nhập tên bài kiểm tra.');
  if (!str(q.pass)) throw AppError('Vui lòng nhập Pass bài thi.');

  const all = readTable('BaiKiemTra');
  const existing = all.find(function (r) { return sameId(r.id, id); });
  if (isNew && existing) throw AppError('Mã bài kiểm tra "' + id + '" đã tồn tại.');
  if (!isNew && !existing) throw AppError('Không tìm thấy bài kiểm tra cần sửa.');
  const passConflict = all.find(function (r) { return !sameId(r.id, id) && str(r.pass) === str(q.pass); });
  if (passConflict) throw AppError('Pass này đang được dùng cho bài "' + str(passConflict.id) + '". Vui lòng chọn Pass khác.');

  const record = existing || { ngayTao: nowIso() };
  record.id = id;
  record.title = str(q.title);
  record.description = str(q.description);
  record.pass = str(q.pass);
  record.durationMinutes = str(q.durationMinutes);
  record.shuffleQuestions = str(q.shuffleQuestions).toUpperCase();
  record.maxScore = str(q.maxScore);
  record.trangThai = str(q.trangThai).toUpperCase() === 'OPEN' ? 'OPEN' : 'CLOSED';
  record.capNhatLuc = nowIso();

  if (existing) updateRow('BaiKiemTra', record);
  else appendRows('BaiKiemTra', [record]);

  if (Array.isArray(p.questions)) {
    const seen = {};
    const newQuestions = [];
    p.questions.forEach(function (item, idx) {
      const question = str(item.question);
      if (!question) return;
      let qid = str(item.id) || ('q' + (idx + 1));
      if (seen[qid]) throw AppError('Mã câu hỏi "' + qid + '" bị trùng.');
      seen[qid] = true;
      const optCount = OPTION_IDS.filter(function (o) { return str(item[o]); }).length;
      if (optCount < 2) throw AppError('Câu "' + qid + '" cần ít nhất 2 phương án.');
      const key = str(item.DapAnDung).toUpperCase();
      if (key && OPTION_IDS.indexOf(key) === -1) throw AppError('Đáp án đúng của câu "' + qid + '" phải là A, B, C hoặc D.');
      newQuestions.push({ quizId: id, id: qid, question: question, A: str(item.A), B: str(item.B), C: str(item.C), D: str(item.D), DapAnDung: key });
    });
    const others = readTable('CauHoi').filter(function (r) { return !sameId(r.quizId, id); });
    rewriteTable('CauHoi', others.concat(newQuestions));
  }
  return { id: id };
}

function handleSetQuizStatus(p) {
  requireAuth(p, 'teacher');
  const row = findQuiz(p.quizId);
  if (!row) throw AppError('Không tìm thấy bài kiểm tra.');
  row.trangThai = str(p.trangThai).toUpperCase() === 'OPEN' ? 'OPEN' : 'CLOSED';
  row.capNhatLuc = nowIso();
  updateRow('BaiKiemTra', row);
  return { trangThai: row.trangThai };
}

function handleDeleteQuiz(p) {
  requireAuth(p, 'teacher');
  const id = str(p.quizId);
  const quizzes = readTable('BaiKiemTra');
  if (!quizzes.some(function (r) { return sameId(r.id, id); })) throw AppError('Không tìm thấy bài kiểm tra.');
  rewriteTable('BaiKiemTra', quizzes.filter(function (r) { return !sameId(r.id, id); }));
  rewriteTable('CauHoi', readTable('CauHoi').filter(function (r) { return !sameId(r.quizId, id); }));
  if (p.deleteSubmissions) {
    rewriteTable('BaiLam', readTable('BaiLam').filter(function (r) { return !sameId(r.quizId, id); }));
  }
  return {};
}

function handleListSubmissions(p) {
  requireAuth(p, 'teacher');
  const quizFilter = str(p.quizId);
  const keyCache = {};
  const submissions = readTable('BaiLam')
    .filter(function (r) { return !quizFilter || sameId(r.quizId, quizFilter); })
    .map(function (r) {
      const s = parseSubmission(r, true);
      const k = s.quizId.toLowerCase();
      if (!keyCache[k]) keyCache[k] = answerKeyMap(s.quizId);
      s.answerKeyMap = keyCache[k];
      return s;
    })
    .sort(function (a, b) { return b.submittedAt.localeCompare(a.submittedAt); });
  return { submissions: submissions };
}

function handleGradeSubmission(p) {
  const auth = requireAuth(p, 'teacher');
  const score = Number(p.score);
  if (isNaN(score) || score < 0) throw AppError('Điểm số không hợp lệ.');
  const row = readTable('BaiLam').find(function (r) { return str(r.submissionId) === str(p.submissionId); });
  if (!row) throw AppError('Không tìm thấy bài làm.');
  row.status = 'graded';
  row.score = score;
  row.maxScore = Number(p.maxScore) || toNumber(row.maxScore, 10);
  row.teacherNote = str(p.teacherNote);
  row.gradedAt = nowIso();
  row.gradedBy = auth.session.id;
  updateRow('BaiLam', row);
  return { gradedAt: row.gradedAt, gradedBy: row.gradedBy };
}

function handleAutoGradeQuiz(p) {
  const auth = requireAuth(p, 'teacher');
  const quizId = str(p.quizId);
  if (!quizId) throw AppError('Vui lòng chọn bài kiểm tra để chấm tự động.');
  const keyMap = answerKeyMap(quizId);
  if (!Object.keys(keyMap).length) throw AppError('Bài kiểm tra này chưa có đáp án đúng (cột DapAnDung).');
  const onlyPending = p.onlyPending !== false;

  const rows = readTable('BaiLam');
  let count = 0;
  rows.forEach(function (row) {
    if (!sameId(row.quizId, quizId)) return;
    if (onlyPending && str(row.status) === 'graded') return;
    let answers = [];
    try { answers = JSON.parse(str(row.answersJson) || '[]'); } catch (e) { return; }
    const total = toNumber(row.totalQuestions, answers.length) || answers.length;
    const maxScore = toNumber(row.maxScore, 10);
    const g = gradeAnswers(answers, keyMap, total, maxScore);
    row.status = 'graded';
    row.score = g.score;
    row.teacherNote = str(row.teacherNote) || ('Đúng ' + g.correct + '/' + total + ' câu');
    row.gradedAt = nowIso();
    row.gradedBy = auth.session.id;
    count++;
  });
  if (count) rewriteTable('BaiLam', rows);
  return { gradedCount: count };
}

function handleDeleteSubmission(p) {
  requireAuth(p, 'teacher');
  const rows = readTable('BaiLam');
  const remain = rows.filter(function (r) { return str(r.submissionId) !== str(p.submissionId); });
  if (remain.length === rows.length) throw AppError('Không tìm thấy bài làm.');
  rewriteTable('BaiLam', remain);
  return {};
}

function handleListAccounts(p) {
  requireAuth(p, 'teacher');
  const role = p.role === 'teacher' ? 'teacher' : 'student';
  const accounts = readTable(accountMeta(role).table).map(function (r) { return publicAccount(role, r); });
  return { accounts: accounts };
}

function handleAddAccounts(p) {
  requireAuth(p, 'teacher');
  const role = p.role === 'teacher' ? 'teacher' : 'student';
  const meta = accountMeta(role);
  const existing = readTable(meta.table);
  const seen = {};
  existing.forEach(function (r) { seen[str(r[meta.idField]).toLowerCase()] = true; });

  const toAdd = [];
  const skipped = [];
  (Array.isArray(p.accounts) ? p.accounts : []).forEach(function (a) {
    const id = str(a.id);
    if (!id) return;
    if (!ID_PATTERN.test(id)) { skipped.push({ id: id, reason: meta.label + ' chứa ký tự không hợp lệ' }); return; }
    if (seen[id.toLowerCase()]) { skipped.push({ id: id, reason: 'Đã tồn tại' }); return; }
    const password = String(a.password || '').trim() || id;
    const row = { hoTen: str(a.hoTen), trangThai: 'ACTIVE', ngayTao: nowIso() };
    row[meta.idField] = id;
    if (role === 'student') row.lop = str(a.lop);
    if (role === 'teacher') row.email = str(a.email);
    setPassword(row, password);
    toAdd.push(row);
    seen[id.toLowerCase()] = true;
  });

  appendRows(meta.table, toAdd);
  return { added: toAdd.length, skipped: skipped };
}

function handleUpdateAccount(p) {
  const auth = requireAuth(p, 'teacher');
  const role = p.role === 'teacher' ? 'teacher' : 'student';
  const row = findAccount(role, p.id);
  if (!row) throw AppError('Không tìm thấy tài khoản.');
  const isSelf = role === 'teacher' && sameId(p.id, auth.session.id);

  if (p.hoTen !== undefined) row.hoTen = str(p.hoTen);
  if (role === 'student' && p.lop !== undefined) row.lop = str(p.lop);
  if (role === 'teacher' && p.email !== undefined) row.email = str(p.email);
  if (p.trangThai !== undefined) {
    const status = str(p.trangThai).toUpperCase() === 'LOCKED' ? 'LOCKED' : 'ACTIVE';
    if (isSelf && status === 'LOCKED') throw AppError('Bạn không thể tự khóa tài khoản của mình.');
    row.trangThai = status;
  }
  row.capNhatLuc = nowIso();
  updateRow(accountMeta(role).table, row);
  return { account: publicAccount(role, row) };
}

function handleResetPassword(p) {
  requireAuth(p, 'teacher');
  const role = p.role === 'teacher' ? 'teacher' : 'student';
  const row = findAccount(role, p.id);
  if (!row) throw AppError('Không tìm thấy tài khoản.');
  const password = String(p.newPassword || '').trim() || str(row[accountMeta(role).idField]);
  setPassword(row, password);
  updateRow(accountMeta(role).table, row);
  return {};
}

function handleDeleteAccount(p) {
  const auth = requireAuth(p, 'teacher');
  const role = p.role === 'teacher' ? 'teacher' : 'student';
  const meta = accountMeta(role);
  if (role === 'teacher' && sameId(p.id, auth.session.id)) throw AppError('Bạn không thể tự xóa tài khoản của mình.');
  const rows = readTable(meta.table);
  const remain = rows.filter(function (r) { return !sameId(r[meta.idField], p.id); });
  if (remain.length === rows.length) throw AppError('Không tìm thấy tài khoản.');
  rewriteTable(meta.table, remain);
  return {};
}

/* ============================================================
 * ĐỊNH TUYẾN API
 * ============================================================ */

// write = true: cần LockService để tránh ghi đè dữ liệu khi nhiều người gửi cùng lúc.
const HANDLERS = {
  login: { fn: handleLogin },
  logout: { fn: handleLogout },
  changePassword: { fn: handleChangePassword, write: true },

  listOpenQuizzes: { fn: handleListOpenQuizzes },
  startQuiz: { fn: handleStartQuiz },
  submitQuiz: { fn: handleSubmitQuiz, write: true },
  myResults: { fn: handleMyResults },

  getSettings: { fn: handleGetSettings },
  saveSettings: { fn: handleSaveSettings, write: true },
  listQuizzes: { fn: handleListQuizzes },
  getQuizDetail: { fn: handleGetQuizDetail },
  saveQuiz: { fn: handleSaveQuiz, write: true },
  setQuizStatus: { fn: handleSetQuizStatus, write: true },
  deleteQuiz: { fn: handleDeleteQuiz, write: true },
  listSubmissions: { fn: handleListSubmissions },
  gradeSubmission: { fn: handleGradeSubmission, write: true },
  autoGradeQuiz: { fn: handleAutoGradeQuiz, write: true },
  deleteSubmission: { fn: handleDeleteSubmission, write: true },
  listAccounts: { fn: handleListAccounts },
  addAccounts: { fn: handleAddAccounts, write: true },
  updateAccount: { fn: handleUpdateAccount, write: true },
  resetPassword: { fn: handleResetPassword, write: true },
  deleteAccount: { fn: handleDeleteAccount, write: true }
};

/** GET chỉ dùng để lấy cài đặt công khai (tên ứng dụng...) cho trang đăng nhập. */
function doGet(e) {
  try {
    return jsonResponse({ ok: true, settings: publicSettings() });
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message, code: err.code || 'ERROR' });
  }
}

/** POST (Content-Type: text/plain) với thân JSON { action, token, ... }. */
function doPost(e) {
  let lock = null;
  try {
    if (!e || !e.postData || !e.postData.contents) throw AppError('Không nhận được dữ liệu gửi lên.');
    const payload = JSON.parse(e.postData.contents);
    const handler = HANDLERS[str(payload.action)];
    if (!handler) throw AppError('Action không hợp lệ.');

    if (handler.write) {
      lock = LockService.getScriptLock();
      if (!lock.tryLock(30000)) throw AppError('Hệ thống đang bận, vui lòng thử lại sau ít giây.', 'BUSY');
    }
    const result = handler.fn(payload) || {};
    return jsonResponse(Object.assign({ ok: true }, result));
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message || String(err), code: err.code || 'ERROR' });
  } finally {
    if (lock) lock.releaseLock();
  }
}

/* ============================================================
 * KHỞI TẠO DATABASE — chạy thủ công 1 lần trong trình soạn thảo Apps Script
 * ============================================================ */

function setupDatabase() {
  const ss = db();

  Object.keys(TABLES).forEach(function (name) {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    const headers = TABLES[name];

    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    } else {
      // Bổ sung các cột còn thiếu vào cuối (giữ nguyên dữ liệu cũ)
      const hm = headerMap(sh);
      let col = hm.width;
      headers.forEach(function (h) {
        if (hm.map[h] === undefined) {
          col++;
          sh.getRange(1, col).setValue(h);
        }
      });
    }
    const width = sh.getLastColumn();
    sh.getRange(1, 1, 1, width).setFontWeight('bold').setBackground('#e0e7ff');
    sh.setFrozenRows(1);
    // Định dạng văn bản thuần để giữ nguyên MSSV có số 0 đầu, Pass, TRUE/FALSE...
    sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).setNumberFormat('@');
  });

  // Cài đặt mặc định (chỉ thêm các key còn thiếu)
  const settingRows = readTable('CaiDat');
  const missing = DEFAULT_SETTINGS
    .filter(function (d) { return !settingRows.some(function (r) { return str(r.key) === d[0]; }); })
    .map(function (d) { return { key: d[0], value: d[1], moTa: d[2] }; });
  appendRows('CaiDat', missing);

  // Tài khoản giáo viên đầu tiên
  if (!readTable('GiaoVien').length) {
    const t = { msnv: INITIAL_TEACHER.msnv, hoTen: INITIAL_TEACHER.hoTen, email: '', trangThai: 'ACTIVE', ngayTao: nowIso() };
    setPassword(t, INITIAL_TEACHER.password);
    appendRows('GiaoVien', [t]);
  }

  // Bài kiểm tra mẫu (trạng thái CLOSED)
  if (!readTable('BaiKiemTra').length) {
    appendRows('BaiKiemTra', [{ id: 'mau-01', title: 'Bài kiểm tra mẫu', description: 'Kiến thức HTML & CSS cơ bản', pass: 'MAU01@2026', durationMinutes: '', shuffleQuestions: '', maxScore: '', trangThai: 'CLOSED', ngayTao: nowIso(), capNhatLuc: nowIso() }]);
    appendRows('CauHoi', [
      { quizId: 'mau-01', id: 'q1', question: 'Thẻ nào tạo tiêu đề lớn nhất?', A: '<h1>', B: '<head>', C: '<title>', D: '<header>', DapAnDung: 'A' },
      { quizId: 'mau-01', id: 'q2', question: 'CSS viết tắt của từ nào?', A: 'Cascading Style Sheets', B: 'Color Style System', C: 'Creative Style Sheet', D: 'Computer Style Sheet', DapAnDung: 'A' }
    ]);
  }

  // Xóa trang tính mặc định nếu còn trống
  ss.getSheets().forEach(function (sh) {
    if (!TABLES[sh.getName()] && sh.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(sh);
  });

  Logger.log('Đã khởi tạo database. Đăng nhập giáo viên: ' + INITIAL_TEACHER.msnv + ' / ' + INITIAL_TEACHER.password);
}

/** Tiện ích khẩn cấp: đặt lại mật khẩu giáo viên từ trình soạn thảo (sửa tham số rồi Run). */
function resetTeacherPasswordManually() {
  const msnv = 'GV001';
  const newPassword = 'DoiMatKhau@2026';
  const row = findAccount('teacher', msnv);
  if (!row) throw new Error('Không tìm thấy giáo viên ' + msnv);
  setPassword(row, newPassword);
  row.trangThai = 'ACTIVE';
  updateRow('GiaoVien', row);
  Logger.log('Đã đặt lại mật khẩu cho ' + msnv);
}
