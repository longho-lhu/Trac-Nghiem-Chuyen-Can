const DRAFT_PREFIX = 'quiz_draft_v2_';
const PENDING_SUBMISSIONS_KEY = 'quiz_pending_submissions_v2';
const SESSION_PREFIX = 'quiz_session_v2_';
const SETTINGS_CACHE_KEY = 'quiz_public_settings_v2';

function readJson(storage, key, fallback = null) {
  try {
    const raw = storage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(storage, key, value) {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Bỏ qua nếu trình duyệt chặn storage hoặc vượt giới hạn
  }
}

function removeKey(storage, key) {
  try {
    storage.removeItem(key);
  } catch {
    // Bỏ qua
  }
}

/* ---------- Phiên đăng nhập (sessionStorage: tự xóa khi đóng tab) ---------- */

export function saveSession(role, session) {
  writeJson(sessionStorage, SESSION_PREFIX + role, session);
}

export function loadSession(role) {
  const session = readJson(sessionStorage, SESSION_PREFIX + role);
  if (!session?.token) return null;
  if (session.expiresAt && new Date(session.expiresAt).getTime() < Date.now()) {
    removeKey(sessionStorage, SESSION_PREFIX + role);
    return null;
  }
  return session;
}

export function clearSession(role) {
  removeKey(sessionStorage, SESSION_PREFIX + role);
}

/* ---------- Cài đặt công khai (cache để hiển thị nhanh tên ứng dụng) ---------- */

export function saveCachedSettings(settings) {
  writeJson(localStorage, SETTINGS_CACHE_KEY, settings);
}

export function loadCachedSettings() {
  return readJson(localStorage, SETTINGS_CACHE_KEY);
}

/* ---------- Nháp bài làm ---------- */

function buildDraftKey(quizId, mssv) {
  return `${DRAFT_PREFIX}${String(quizId || '').trim().toLowerCase()}_${String(mssv || '').trim().toLowerCase()}`;
}

export function saveDraft(draft) {
  if (!draft?.quizId || !draft?.mssv) return;
  writeJson(localStorage, buildDraftKey(draft.quizId, draft.mssv), draft);
}

export function loadDraft(quizId, mssv) {
  if (!quizId || !mssv) return null;
  return readJson(localStorage, buildDraftKey(quizId, mssv));
}

export function clearDraft(quizId, mssv) {
  if (!quizId || !mssv) return;
  removeKey(localStorage, buildDraftKey(quizId, mssv));
}

/* ---------- Hàng đợi bài nộp bị lỗi mạng ---------- */

export function getPendingSubmissions() {
  return readJson(localStorage, PENDING_SUBMISSIONS_KEY, []);
}

export function savePendingSubmission(payload) {
  const list = getPendingSubmissions().filter((item) => item.payload.submissionId !== payload.submissionId);
  list.unshift({ payload });
  writeJson(localStorage, PENDING_SUBMISSIONS_KEY, list.slice(0, 10));
}

export function removePendingSubmission(submissionId) {
  const list = getPendingSubmissions().filter((item) => item.payload.submissionId !== submissionId);
  writeJson(localStorage, PENDING_SUBMISSIONS_KEY, list);
}
