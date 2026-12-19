const DRAFT_PREFIX = 'quiz_draft_v1_';
const PENDING_SUBMISSIONS_KEY = 'quiz_pending_submissions_v1';
const TEACHER_SESSION_KEY = 'quiz_teacher_session_v1';

function buildDraftKey(quizId, mssv) {
  const safeQuiz = String(quizId || '').trim().toLowerCase();
  const safeMssv = String(mssv || '').trim().toLowerCase();
  return `${DRAFT_PREFIX}${safeQuiz}_${safeMssv}`;
}

/**
 * Lưu nháp bài làm vào localStorage để sinh viên không mất bài khi lỡ tải lại trang.
 */
export function saveDraft(draft) {
  if (!draft?.quizId || !draft?.mssv) return;
  try {
    localStorage.setItem(buildDraftKey(draft.quizId, draft.mssv), JSON.stringify(draft));
  } catch {
    // Bỏ qua nếu vượt giới hạn storage
  }
}

export function loadDraft(quizId, mssv) {
  if (!quizId || !mssv) return null;
  try {
    const raw = localStorage.getItem(buildDraftKey(quizId, mssv));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearDraft(quizId, mssv) {
  if (!quizId || !mssv) return;
  try {
    localStorage.removeItem(buildDraftKey(quizId, mssv));
  } catch {
    // Bỏ qua
  }
}

/**
 * Lưu hàng đợi bài nộp bị lỗi mạng để cho phép gửi lại hoặc tải file dự phòng.
 */
export function savePendingSubmission(payload) {
  try {
    const list = getPendingSubmissions();
    const id = `${payload.quizId}_${payload.mssv}_${payload.submittedAt}`;
    const filtered = list.filter((item) => item.localId !== id);
    filtered.unshift({ localId: id, payload });
    localStorage.setItem(PENDING_SUBMISSIONS_KEY, JSON.stringify(filtered.slice(0, 10)));
    return id;
  } catch {
    return null;
  }
}

export function getPendingSubmissions() {
  try {
    const raw = localStorage.getItem(PENDING_SUBMISSIONS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function removePendingSubmission(localId) {
  if (!localId) return;
  try {
    const list = getPendingSubmissions().filter((item) => item.localId !== localId);
    localStorage.setItem(PENDING_SUBMISSIONS_KEY, JSON.stringify(list));
  } catch {
    // Bỏ qua
  }
}

/**
 * Lưu phiên đăng nhập giáo viên tạm thời trong sessionStorage (tự xóa khi đóng tab).
 */
export function saveTeacherSession(session) {
  try {
    sessionStorage.setItem(TEACHER_SESSION_KEY, JSON.stringify(session));
  } catch {
    // Bỏ qua
  }
}

export function loadTeacherSession() {
  try {
    const raw = sessionStorage.getItem(TEACHER_SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearTeacherSession() {
  try {
    sessionStorage.removeItem(TEACHER_SESSION_KEY);
  } catch {
    // Bỏ qua
  }
}
