import { isGasConfigured, isUsingHardcodedUrl, saveOverrideGasUrl } from './config.js';
import {
  fetchQuizByPass,
  fetchStudentResults,
  fetchTeacherSubmissions,
  loginTeacher,
  runAutoGradeQuiz,
  saveSubmissionGrade,
  submitQuizAnswers
} from './api.js';
import { prepareQuizSession } from './shuffler.js';
import {
  clearDraft,
  clearTeacherSession,
  getPendingSubmissions,
  loadDraft,
  loadTeacherSession,
  removePendingSubmission,
  saveDraft,
  savePendingSubmission,
  saveTeacherSession
} from './storage.js';
import {
  closeStudentDetailModal,
  closeTeacherGradeModal,
  formatDurationSeconds,
  openStudentDetailModal,
  openTeacherGradeModal,
  populateTeacherQuizFilter,
  renderExamPalette,
  renderExamQuestions,
  renderStudentResults,
  renderSubmissionSummary,
  renderTeacherStats,
  renderTeacherSubmissions,
  setActiveHomeTab,
  setButtonLoading,
  showBoxError,
  showScreen,
  showToast,
  updateConnectionBadge,
  updateExamProgress
} from './ui.js';

const state = {
  activeExam: null,
  timerId: null,
  isSubmitting: false,
  lastFailedSubmit: null,
  teacherSession: null,
  teacherSubmissions: [],
  editingSubmission: null
};

function downloadJsonFile(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function refreshPendingBanner() {
  const banner = document.getElementById('pending-retry-banner');
  const desc = document.getElementById('pending-retry-desc');
  if (!banner || !desc) return;

  const list = getPendingSubmissions();
  if (!list.length) {
    banner.classList.add('hidden');
    return;
  }

  const latest = list[0].payload;
  desc.textContent = `Còn ${list.length} bài chưa gửi (gần nhất: MSSV ${latest.mssv} — ${latest.quizTitle}).`;
  banner.classList.remove('hidden');
}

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

  const timerEl = document.getElementById('exam-timer');
  const timerBox = document.getElementById('exam-timer-box');
  const timerLabel = document.getElementById('exam-timer-label');

  const durationMinutes = Number(exam.durationMinutes) || 0;
  const startedMs = new Date(exam.startedAt).getTime();

  const updateTick = () => {
    if (!state.activeExam) return;
    const elapsedSec = Math.max(0, Math.floor((Date.now() - startedMs) / 1000));

    if (durationMinutes > 0) {
      const remainingSec = durationMinutes * 60 - elapsedSec;
      if (timerLabel) timerLabel.textContent = 'Còn lại';
      if (timerEl) timerEl.textContent = formatDurationSeconds(remainingSec);

      if (remainingSec <= 120 && timerBox && timerEl) {
        timerBox.className = 'px-3.5 py-2 rounded-xl bg-rose-50 border border-rose-200 text-center min-w-[100px]';
        timerEl.className = 'text-sm font-bold font-mono text-rose-700';
      } else if (timerBox && timerEl) {
        timerBox.className = 'px-3.5 py-2 rounded-xl bg-indigo-50 border border-indigo-100 text-center min-w-[100px]';
        timerEl.className = 'text-sm font-bold font-mono text-indigo-900';
      }

      if (remainingSec <= 0) {
        stopExamTimer();
        showToast('Đã hết thời gian làm bài, hệ thống đang tự động nộp bài...', 'warning');
        executeSubmitQuiz();
      }
    } else {
      if (timerLabel) timerLabel.textContent = 'Đã làm';
      if (timerEl) timerEl.textContent = formatDurationSeconds(elapsedSec);
    }
  };

  updateTick();
  state.timerId = setInterval(updateTick, 1000);
}

function syncExamProgressAndDraft() {
  const exam = state.activeExam;
  if (!exam) return;

  const answeredCount = exam.questions.filter((q) => Boolean(exam.answersMap[q.id])).length;
  updateExamProgress(answeredCount, exam.questions.length);

  renderExamPalette(exam.questions, exam.answersMap, (idx) => {
    document.getElementById(`question-card-${idx}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  saveDraft({
    mssv: exam.mssv,
    quizId: exam.id,
    quizTitle: exam.title,
    description: exam.description,
    passUsed: exam.passUsed,
    durationMinutes: exam.durationMinutes,
    startedAt: exam.startedAt,
    questions: exam.questions,
    answersMap: exam.answersMap
  });
}

function enterExamScreen(examState, restoredFromDraft) {
  state.activeExam = examState;

  document.getElementById('exam-mssv-badge').textContent = `MSSV: ${examState.mssv}`;
  document.getElementById('exam-title').textContent = examState.title;
  document.getElementById('exam-description').textContent = examState.description || '';
  document.getElementById('exam-draft-badge').classList.toggle('hidden', !restoredFromDraft);

  renderExamQuestions(examState.questions, examState.answersMap, (questionId, optionId) => {
    if (!state.activeExam) return;
    state.activeExam.answersMap[questionId] = optionId;
    syncExamProgressAndDraft();
  });

  syncExamProgressAndDraft();
  startExamTimer();
  showScreen('exam');
}

function buildSubmissionPayload(exam) {
  const answers = exam.questions.map((q) => {
    const selectedId = exam.answersMap[q.id] || '';
    const selectedOption = (q.options || []).find((opt) => opt.id === selectedId);
    return {
      questionId: q.id,
      questionText: q.question,
      selectedOptionId: selectedId || null,
      selectedOptionText: selectedOption ? selectedOption.text : null,
      displayedOrder: q.displayedOrder || (q.options || []).map((opt) => opt.id)
    };
  });

  const answeredCount = answers.filter((a) => a.selectedOptionId !== null).length;

  return {
    mssv: exam.mssv,
    quizId: exam.id,
    quizTitle: exam.title,
    passUsed: exam.passUsed,
    startedAt: exam.startedAt,
    submittedAt: new Date().toISOString(),
    totalQuestions: exam.questions.length,
    answeredCount,
    answers
  };
}

async function executeSubmitQuiz() {
  if (!state.activeExam || state.isSubmitting) return;
  state.isSubmitting = true;

  const confirmBtn = document.getElementById('btn-confirm-submit');
  setButtonLoading(confirmBtn, true, 'Đang nộp bài...');

  const exam = state.activeExam;
  const payload = buildSubmissionPayload(exam);

  try {
    const response = await submitQuizAnswers(payload);
    stopExamTimer();
    clearDraft(exam.id, exam.mssv);
    state.activeExam = null;
    state.lastFailedSubmit = null;

    document.getElementById('modal-confirm-submit')?.classList.add('hidden');
    document.getElementById('result-success-view')?.classList.remove('hidden');
    document.getElementById('result-error-view')?.classList.add('hidden');
    renderSubmissionSummary(payload, response);
    showScreen('result');
    showToast('Nộp bài thành công!', 'success');
  } catch (err) {
    stopExamTimer();
    const localId = savePendingSubmission(payload);
    state.lastFailedSubmit = { localId, payload };
    clearDraft(exam.id, exam.mssv);
    state.activeExam = null;

    document.getElementById('modal-confirm-submit')?.classList.add('hidden');
    document.getElementById('result-success-view')?.classList.add('hidden');
    document.getElementById('result-error-view')?.classList.remove('hidden');
    document.getElementById('result-error-message').textContent = err.message;

    refreshPendingBanner();
    showScreen('result');
  } finally {
    state.isSubmitting = false;
    setButtonLoading(confirmBtn, false);
  }
}

async function loadAndRenderTeacherSubmissions() {
  if (!state.teacherSession?.token) return;
  const refreshBtn = document.getElementById('btn-teacher-refresh');
  setButtonLoading(refreshBtn, true, 'Đang tải...');

  try {
    const submissions = await fetchTeacherSubmissions(state.teacherSession.token);
    state.teacherSubmissions = submissions;
    populateTeacherQuizFilter(submissions);
    applyTeacherFiltersAndRender();
  } catch (err) {
    showToast(err.message, 'error');
    if (/hết hạn|không hợp lệ/i.test(err.message)) {
      handleTeacherLogout();
    }
  } finally {
    setButtonLoading(refreshBtn, false);
  }
}

function applyTeacherFiltersAndRender() {
  const quizId = document.getElementById('teacher-filter-quiz')?.value || '';
  const mssvQuery = (document.getElementById('teacher-filter-mssv')?.value || '').trim().toLowerCase();
  const statusFilter = document.getElementById('teacher-filter-status')?.value || '';

  const filtered = state.teacherSubmissions.filter((sub) => {
    if (quizId && sub.quizId !== quizId) return false;
    if (mssvQuery && !String(sub.mssv || '').toLowerCase().includes(mssvQuery)) return false;
    if (statusFilter && (sub.status || 'pending') !== statusFilter) return false;
    return true;
  });

  renderTeacherStats(filtered);
  renderTeacherSubmissions(filtered, (submission) => {
    state.editingSubmission = submission;
    openTeacherGradeModal(submission);
  });

  const autoGradeBtn = document.getElementById('btn-auto-grade');
  if (autoGradeBtn) {
    autoGradeBtn.disabled = !quizId;
  }
}

function handleTeacherLogout() {
  clearTeacherSession();
  state.teacherSession = null;
  state.teacherSubmissions = [];
  state.editingSubmission = null;
  closeTeacherGradeModal();
  showScreen('home');
  setActiveHomeTab('teacher');
}

async function enterTeacherDashboard(session) {
  state.teacherSession = session;
  saveTeacherSession(session);
  document.getElementById('teacher-welcome').textContent = `Xin chào, ${session.teacher?.hoTen || ''} (${session.teacher?.msnv || ''})`;
  showScreen('teacher');
  await loadAndRenderTeacherSubmissions();
}

function bindEvents() {
  // Chuyển Tab trang chủ
  document.querySelectorAll('.home-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => setActiveHomeTab(btn.dataset.tab));
  });

  // Hiện / ẩn mật khẩu
  document.querySelectorAll('button[data-toggle-password]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.dataset.togglePassword);
      if (!target) return;
      const isPassword = target.type === 'password';
      target.type = isPassword ? 'text' : 'password';
      btn.textContent = isPassword ? 'Ẩn' : 'Hiện';
    });
  });

  // Lưu tạm URL GAS nếu chưa cấu hình cứng
  document.getElementById('form-gas-override')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const url = document.getElementById('input-gas-url').value.trim();
    saveOverrideGasUrl(url);
    const ok = isGasConfigured();
    updateConnectionBadge(ok, isUsingHardcodedUrl());
    showToast(ok ? 'Đã lưu tạm URL Google Apps Script!' : 'URL chưa đúng định dạng /exec của Apps Script.', ok ? 'success' : 'warning');
  });

  // Tab 1: Sinh viên vào làm bài
  document.getElementById('form-start-quiz')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    showBoxError('quiz-login-error', '');

    const mssv = document.getElementById('input-mssv').value.trim();
    const pass = document.getElementById('input-pass').value.trim();
    const btn = document.getElementById('btn-start-quiz');

    if (!mssv || !pass) {
      showBoxError('quiz-login-error', 'Vui lòng nhập đầy đủ MSSV và Pass bài thi.');
      return;
    }

    setButtonLoading(btn, true, 'Đang kiểm tra đề thi...');
    try {
      const quiz = await fetchQuizByPass(mssv, pass);
      const existingDraft = loadDraft(quiz.id, mssv);

      if (existingDraft && Array.isArray(existingDraft.questions) && existingDraft.questions.length > 0) {
        enterExamScreen(
          {
            ...existingDraft,
            title: quiz.title,
            description: quiz.description,
            durationMinutes: quiz.durationMinutes
          },
          true
        );
        showToast('Đã khôi phục bài làm đang làm dở của bạn.', 'info');
      } else {
        const preparedQuestions = prepareQuizSession(quiz);
        const newExam = {
          id: quiz.id,
          title: quiz.title,
          description: quiz.description,
          mssv,
          passUsed: pass,
          durationMinutes: Number(quiz.durationMinutes) || 0,
          startedAt: new Date().toISOString(),
          questions: preparedQuestions,
          answersMap: {}
        };
        enterExamScreen(newExam, false);
      }
    } catch (err) {
      showBoxError('quiz-login-error', err.message);
    } finally {
      setButtonLoading(btn, false);
    }
  });

  // Tab 2: Sinh viên tra cứu kết quả
  document.getElementById('form-lookup-results')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    showBoxError('lookup-error', '');

    const mssv = document.getElementById('input-lookup-mssv').value.trim();
    const btn = document.getElementById('btn-lookup-results');
    if (!mssv) {
      showBoxError('lookup-error', 'Vui lòng nhập MSSV.');
      return;
    }

    setButtonLoading(btn, true, 'Đang tra cứu...');
    try {
      const results = await fetchStudentResults(mssv);
      renderStudentResults(results, openStudentDetailModal);
    } catch (err) {
      showBoxError('lookup-error', err.message);
    } finally {
      setButtonLoading(btn, false);
    }
  });

  document.getElementById('btn-close-student-detail')?.addEventListener('click', closeStudentDetailModal);

  // Tab 3: Giáo viên đăng nhập bằng MSNV
  document.getElementById('form-teacher-login')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    showBoxError('teacher-login-error', '');

    const msnv = document.getElementById('input-teacher-msnv').value.trim();
    const password = document.getElementById('input-teacher-password').value.trim();
    const btn = document.getElementById('btn-teacher-login');

    if (!msnv || !password) {
      showBoxError('teacher-login-error', 'Vui lòng nhập đầy đủ MSNV và mật khẩu.');
      return;
    }

    setButtonLoading(btn, true, 'Đang xác thực...');
    try {
      const res = await loginTeacher(msnv, password);
      document.getElementById('input-teacher-password').value = '';
      await enterTeacherDashboard({ token: res.token, teacher: res.teacher });
      showToast('Đăng nhập giáo viên thành công!', 'success');
    } catch (err) {
      showBoxError('teacher-login-error', err.message);
    } finally {
      setButtonLoading(btn, false);
    }
  });

  // Màn hình Làm bài: Mở modal xác nhận nộp
  document.getElementById('btn-open-submit')?.addEventListener('click', () => {
    if (!state.activeExam) return;
    const total = state.activeExam.questions.length;
    const answered = state.activeExam.questions.filter((q) => Boolean(state.activeExam.answersMap[q.id])).length;
    const unanswered = total - answered;

    const confirmText = document.getElementById('modal-confirm-text');
    confirmText.textContent =
      unanswered > 0
        ? `Bạn đã trả lời ${answered}/${total} câu. Vẫn còn ${unanswered} câu chưa chọn đáp án. Bạn chắc chắn muốn nộp bài?`
        : `Bạn đã hoàn thành tất cả ${total}/${total} câu hỏi. Bạn chắc chắn muốn nộp bài ngay bây giờ?`;

    document.getElementById('modal-confirm-submit')?.classList.remove('hidden');
  });

  document.getElementById('btn-cancel-submit')?.addEventListener('click', () => {
    document.getElementById('modal-confirm-submit')?.classList.add('hidden');
  });

  document.getElementById('btn-confirm-submit')?.addEventListener('click', executeSubmitQuiz);

  document.getElementById('btn-exit-exam')?.addEventListener('click', () => {
    if (confirm('Bạn muốn quay lại trang chủ? Tiến trình đã chọn vẫn được lưu nháp trên trình duyệt này.')) {
      stopExamTimer();
      state.activeExam = null;
      showScreen('home');
    }
  });

  // Màn hình Kết quả nộp bài
  document.getElementById('btn-back-home')?.addEventListener('click', () => {
    showScreen('home');
    setActiveHomeTab('quiz');
  });

  document.getElementById('btn-go-lookup')?.addEventListener('click', () => {
    const lastMssv = document.getElementById('input-mssv').value.trim();
    if (lastMssv) {
      document.getElementById('input-lookup-mssv').value = lastMssv;
    }
    showScreen('home');
    setActiveHomeTab('lookup');
  });

  // Gửi lại bài bị lỗi mạng trên Screen 3
  document.getElementById('btn-retry-submit')?.addEventListener('click', async () => {
    if (!state.lastFailedSubmit) return;
    const btn = document.getElementById('btn-retry-submit');
    setButtonLoading(btn, true, 'Đang gửi lại...');
    try {
      const response = await submitQuizAnswers(state.lastFailedSubmit.payload);
      removePendingSubmission(state.lastFailedSubmit.localId);
      refreshPendingBanner();
      document.getElementById('result-error-view')?.classList.add('hidden');
      document.getElementById('result-success-view')?.classList.remove('hidden');
      renderSubmissionSummary(state.lastFailedSubmit.payload, response);
      state.lastFailedSubmit = null;
      showToast('Gửi lại bài làm thành công!', 'success');
    } catch (err) {
      showToast('Vẫn chưa gửi được: ' + err.message, 'error');
    } finally {
      setButtonLoading(btn, false);
    }
  });

  document.getElementById('btn-download-backup')?.addEventListener('click', () => {
    if (!state.lastFailedSubmit) return;
    const p = state.lastFailedSubmit.payload;
    downloadJsonFile(`${p.quizId}_${p.mssv}_backup.json`, p);
  });

  // Banner gửi lại hàng loạt ở Trang chủ
  document.getElementById('btn-retry-all-pending')?.addEventListener('click', async () => {
    const list = getPendingSubmissions();
    if (!list.length) return;
    const btn = document.getElementById('btn-retry-all-pending');
    setButtonLoading(btn, true, 'Đang gửi...');
    let successCount = 0;

    for (const item of list) {
      try {
        await submitQuizAnswers(item.payload);
        removePendingSubmission(item.localId);
        successCount++;
      } catch {
        // Giữ lại bài chưa gửi được
      }
    }

    setButtonLoading(btn, false);
    refreshPendingBanner();
    showToast(`Đã gửi lại thành công ${successCount}/${list.length} bài.`, successCount > 0 ? 'success' : 'error');
  });

  document.getElementById('btn-download-pending')?.addEventListener('click', () => {
    const list = getPendingSubmissions();
    if (!list.length) return;
    const p = list[0].payload;
    downloadJsonFile(`${p.quizId}_${p.mssv}_backup.json`, p);
  });

  // Màn hình Giáo viên
  document.getElementById('btn-teacher-refresh')?.addEventListener('click', loadAndRenderTeacherSubmissions);
  document.getElementById('btn-teacher-logout')?.addEventListener('click', handleTeacherLogout);

  ['teacher-filter-quiz', 'teacher-filter-status'].forEach((id) => {
    document.getElementById(id)?.addEventListener('change', applyTeacherFiltersAndRender);
  });
  document.getElementById('teacher-filter-mssv')?.addEventListener('input', applyTeacherFiltersAndRender);

  document.getElementById('btn-auto-grade')?.addEventListener('click', async () => {
    const quizId = document.getElementById('teacher-filter-quiz')?.value || '';
    if (!quizId || !state.teacherSession?.token) return;
    if (!confirm(`Chấm tự động tất cả bài chưa chấm của "${quizId}" dựa theo cột G (DapAnDung)?`)) return;

    const btn = document.getElementById('btn-auto-grade');
    setButtonLoading(btn, true, 'Đang chấm...');
    try {
      const res = await runAutoGradeQuiz(state.teacherSession.token, { quizId, onlyPending: true });
      showToast(`Đã chấm tự động ${res.gradedCount} bài làm!`, 'success');
      await loadAndRenderTeacherSubmissions();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setButtonLoading(btn, false);
    }
  });

  // Modal Giáo viên chấm điểm 1 bài
  document.getElementById('btn-close-teacher-grade')?.addEventListener('click', closeTeacherGradeModal);
  document.getElementById('btn-cancel-grade')?.addEventListener('click', closeTeacherGradeModal);

  document.getElementById('form-teacher-grade')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.editingSubmission || !state.teacherSession?.token) return;

    const btn = document.getElementById('btn-save-grade');
    const score = Number(document.getElementById('input-grade-score').value);
    const maxScore = Number(document.getElementById('input-grade-max').value) || 10;
    const teacherNote = document.getElementById('input-grade-note').value.trim();

    if (Number.isNaN(score) || score < 0) {
      showToast('Điểm số không hợp lệ.', 'warning');
      return;
    }

    setButtonLoading(btn, true, 'Đang lưu...');
    try {
      await saveSubmissionGrade(state.teacherSession.token, {
        fileId: state.editingSubmission.fileId,
        score,
        maxScore,
        teacherNote
      });
      closeTeacherGradeModal();
      showToast(`Đã lưu điểm cho MSSV ${state.editingSubmission.mssv}!`, 'success');
      await loadAndRenderTeacherSubmissions();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setButtonLoading(btn, false);
    }
  });

  // Cảnh báo nếu sinh viên đóng tab khi đang làm bài
  window.addEventListener('beforeunload', (e) => {
    if (state.activeExam) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
}

function init() {
  updateConnectionBadge(isGasConfigured(), isUsingHardcodedUrl());
  refreshPendingBanner();
  bindEvents();

  const savedTeacher = loadTeacherSession();
  if (savedTeacher?.token) {
    enterTeacherDashboard(savedTeacher);
  } else {
    showScreen('home');
    setActiveHomeTab('quiz');
  }
}

init();
