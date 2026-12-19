import { isGasConfigured } from './config.js';
import { callApi } from './api.js';
import { prepareQuizSession } from './shuffler.js';
import {
  clearDraft,
  clearSession,
  getPendingSubmissions,
  loadDraft,
  loadSession,
  removePendingSubmission,
  saveDraft,
  savePendingSubmission,
  saveSession
} from './storage.js';
import {
  $,
  applySiteSettings,
  bindPasswordToggles,
  closeModal,
  downloadTextFile,
  escapeHtml,
  formatDateTime,
  formatDurationSeconds,
  loadSiteSettings,
  openModal,
  setActiveTab,
  setButtonLoading,
  setupChangePasswordModal,
  showBoxError,
  showScreen,
  showToast
} from './common.js';

const SCREENS = ['login', 'dashboard', 'exam', 'result'];
const DISPLAY_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

const state = {
  session: null,
  publicSettings: {},
  quizzes: [],
  results: [],
  pendingQuizForPass: null,
  activeExam: null,
  timerId: null,
  isSubmitting: false,
  lastFailedPayload: null
};

/* ---------- Phiên đăng nhập ---------- */

function handleAuthExpired(err) {
  stopExamTimer();
  state.activeExam = null;
  state.session = null;
  clearSession('student');
  updateHeaderUser();
  showScreen(SCREENS, 'login');
  showToast(err?.message || 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', 'warning');
}

function updateHeaderUser() {
  const userBox = $('student-header-user');
  const teacherLink = $('link-teacher-portal');
  if (state.session?.user) {
    const u = state.session.user;
    $('header-student-name').textContent = u.hoTen || u.id;
    $('header-student-meta').textContent = u.lop ? `${u.id} • ${u.lop}` : u.id;
    userBox?.classList.remove('hidden');
    userBox?.classList.add('flex');
    teacherLink?.classList.add('hidden');
  } else {
    userBox?.classList.add('hidden');
    userBox?.classList.remove('flex');
    teacherLink?.classList.remove('hidden');
  }
}

async function enterDashboard(session) {
  state.session = session;
  saveSession('student', session);
  updateHeaderUser();
  refreshPendingBanner();
  showScreen(SCREENS, 'dashboard');
  setActiveTab('student', 'quizzes');
  await refreshDashboardData();
}

async function logoutStudent() {
  const token = state.session?.token;
  stopExamTimer();
  state.activeExam = null;
  state.session = null;
  clearSession('student');
  updateHeaderUser();
  showScreen(SCREENS, 'login');
  if (token) {
    callApi('logout', { token }).catch(() => {});
  }
  showToast('Đã đăng xuất.', 'info');
}

/* ---------- Bảng điều khiển Sinh viên ---------- */

function refreshPendingBanner() {
  const banner = $('pending-retry-banner');
  const desc = $('pending-retry-desc');
  if (!banner || !desc) return;
  const list = getPendingSubmissions();
  if (!list.length) {
    banner.classList.add('hidden');
    return;
  }
  const latest = list[0].payload;
  desc.textContent = `Còn ${list.length} bài chưa gửi (gần nhất: ${latest.quizTitle || latest.quizId}).`;
  banner.classList.remove('hidden');
}

async function refreshDashboardData() {
  if (!state.session?.token) return;
  const btn = $('btn-student-refresh');
  setButtonLoading(btn, true, 'Đang tải...');
  try {
    const [quizRes, resultRes] = await Promise.all([
      callApi('listOpenQuizzes', { token: state.session.token }),
      callApi('myResults', { token: state.session.token })
    ]);

    state.quizzes = quizRes.quizzes || [];
    state.results = resultRes.results || [];

    if (quizRes.settings) {
      applySiteSettings(quizRes.settings, 'Cổng Sinh Viên');
    }

    const annBox = $('student-announcement');
    const annText = $('student-announcement-text');
    if (quizRes.announcement) {
      annText.textContent = quizRes.announcement;
      annBox?.classList.remove('hidden');
    } else {
      annBox?.classList.add('hidden');
    }

    renderOpenQuizzes();
    renderStudentResults();
  } catch (err) {
    if (err.code === 'AUTH') handleAuthExpired(err);
    else showToast(err.message, 'error');
  } finally {
    setButtonLoading(btn, false);
  }
}

function renderOpenQuizzes() {
  const container = $('open-quizzes-list');
  if (!container) return;

  if (!state.quizzes.length) {
    container.innerHTML = `
      <div class="md:col-span-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-500">
        Hiện chưa có bài kiểm tra nào đang mở. Hãy bấm <strong>Tải lại</strong> khi giảng viên mở bài.
      </div>
    `;
    return;
  }

  container.innerHTML = state.quizzes
    .map((q, idx) => {
      const durationText = q.durationMinutes > 0 ? `${q.durationMinutes} phút` : 'Không giới hạn';
      const statusBadge = q.submitted
        ? '<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">Đã nộp</span>'
        : '<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-100 text-indigo-800">Đang mở</span>';

      const actionBtn = q.canStart
        ? `<button type="button" data-start-quiz-index="${idx}" class="btn btn-primary btn-sm">
             ${q.submitted ? 'Làm lại bài' : 'Vào làm bài'}
           </button>`
        : `<span class="text-xs font-medium text-slate-400">Đã hoàn thành</span>`;

      return `
        <article class="rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4 hover:border-indigo-300 transition bg-white">
          <div class="space-y-2">
            <div class="flex items-start justify-between gap-2">
              <h3 class="font-bold text-slate-900 text-base leading-snug">${escapeHtml(q.title)}</h3>
              ${statusBadge}
            </div>
            ${q.description ? `<p class="text-xs sm:text-sm text-slate-600">${escapeHtml(q.description)}</p>` : ''}
            <div class="flex flex-wrap items-center gap-3 pt-1 text-xs text-slate-500">
              <span>• ${q.questionCount} câu hỏi</span>
              <span>• Thời gian: <strong>${escapeHtml(durationText)}</strong></span>
            </div>
          </div>
          <div class="flex items-center justify-between pt-3 border-t border-slate-100">
            <span class="text-[11px] font-mono text-slate-400">${escapeHtml(q.id)}</span>
            ${actionBtn}
          </div>
        </article>
      `;
    })
    .join('');

  container.querySelectorAll('button[data-start-quiz-index]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const quiz = state.quizzes[Number(btn.dataset.startQuizIndex)];
      if (!quiz) return;
      state.pendingQuizForPass = quiz;
      $('modal-pass-title').textContent = quiz.title;
      $('modal-pass-desc').textContent = `Mã bài: ${quiz.id} • ${quiz.questionCount} câu • ${quiz.durationMinutes > 0 ? quiz.durationMinutes + ' phút' : 'Không giới hạn'}`;
      $('input-quiz-pass').value = '';
      showBoxError('quiz-pass-error', '');
      openModal('modal-quiz-pass');
      $('input-quiz-pass').focus();
    });
  });
}

function renderStudentResults() {
  const container = $('student-results-list');
  if (!container) return;

  if (!state.results.length) {
    container.innerHTML = `
      <div class="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-500">
        Bạn chưa nộp bài kiểm tra nào.
      </div>
    `;
    return;
  }

  container.innerHTML = state.results
    .map((item, idx) => {
      let badge;
      if (item.status === 'hidden') {
        badge = '<span class="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-600">Điểm đang được ẩn</span>';
      } else if (item.status === 'graded' && item.score !== null) {
        badge = `<span class="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">Điểm: ${escapeHtml(item.score)} / ${escapeHtml(item.maxScore || 10)}</span>`;
      } else {
        badge = '<span class="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">Chờ giáo viên chấm</span>';
      }

      const noteHtml = item.teacherNote
        ? `<p class="text-xs text-slate-600 mt-2 bg-slate-50 rounded-lg px-3 py-2 border border-slate-200"><strong>Nhận xét GV:</strong> ${escapeHtml(item.teacherNote)}</p>`
        : '';

      return `
        <div class="rounded-xl border border-slate-200 p-4 hover:border-indigo-300 transition bg-white">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 class="font-bold text-slate-900 text-sm sm:text-base">${escapeHtml(item.quizTitle || item.quizId)}</h3>
              <p class="text-xs text-slate-500 mt-0.5">
                Nộp lúc: ${escapeHtml(formatDateTime(item.submittedAt))} • Đã chọn ${item.answeredCount}/${item.totalQuestions} câu
              </p>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              ${badge}
              <button type="button" data-result-index="${idx}" class="btn btn-outline btn-sm">
                Xem bài làm
              </button>
            </div>
          </div>
          ${noteHtml}
        </div>
      `;
    })
    .join('');

  container.querySelectorAll('button[data-result-index]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openStudentDetailModal(state.results[Number(btn.dataset.resultIndex)]);
    });
  });
}

function openStudentDetailModal(submission) {
  if (!submission) return;
  $('student-detail-title').textContent = submission.quizTitle || submission.quizId;
  let scoreText = 'Chờ giáo viên chấm';
  if (submission.status === 'hidden') scoreText = 'Điểm đang được ẩn';
  else if (submission.status === 'graded' && submission.score !== null) {
    scoreText = `Điểm: ${submission.score}/${submission.maxScore || 10}`;
  }
  $('student-detail-meta').textContent = `MSSV: ${submission.mssv} • Nộp lúc: ${formatDateTime(submission.submittedAt)} • ${scoreText}`;

  const answers = submission.answers || [];
  $('student-detail-body').innerHTML = answers
    .map((ans, idx) => {
      const chosen = ans.selectedOptionId
        ? `<span class="font-semibold text-indigo-700">${escapeHtml(ans.selectedOptionText || ans.selectedOptionId)}</span>`
        : '<span class="italic text-slate-400">Chưa chọn đáp án</span>';
      return `
        <div class="rounded-xl border border-slate-200 p-4 bg-slate-50/70 space-y-1.5">
          <div class="text-xs font-bold text-slate-500">Câu ${idx + 1} (${escapeHtml(ans.questionId)})</div>
          <div class="text-sm font-semibold text-slate-900">${escapeHtml(ans.questionText || '')}</div>
          <div class="text-sm text-slate-700 pt-1">Phương án đã chọn: ${chosen}</div>
        </div>
      `;
    })
    .join('');

  openModal('modal-student-detail');
}

/* ---------- Làm bài thi ---------- */

function stopExamTimer() {
  if (state.timerId) {
    clearInterval(state.timerId);
    state.timerId = null;
  }
}

function startExamTimer() {
  stopExamTimer();
  const exam = state.activeExam;
  if (!exam) return;

  const timerEl = $('exam-timer');
  const timerBox = $('exam-timer-box');
  const timerLabel = $('exam-timer-label');
  const durationMinutes = Number(exam.durationMinutes) || 0;
  const startedMs = new Date(exam.startedAt).getTime();

  const updateTick = () => {
    if (!state.activeExam) return;
    const elapsedSec = Math.max(0, Math.floor((Date.now() - startedMs) / 1000));

    if (durationMinutes > 0) {
      const remainingSec = durationMinutes * 60 - elapsedSec;
      timerLabel.textContent = 'Còn lại';
      timerEl.textContent = formatDurationSeconds(remainingSec);

      if (remainingSec <= 120) {
        timerBox.className = 'px-3.5 py-2 rounded-xl bg-rose-50 border border-rose-200 text-center min-w-[100px]';
        timerEl.className = 'text-sm font-bold font-mono text-rose-700';
      } else {
        timerBox.className = 'px-3.5 py-2 rounded-xl bg-indigo-50 border border-indigo-100 text-center min-w-[100px]';
        timerEl.className = 'text-sm font-bold font-mono text-indigo-900';
      }

      if (remainingSec <= 0) {
        stopExamTimer();
        showToast('Đã hết thời gian làm bài, hệ thống đang tự động nộp bài...', 'warning');
        executeSubmitQuiz();
      }
    } else {
      timerLabel.textContent = 'Đã làm';
      timerEl.textContent = formatDurationSeconds(elapsedSec);
    }
  };

  updateTick();
  state.timerId = setInterval(updateTick, 1000);
}

function renderExamQuestions() {
  const exam = state.activeExam;
  const container = $('exam-questions-container');
  if (!exam || !container) return;

  container.innerHTML = exam.questions
    .map((q, index) => {
      const selectedId = exam.answersMap[q.id] || '';
      const optionsHtml = (q.options || [])
        .map((opt, optIdx) => {
          const letter = DISPLAY_LETTERS[optIdx] || String(optIdx + 1);
          const checked = selectedId === opt.id ? 'checked' : '';
          return `
            <label class="option-label flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 hover:border-indigo-300 hover:bg-slate-50 cursor-pointer transition">
              <input
                type="radio"
                name="question_${escapeHtml(q.id)}"
                value="${escapeHtml(opt.id)}"
                data-question-id="${escapeHtml(q.id)}"
                class="sr-only"
                ${checked}
              />
              <span class="option-badge w-7 h-7 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 transition">
                ${escapeHtml(letter)}
              </span>
              <span class="text-sm text-slate-800 leading-relaxed pt-0.5">${escapeHtml(opt.text)}</span>
            </label>
          `;
        })
        .join('');

      return `
        <article id="question-card-${index}" class="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
          <div class="flex items-start gap-3">
            <span class="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-bold shrink-0">
              Câu ${index + 1}
            </span>
            <h3 class="text-base font-semibold text-slate-900 leading-relaxed">${escapeHtml(q.question)}</h3>
          </div>
          <div class="space-y-2.5">${optionsHtml}</div>
        </article>
      `;
    })
    .join('');

  container.querySelectorAll('input[type="radio"]').forEach((radio) => {
    radio.addEventListener('change', (e) => {
      if (!state.activeExam) return;
      state.activeExam.answersMap[e.target.dataset.questionId] = e.target.value;
      syncExamProgressAndDraft();
    });
  });
}

function syncExamProgressAndDraft() {
  const exam = state.activeExam;
  if (!exam) return;

  const answeredCount = exam.questions.filter((q) => Boolean(exam.answersMap[q.id])).length;
  $('exam-progress-text').textContent = `${answeredCount} / ${exam.questions.length} câu`;

  const palette = $('exam-palette');
  palette.innerHTML = exam.questions
    .map((q, idx) => {
      const answered = Boolean(exam.answersMap[q.id]);
      const cls = answered
        ? 'bg-indigo-600 text-white border-indigo-600 hover:bg-indigo-700'
        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100';
      return `<button type="button" data-jump-index="${idx}" class="h-10 rounded-xl border text-xs font-bold transition ${cls}">${idx + 1}</button>`;
    })
    .join('');

  palette.querySelectorAll('button[data-jump-index]').forEach((btn) => {
    btn.addEventListener('click', () => {
      $(`question-card-${btn.dataset.jumpIndex}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  });

  saveDraft({
    submissionId: exam.submissionId,
    mssv: exam.mssv,
    quizId: exam.id,
    quizTitle: exam.title,
    description: exam.description,
    durationMinutes: exam.durationMinutes,
    startedAt: exam.startedAt,
    questions: exam.questions,
    answersMap: exam.answersMap
  });
}

function enterExamScreen(examState, restoredFromDraft) {
  state.activeExam = examState;
  const user = state.session?.user;
  $('exam-mssv-badge').textContent = user?.hoTen ? `${user.id} — ${user.hoTen}` : examState.mssv;
  $('exam-title').textContent = examState.title;
  $('exam-description').textContent = examState.description || '';
  $('exam-draft-badge').classList.toggle('hidden', !restoredFromDraft);

  renderExamQuestions();
  syncExamProgressAndDraft();
  startExamTimer();
  showScreen(SCREENS, 'exam');
}

function generateSubmissionId(quizId, mssv) {
  const clean = (s) => String(s || '').replace(/[^a-zA-Z0-9_.-]/g, '_');
  return `${clean(quizId)}_${clean(mssv)}_${Date.now()}`;
}

function buildSubmissionPayload(exam) {
  const answers = exam.questions.map((q) => {
    const selectedId = exam.answersMap[q.id] || '';
    return {
      questionId: q.id,
      selectedOptionId: selectedId || null,
      displayedOrder: q.displayedOrder || (q.options || []).map((o) => o.id)
    };
  });
  return {
    submissionId: exam.submissionId,
    quizId: exam.id,
    quizTitle: exam.title,
    mssv: exam.mssv,
    startedAt: exam.startedAt,
    totalQuestions: exam.questions.length,
    answeredCount: answers.filter((a) => a.selectedOptionId).length,
    answers
  };
}

function renderSubmissionSummary(payload, response) {
  $('result-summary-box').innerHTML = `
    <div class="flex justify-between gap-4 py-1 border-b border-slate-200/70">
      <span class="text-slate-500">Sinh viên:</span>
      <span class="font-semibold text-slate-900">${escapeHtml(state.session?.user?.hoTen || payload.mssv)} (${escapeHtml(payload.mssv)})</span>
    </div>
    <div class="flex justify-between gap-4 py-1 border-b border-slate-200/70">
      <span class="text-slate-500">Bài kiểm tra:</span>
      <span class="font-semibold text-slate-900 text-right">${escapeHtml(payload.quizTitle)}</span>
    </div>
    <div class="flex justify-between gap-4 py-1 border-b border-slate-200/70">
      <span class="text-slate-500">Số câu đã chọn:</span>
      <span class="font-semibold text-slate-900">${payload.answeredCount} / ${payload.totalQuestions} câu</span>
    </div>
    <div class="flex justify-between gap-4 py-1 border-b border-slate-200/70">
      <span class="text-slate-500">Thời gian nộp:</span>
      <span class="font-semibold text-slate-900">${escapeHtml(formatDateTime(response?.savedAt || new Date().toISOString()))}</span>
    </div>
    <div class="flex justify-between gap-4 py-1">
      <span class="text-slate-500">Mã bài nộp:</span>
      <span class="font-mono text-xs text-slate-700 truncate max-w-[260px]">${escapeHtml(response?.submissionId || payload.submissionId)}</span>
    </div>
  `;
}

async function executeSubmitQuiz() {
  if (!state.activeExam || state.isSubmitting) return;
  state.isSubmitting = true;
  const confirmBtn = $('btn-confirm-submit');
  setButtonLoading(confirmBtn, true, 'Đang nộp bài...');

  const exam = state.activeExam;
  const payload = buildSubmissionPayload(exam);

  try {
    const res = await callApi('submitQuiz', { token: state.session.token, ...payload });
    stopExamTimer();
    clearDraft(exam.id, exam.mssv);
    state.activeExam = null;
    state.lastFailedPayload = null;

    closeModal('modal-confirm-submit');
    $('result-success-view').classList.remove('hidden');
    $('result-error-view').classList.add('hidden');
    renderSubmissionSummary(payload, res);
    showScreen(SCREENS, 'result');
    showToast('Nộp bài thành công!', 'success');
  } catch (err) {
    stopExamTimer();
    closeModal('modal-confirm-submit');
    if (err.code === 'AUTH') {
      savePendingSubmission(payload);
      clearDraft(exam.id, exam.mssv);
      handleAuthExpired(err);
      return;
    }
    savePendingSubmission(payload);
    state.lastFailedPayload = payload;
    clearDraft(exam.id, exam.mssv);
    state.activeExam = null;

    $('result-success-view').classList.add('hidden');
    $('result-error-view').classList.remove('hidden');
    $('result-error-message').textContent = err.message;
    refreshPendingBanner();
    showScreen(SCREENS, 'result');
  } finally {
    state.isSubmitting = false;
    setButtonLoading(confirmBtn, false);
  }
}

/* ---------- Gắn sự kiện ---------- */

function bindEvents() {
  bindPasswordToggles();

  // Chuyển tab dashboard
  document.querySelectorAll('[data-tab-group="student"]').forEach((btn) => {
    btn.addEventListener('click', () => setActiveTab('student', btn.dataset.tab));
  });

  // Đăng nhập sinh viên
  $('form-student-login')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    showBoxError('student-login-error', '');
    const username = $('login-mssv').value.trim();
    const password = $('login-password').value;
    if (!username || !password) {
      showBoxError('student-login-error', 'Vui lòng nhập đầy đủ MSSV và mật khẩu.');
      return;
    }

    const btn = $('btn-student-login');
    setButtonLoading(btn, true, 'Đang đăng nhập...');
    try {
      const res = await callApi('login', { role: 'student', username, password });
      $('login-password').value = '';
      await enterDashboard({ token: res.token, expiresAt: res.expiresAt, user: res.user });
      showToast(`Xin chào, ${res.user?.hoTen || res.user?.id}!`, 'success');
    } catch (err) {
      showBoxError('student-login-error', err.message);
    } finally {
      setButtonLoading(btn, false);
    }
  });

  $('btn-student-logout')?.addEventListener('click', logoutStudent);
  $('btn-student-refresh')?.addEventListener('click', refreshDashboardData);

  // Modal nhập Pass vào bài thi
  $('btn-cancel-quiz-pass')?.addEventListener('click', () => closeModal('modal-quiz-pass'));
  $('form-quiz-pass')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.pendingQuizForPass || !state.session) return;
    showBoxError('quiz-pass-error', '');

    const pass = $('input-quiz-pass').value.trim();
    if (!pass) {
      showBoxError('quiz-pass-error', 'Vui lòng nhập Pass bài thi.');
      return;
    }

    const btn = $('btn-confirm-quiz-pass');
    setButtonLoading(btn, true, 'Đang mở đề...');
    try {
      const res = await callApi('startQuiz', {
        token: state.session.token,
        quizId: state.pendingQuizForPass.id,
        pass
      });
      closeModal('modal-quiz-pass');

      const quiz = res.quiz;
      const mssv = state.session.user.id;
      const existingDraft = loadDraft(quiz.id, mssv);

      if (existingDraft && Array.isArray(existingDraft.questions) && existingDraft.questions.length > 0) {
        enterExamScreen(
          {
            ...existingDraft,
            id: quiz.id,
            title: quiz.title,
            description: quiz.description,
            durationMinutes: quiz.durationMinutes
          },
          true
        );
        showToast('Đã khôi phục bài làm đang làm dở của bạn.', 'info');
      } else {
        enterExamScreen(
          {
            submissionId: generateSubmissionId(quiz.id, mssv),
            id: quiz.id,
            title: quiz.title,
            description: quiz.description,
            mssv,
            durationMinutes: Number(quiz.durationMinutes) || 0,
            startedAt: new Date().toISOString(),
            questions: prepareQuizSession(quiz),
            answersMap: {}
          },
          false
        );
      }
    } catch (err) {
      if (err.code === 'AUTH') {
        closeModal('modal-quiz-pass');
        handleAuthExpired(err);
      } else {
        showBoxError('quiz-pass-error', err.message);
      }
    } finally {
      setButtonLoading(btn, false);
    }
  });

  // Làm bài & nộp bài
  $('btn-open-submit')?.addEventListener('click', () => {
    if (!state.activeExam) return;
    const total = state.activeExam.questions.length;
    const answered = state.activeExam.questions.filter((q) => Boolean(state.activeExam.answersMap[q.id])).length;
    const unanswered = total - answered;
    $('modal-confirm-text').textContent =
      unanswered > 0
        ? `Bạn đã chọn ${answered}/${total} câu. Còn ${unanswered} câu chưa chọn đáp án. Bạn chắc chắn muốn nộp bài?`
        : `Bạn đã hoàn thành tất cả ${total}/${total} câu. Bạn chắc chắn muốn nộp bài ngay bây giờ?`;
    openModal('modal-confirm-submit');
  });

  $('btn-cancel-submit')?.addEventListener('click', () => closeModal('modal-confirm-submit'));
  $('btn-confirm-submit')?.addEventListener('click', executeSubmitQuiz);

  $('btn-exit-exam')?.addEventListener('click', () => {
    if (confirm('Quay lại danh sách bài thi? Các đáp án bạn đã chọn vẫn được lưu nháp trên trình duyệt này.')) {
      stopExamTimer();
      state.activeExam = null;
      showScreen(SCREENS, 'dashboard');
    }
  });

  // Màn hình kết quả nộp bài
  $('btn-back-dashboard')?.addEventListener('click', async () => {
    showScreen(SCREENS, 'dashboard');
    setActiveTab('student', 'quizzes');
    await refreshDashboardData();
  });

  $('btn-go-results')?.addEventListener('click', async () => {
    showScreen(SCREENS, 'dashboard');
    setActiveTab('student', 'results');
    await refreshDashboardData();
  });

  $('btn-retry-submit')?.addEventListener('click', async () => {
    if (!state.lastFailedPayload || !state.session) return;
    const btn = $('btn-retry-submit');
    setButtonLoading(btn, true, 'Đang gửi lại...');
    try {
      const res = await callApi('submitQuiz', { token: state.session.token, ...state.lastFailedPayload });
      removePendingSubmission(state.lastFailedPayload.submissionId);
      refreshPendingBanner();
      $('result-error-view').classList.add('hidden');
      $('result-success-view').classList.remove('hidden');
      renderSubmissionSummary(state.lastFailedPayload, res);
      state.lastFailedPayload = null;
      showToast('Gửi lại bài làm thành công!', 'success');
    } catch (err) {
      if (err.code === 'AUTH') handleAuthExpired(err);
      else showToast('Vẫn chưa gửi được: ' + err.message, 'error');
    } finally {
      setButtonLoading(btn, false);
    }
  });

  $('btn-download-backup')?.addEventListener('click', () => {
    if (!state.lastFailedPayload) return;
    const p = state.lastFailedPayload;
    downloadTextFile(`${p.submissionId}_backup.json`, JSON.stringify(p, null, 2), 'application/json');
  });

  $('btn-retry-all-pending')?.addEventListener('click', async () => {
    const list = getPendingSubmissions();
    if (!list.length || !state.session) return;
    const btn = $('btn-retry-all-pending');
    setButtonLoading(btn, true, 'Đang gửi...');
    let ok = 0;
    for (const item of list) {
      try {
        await callApi('submitQuiz', { token: state.session.token, ...item.payload });
        removePendingSubmission(item.payload.submissionId);
        ok++;
      } catch {
        // Giữ lại để thử sau
      }
    }
    setButtonLoading(btn, false);
    refreshPendingBanner();
    showToast(`Đã gửi lại thành công ${ok}/${list.length} bài.`, ok > 0 ? 'success' : 'error');
    if (ok > 0) refreshDashboardData();
  });

  $('btn-download-pending')?.addEventListener('click', () => {
    const list = getPendingSubmissions();
    if (!list.length) return;
    const p = list[0].payload;
    downloadTextFile(`${p.submissionId}_backup.json`, JSON.stringify(p, null, 2), 'application/json');
  });

  $('btn-close-student-detail')?.addEventListener('click', () => closeModal('modal-student-detail'));

  // Modal đổi mật khẩu dùng chung
  setupChangePasswordModal({
    getToken: () => state.session?.token,
    getMinLength: () => state.publicSettings?.minPasswordLength || 6,
    onAuthError: handleAuthExpired
  });

  window.addEventListener('beforeunload', (e) => {
    if (state.activeExam) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
}

async function init() {
  $('config-warning-banner')?.classList.toggle('hidden', isGasConfigured());
  bindEvents();
  state.publicSettings = await loadSiteSettings('Cổng Sinh Viên');

  const saved = loadSession('student');
  if (saved?.token) {
    await enterDashboard(saved);
  } else {
    updateHeaderUser();
    showScreen(SCREENS, 'login');
  }
}

init();
