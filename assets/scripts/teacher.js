import { isGasConfigured } from './config.js';
import { callApi } from './api.js';
import { clearSession, loadSession, saveCachedSettings, saveSession } from './storage.js';
import {
  $,
  applySiteSettings,
  bindPasswordToggles,
  closeModal,
  escapeHtml,
  formatDateTime,
  loadSiteSettings,
  openModal,
  parsePastedTable,
  setActiveTab,
  setButtonLoading,
  setupChangePasswordModal,
  showBoxError,
  showScreen,
  showToast
} from './common.js';

const SCREENS = ['login', 'dashboard'];

const state = {
  session: null,
  settings: {},
  submissions: [],
  quizzes: [],
  accountRole: 'student',
  accounts: [],
  editingSubmission: null,
  editingQuizOriginalId: '',
  editingAccountId: ''
};

/* ---------- Phiên đăng nhập ---------- */

function handleAuthExpired(err) {
  state.session = null;
  clearSession('teacher');
  updateHeaderUser();
  showScreen(SCREENS, 'login');
  showToast(err?.message || 'Phiên đăng nhập giáo viên đã hết hạn.', 'warning');
}

function updateHeaderUser() {
  const userBox = $('teacher-header-user');
  if (state.session?.user) {
    $('header-teacher-name').textContent = state.session.user.hoTen || state.session.user.id;
    $('header-teacher-msnv').textContent = `MSNV: ${state.session.user.id}`;
    userBox?.classList.remove('hidden');
    userBox?.classList.add('flex');
  } else {
    userBox?.classList.add('hidden');
    userBox?.classList.remove('flex');
  }
}

async function enterDashboard(session) {
  state.session = session;
  saveSession('teacher', session);
  updateHeaderUser();
  showScreen(SCREENS, 'dashboard');
  setActiveTab('teacher', 'grading');
  await refreshAllData();
}

async function logoutTeacher() {
  const token = state.session?.token;
  state.session = null;
  clearSession('teacher');
  updateHeaderUser();
  showScreen(SCREENS, 'login');
  if (token) callApi('logout', { token }).catch(() => {});
  showToast('Đã đăng xuất.', 'info');
}

async function apiTeacher(action, data = {}) {
  try {
    return await callApi(action, { token: state.session?.token, ...data });
  } catch (err) {
    if (err.code === 'AUTH') handleAuthExpired(err);
    throw err;
  }
}

/* ---------- Tải toàn bộ dữ liệu ---------- */

async function refreshAllData() {
  if (!state.session?.token) return;
  const btn = $('btn-teacher-refresh');
  setButtonLoading(btn, true, 'Đang tải...');
  try {
    const [subRes, quizRes, accRes, setRes] = await Promise.all([
      apiTeacher('listSubmissions'),
      apiTeacher('listQuizzes'),
      apiTeacher('listAccounts', { role: state.accountRole }),
      apiTeacher('getSettings')
    ]);
    state.submissions = subRes.submissions || [];
    state.quizzes = quizRes.quizzes || [];
    state.accounts = accRes.accounts || [];
    state.settings = setRes.settings || {};

    applySiteSettings(state.settings, 'Quản Lý Giáo Viên');
    saveCachedSettings(state.settings);

    populateQuizFilter();
    renderSubmissions();
    renderQuizzes();
    renderAccounts();
    populateSettingsForm();
  } catch (err) {
    if (err.code !== 'AUTH') showToast(err.message, 'error');
  } finally {
    setButtonLoading(btn, false);
  }
}

/* ============================================================
 * TAB 1: CHẤM BÀI
 * ============================================================ */

function populateQuizFilter() {
  const select = $('filter-sub-quiz');
  if (!select) return;
  const prev = select.value;
  const map = new Map();
  state.quizzes.forEach((q) => map.set(q.id, q.title || q.id));
  state.submissions.forEach((s) => {
    if (s.quizId && !map.has(s.quizId)) map.set(s.quizId, s.quizTitle || s.quizId);
  });

  const opts = ['<option value="">Tất cả bài kiểm tra</option>'];
  map.forEach((title, id) => {
    opts.push(`<option value="${escapeHtml(id)}">${escapeHtml(title)} (${escapeHtml(id)})</option>`);
  });
  select.innerHTML = opts.join('');
  if (map.has(prev)) select.value = prev;
}

function renderSubmissions() {
  const quizId = $('filter-sub-quiz')?.value || '';
  const query = ($('filter-sub-search')?.value || '').trim().toLowerCase();
  const status = $('filter-sub-status')?.value || '';

  const filtered = state.submissions.filter((s) => {
    if (quizId && s.quizId !== quizId) return false;
    if (status && (s.status || 'pending') !== status) return false;
    if (query) {
      const hay = `${s.mssv || ''} ${s.hoTen || ''}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  const total = filtered.length;
  const graded = filtered.filter((s) => s.status === 'graded').length;
  $('stat-total').textContent = String(total);
  $('stat-pending').textContent = String(total - graded);
  $('stat-graded').textContent = String(graded);
  $('btn-auto-grade').disabled = !quizId;

  const container = $('submissions-table-container');
  if (!filtered.length) {
    container.innerHTML = '<div class="p-8 text-center text-sm text-slate-500">Chưa có bài làm nào khớp bộ lọc.</div>';
    return;
  }

  const rows = filtered
    .map((sub, idx) => {
      const isGraded = sub.status === 'graded' && sub.score !== null;
      const badge = isGraded
        ? '<span class="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">Đã chấm</span>'
        : '<span class="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">Chờ chấm</span>';
      const scoreText = isGraded ? `${sub.score} / ${sub.maxScore || 10}` : '—';

      return `
        <tr class="hover:bg-slate-50 border-b border-slate-100 last:border-b-0">
          <td class="px-4 py-3 text-sm">
            <div class="font-bold text-slate-900">${escapeHtml(sub.mssv)}</div>
            <div class="text-xs text-slate-500">${escapeHtml(sub.hoTen || '')}</div>
          </td>
          <td class="px-4 py-3 text-sm">
            <div class="font-medium text-slate-900">${escapeHtml(sub.quizTitle || sub.quizId)}</div>
            <div class="text-xs text-slate-400 font-mono">${escapeHtml(sub.quizId)}</div>
          </td>
          <td class="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">${escapeHtml(formatDateTime(sub.submittedAt))}</td>
          <td class="px-4 py-3 text-sm text-slate-700 whitespace-nowrap">${sub.answeredCount}/${sub.totalQuestions}</td>
          <td class="px-4 py-3 whitespace-nowrap">${badge}</td>
          <td class="px-4 py-3 text-sm font-bold text-slate-900 whitespace-nowrap">${escapeHtml(scoreText)}</td>
          <td class="px-4 py-3 text-right whitespace-nowrap space-x-1">
            <button type="button" data-grade-idx="${idx}" class="btn btn-primary btn-sm">
              ${isGraded ? 'Sửa điểm' : 'Chấm bài'}
            </button>
            <button type="button" data-del-sub="${escapeHtml(sub.submissionId)}" class="btn btn-danger-soft btn-sm">
              Xóa
            </button>
          </td>
        </tr>
      `;
    })
    .join('');

  container.innerHTML = `
    <div class="overflow-x-auto">
      <table class="w-full text-left border-collapse">
        <thead>
          <tr class="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <th class="px-4 py-3">Sinh viên</th>
            <th class="px-4 py-3">Bài kiểm tra</th>
            <th class="px-4 py-3">Thời gian nộp</th>
            <th class="px-4 py-3">Số câu</th>
            <th class="px-4 py-3">Trạng thái</th>
            <th class="px-4 py-3">Điểm</th>
            <th class="px-4 py-3 text-right">Thao tác</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  `;

  container.querySelectorAll('button[data-grade-idx]').forEach((btn) => {
    btn.addEventListener('click', () => openGradeModal(filtered[Number(btn.dataset.gradeIdx)]));
  });

  container.querySelectorAll('button[data-del-sub]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const submissionId = btn.dataset.delSub;
      if (!confirm('Xóa bài làm này khỏi database? Hành động không thể hoàn tác.')) return;
      try {
        await apiTeacher('deleteSubmission', { submissionId });
        state.submissions = state.submissions.filter((s) => s.submissionId !== submissionId);
        renderSubmissions();
        showToast('Đã xóa bài làm.', 'success');
      } catch (err) {
        if (err.code !== 'AUTH') showToast(err.message, 'error');
      }
    });
  });
}

function openGradeModal(submission) {
  if (!submission) return;
  state.editingSubmission = submission;

  $('grade-modal-title').textContent = `Chấm bài: ${submission.mssv}${submission.hoTen ? ' — ' + submission.hoTen : ''}`;
  $('grade-modal-meta').textContent = `${submission.quizTitle || submission.quizId} • Nộp lúc: ${formatDateTime(submission.submittedAt)}`;

  const keyMap = submission.answerKeyMap || {};
  const hasKeys = Object.keys(keyMap).length > 0;
  const answers = submission.answers || [];
  let correctCount = 0;

  $('grade-modal-answers').innerHTML = answers
    .map((ans, idx) => {
      const correctId = keyMap[ans.questionId] || '';
      const selectedId = ans.selectedOptionId || '';
      let badge = '';
      if (hasKeys && correctId) {
        if (selectedId && selectedId.toUpperCase() === correctId.toUpperCase()) {
          correctCount++;
          badge = '<span class="px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">Đúng</span>';
        } else {
          badge = `<span class="px-2 py-0.5 rounded-full text-xs font-bold bg-rose-100 text-rose-800">Sai (Đáp án: ${escapeHtml(correctId)})</span>`;
        }
      }
      const chosen = selectedId
        ? `<span class="font-semibold text-slate-900">[${escapeHtml(selectedId)}] ${escapeHtml(ans.selectedOptionText || '')}</span>`
        : '<span class="italic text-slate-400">Bỏ trống</span>';

      return `
        <div class="bg-white rounded-xl border border-slate-200 p-4 space-y-1.5">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-bold text-slate-500">Câu ${idx + 1} (${escapeHtml(ans.questionId)})</span>
            ${badge}
          </div>
          <p class="text-sm font-semibold text-slate-900">${escapeHtml(ans.questionText || '')}</p>
          <p class="text-sm text-slate-700">SV chọn: ${chosen}</p>
        </div>
      `;
    })
    .join('');

  const total = Number(submission.totalQuestions) || answers.length;
  const maxScore = Number(submission.maxScore) || state.settings.defaultMaxScore || 10;
  const suggested = total > 0 ? Math.round((correctCount / total) * maxScore * 100) / 100 : 0;

  const sugEl = $('grade-auto-suggestion');
  if (hasKeys) {
    sugEl.textContent = `Đối chiếu tự động: Đúng ${correctCount}/${total} câu — Gợi ý điểm: ${suggested}/${maxScore}.`;
    sugEl.classList.remove('hidden');
  } else {
    sugEl.classList.add('hidden');
  }

  $('grade-max').value = String(maxScore);
  if (submission.status === 'graded' && submission.score !== null) {
    $('grade-score').value = String(submission.score);
  } else if (hasKeys) {
    $('grade-score').value = String(suggested);
  } else {
    $('grade-score').value = '';
  }
  $('grade-note').value = submission.teacherNote || (hasKeys && submission.status !== 'graded' ? `Đúng ${correctCount}/${total} câu` : '');

  openModal('modal-teacher-grade');
}

/* ============================================================
 * TAB 2: QUẢN LÝ BÀI KIỂM TRA
 * ============================================================ */

function renderQuizzes() {
  const container = $('quizzes-list-container');
  if (!state.quizzes.length) {
    container.innerHTML = '<div class="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">Chưa có bài kiểm tra nào. Bấm <strong>+ Tạo bài kiểm tra</strong> để bắt đầu.</div>';
    return;
  }

  container.innerHTML = state.quizzes
    .map((q) => {
      const isOpen = q.trangThai === 'OPEN';
      const badge = isOpen
        ? '<span class="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">Đang mở</span>'
        : '<span class="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-200 text-slate-700">Đang đóng</span>';
      const durText = q.durationMinutes > 0 ? `${q.durationMinutes} phút` : 'Không giới hạn';
      const durHint = q.rawDurationMinutes === '' ? ' (mặc định)' : '';

      return `
        <div class="rounded-xl border border-slate-200 p-4 sm:p-5 bg-white flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div class="space-y-1.5 min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <h3 class="font-bold text-slate-900 text-base">${escapeHtml(q.title)}</h3>
              ${badge}
              <span class="text-xs font-mono text-slate-500 bg-slate-100 px-2 py-0.5 rounded">${escapeHtml(q.id)}</span>
            </div>
            ${q.description ? `<p class="text-xs text-slate-600">${escapeHtml(q.description)}</p>` : ''}
            <div class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
              <span>Pass: <strong class="font-mono text-slate-800">${escapeHtml(q.pass)}</strong></span>
              <span>Thời gian: <strong>${escapeHtml(durText)}</strong>${durHint}</span>
              <span>Câu hỏi: <strong>${q.questionCount}</strong> ${q.hasAnswerKey ? '(có đáp án)' : ''}</span>
              <span>Bài nộp: <strong>${q.submissionCount}</strong> (${q.pendingCount} chờ chấm)</span>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2 shrink-0">
            <button type="button" data-toggle-quiz="${escapeHtml(q.id)}" data-next-status="${isOpen ? 'CLOSED' : 'OPEN'}" class="btn ${isOpen ? 'btn-outline' : 'btn-success'} btn-sm">
              ${isOpen ? 'Đóng bài' : 'Mở bài'}
            </button>
            <button type="button" data-edit-quiz="${escapeHtml(q.id)}" class="btn btn-primary btn-sm">
              Sửa đề & câu hỏi
            </button>
            <button type="button" data-delete-quiz="${escapeHtml(q.id)}" class="btn btn-danger-soft btn-sm">
              Xóa
            </button>
          </div>
        </div>
      `;
    })
    .join('');

  container.querySelectorAll('button[data-toggle-quiz]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const quizId = btn.dataset.toggleQuiz;
      const trangThai = btn.dataset.nextStatus;
      setButtonLoading(btn, true, '...');
      try {
        await apiTeacher('setQuizStatus', { quizId, trangThai });
        showToast(trangThai === 'OPEN' ? `Đã mở bài "${quizId}".` : `Đã đóng bài "${quizId}".`, 'success');
        await refreshAllData();
      } catch (err) {
        if (err.code !== 'AUTH') showToast(err.message, 'error');
        setButtonLoading(btn, false);
      }
    });
  });

  container.querySelectorAll('button[data-edit-quiz]').forEach((btn) => {
    btn.addEventListener('click', () => openQuizEditor(btn.dataset.editQuiz));
  });

  container.querySelectorAll('button[data-delete-quiz]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const quizId = btn.dataset.deleteQuiz;
      if (!confirm(`Xóa bài kiểm tra "${quizId}" và toàn bộ câu hỏi của bài này?`)) return;
      const deleteSubmissions = confirm('Bạn có muốn xóa luôn các bài làm đã nộp của bài kiểm tra này không?\n(OK = Xóa luôn bài làm, Cancel = Giữ lại lịch sử bài làm)');
      try {
        await apiTeacher('deleteQuiz', { quizId, deleteSubmissions });
        showToast(`Đã xóa bài "${quizId}".`, 'success');
        await refreshAllData();
      } catch (err) {
        if (err.code !== 'AUTH') showToast(err.message, 'error');
      }
    });
  });
}

function updateQuestionCountLabel() {
  const count = $('qe-questions-list')?.querySelectorAll('[data-q-row]').length || 0;
  $('qe-question-count').textContent = String(count);
}

function createQuestionRowElement(item = {}) {
  const div = document.createElement('div');
  div.dataset.qRow = '1';
  div.className = 'rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3';
  div.innerHTML = `
    <div class="flex items-center justify-between gap-2">
      <div class="flex items-center gap-2 flex-1">
        <input type="text" data-q-field="id" value="${escapeHtml(item.id || '')}" placeholder="Mã câu (VD: q1)" class="input w-24 py-1 text-xs font-mono" />
        <input type="text" data-q-field="question" value="${escapeHtml(item.question || '')}" placeholder="Nội dung câu hỏi..." class="input py-1.5 text-sm flex-1" />
      </div>
      <button type="button" data-remove-q class="btn btn-danger-soft btn-sm shrink-0">Xóa</button>
    </div>
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
      <input type="text" data-q-field="A" value="${escapeHtml(item.A || '')}" placeholder="Phương án A" class="input py-1.5 text-xs" />
      <input type="text" data-q-field="B" value="${escapeHtml(item.B || '')}" placeholder="Phương án B" class="input py-1.5 text-xs" />
      <input type="text" data-q-field="C" value="${escapeHtml(item.C || '')}" placeholder="Phương án C" class="input py-1.5 text-xs" />
      <input type="text" data-q-field="D" value="${escapeHtml(item.D || '')}" placeholder="Phương án D" class="input py-1.5 text-xs" />
      <select data-q-field="DapAnDung" class="input py-1.5 text-xs">
        <option value="">Đáp án: (Không)</option>
        <option value="A">Đáp án: A</option>
        <option value="B">Đáp án: B</option>
        <option value="C">Đáp án: C</option>
        <option value="D">Đáp án: D</option>
      </select>
    </div>
  `;
  const sel = div.querySelector('[data-q-field="DapAnDung"]');
  if (sel && item.DapAnDung) sel.value = String(item.DapAnDung).toUpperCase();
  div.querySelector('[data-remove-q]')?.addEventListener('click', () => {
    div.remove();
    updateQuestionCountLabel();
  });
  return div;
}

async function openQuizEditor(quizId = '') {
  showBoxError('quiz-editor-error', '');
  $('qe-paste-box').classList.add('hidden');
  $('qe-paste-text').value = '';
  const listEl = $('qe-questions-list');
  listEl.innerHTML = '';

  if (!quizId) {
    state.editingQuizOriginalId = '';
    $('quiz-editor-title').textContent = 'Tạo bài kiểm tra mới';
    $('qe-id').value = '';
    $('qe-id').readOnly = false;
    $('qe-title').value = '';
    $('qe-description').value = '';
    $('qe-pass').value = '';
    $('qe-duration').value = '';
    $('qe-maxScore').value = '';
    $('qe-shuffle').value = '';
    $('qe-status').value = 'CLOSED';
    listEl.appendChild(createQuestionRowElement({ id: 'q1' }));
    updateQuestionCountLabel();
    openModal('modal-quiz-editor');
    return;
  }

  try {
    const res = await apiTeacher('getQuizDetail', { quizId });
    const q = res.quiz;
    state.editingQuizOriginalId = q.id;
    $('quiz-editor-title').textContent = `Chỉnh sửa bài: ${q.title}`;
    $('qe-id').value = q.id;
    $('qe-id').readOnly = true;
    $('qe-title').value = q.title;
    $('qe-description').value = q.description || '';
    $('qe-pass').value = q.pass || '';
    $('qe-duration').value = q.durationMinutes || '';
    $('qe-maxScore').value = q.maxScore || '';
    $('qe-shuffle').value = q.shuffleQuestions || '';
    $('qe-status').value = q.trangThai || 'CLOSED';

    const questions = res.questions || [];
    if (!questions.length) {
      listEl.appendChild(createQuestionRowElement({ id: 'q1' }));
    } else {
      questions.forEach((item) => {
        const optMap = {};
        (item.options || []).forEach((o) => (optMap[o.id] = o.text));
        listEl.appendChild(
          createQuestionRowElement({
            id: item.id,
            question: item.question,
            A: optMap.A || '',
            B: optMap.B || '',
            C: optMap.C || '',
            D: optMap.D || '',
            DapAnDung: item.correctOptionId || ''
          })
        );
      });
    }
    updateQuestionCountLabel();
    openModal('modal-quiz-editor');
  } catch (err) {
    if (err.code !== 'AUTH') showToast(err.message, 'error');
  }
}

/* ============================================================
 * TAB 3: QUẢN LÝ TÀI KHOẢN
 * ============================================================ */

function updateAccountRoleButtons() {
  const isStudent = state.accountRole === 'student';
  const btnS = $('btn-role-student');
  const btnT = $('btn-role-teacher');
  btnS.className = isStudent
    ? 'px-4 py-1.5 rounded-lg text-xs font-bold bg-white text-indigo-700 shadow-sm transition'
    : 'px-4 py-1.5 rounded-lg text-xs font-bold text-slate-600 hover:text-slate-900 transition';
  btnT.className = !isStudent
    ? 'px-4 py-1.5 rounded-lg text-xs font-bold bg-white text-indigo-700 shadow-sm transition'
    : 'px-4 py-1.5 rounded-lg text-xs font-bold text-slate-600 hover:text-slate-900 transition';
}

async function switchAccountRole(role) {
  state.accountRole = role;
  updateAccountRoleButtons();
  try {
    const res = await apiTeacher('listAccounts', { role });
    state.accounts = res.accounts || [];
    renderAccounts();
  } catch (err) {
    if (err.code !== 'AUTH') showToast(err.message, 'error');
  }
}

function renderAccounts() {
  const isStudent = state.accountRole === 'student';
  const query = ($('filter-account-search')?.value || '').trim().toLowerCase();
  const filtered = state.accounts.filter((a) => {
    if (!query) return true;
    const hay = `${a.id || ''} ${a.hoTen || ''} ${a.lop || ''} ${a.email || ''}`.toLowerCase();
    return hay.includes(query);
  });

  const container = $('accounts-table-container');
  if (!filtered.length) {
    container.innerHTML = `<div class="p-8 text-center text-sm text-slate-500">Chưa có tài khoản ${isStudent ? 'sinh viên' : 'giáo viên'} nào.</div>`;
    return;
  }

  const rows = filtered
    .map((acc) => {
      const active = acc.trangThai !== 'LOCKED';
      const badge = active
        ? '<span class="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">Hoạt động</span>'
        : '<span class="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-800">Đã khóa</span>';
      const extraVal = isStudent ? acc.lop || '—' : acc.email || '—';

      return `
        <tr class="hover:bg-slate-50 border-b border-slate-100 last:border-b-0">
          <td class="px-4 py-3 text-sm font-bold font-mono text-slate-900 whitespace-nowrap">${escapeHtml(acc.id)}</td>
          <td class="px-4 py-3 text-sm text-slate-800">${escapeHtml(acc.hoTen || '—')}</td>
          <td class="px-4 py-3 text-sm text-slate-600">${escapeHtml(extraVal)}</td>
          <td class="px-4 py-3 whitespace-nowrap">${badge}</td>
          <td class="px-4 py-3 text-right whitespace-nowrap space-x-1">
            <button type="button" data-edit-acc="${escapeHtml(acc.id)}" class="btn btn-outline btn-sm">Sửa</button>
            <button type="button" data-reset-acc="${escapeHtml(acc.id)}" class="btn btn-outline btn-sm">Đặt lại MK</button>
            <button type="button" data-del-acc="${escapeHtml(acc.id)}" class="btn btn-danger-soft btn-sm">Xóa</button>
          </td>
        </tr>
      `;
    })
    .join('');

  container.innerHTML = `
    <div class="overflow-x-auto">
      <table class="w-full text-left border-collapse">
        <thead>
          <tr class="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <th class="px-4 py-3">${isStudent ? 'MSSV' : 'MSNV'}</th>
            <th class="px-4 py-3">Họ và tên</th>
            <th class="px-4 py-3">${isStudent ? 'Lớp' : 'Email'}</th>
            <th class="px-4 py-3">Trạng thái</th>
            <th class="px-4 py-3 text-right">Thao tác</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  `;

  container.querySelectorAll('button[data-edit-acc]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const acc = state.accounts.find((a) => a.id === btn.dataset.editAcc);
      if (acc) openAccountModal(acc);
    });
  });

  container.querySelectorAll('button[data-reset-acc]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.resetAcc;
      const newPassword = prompt(`Nhập mật khẩu mới cho "${id}" (để trống để đặt mặc định trùng mã "${id}"):`, '');
      if (newPassword === null) return;
      try {
        await apiTeacher('resetPassword', { role: state.accountRole, id, newPassword: newPassword.trim() });
        showToast(`Đã đặt lại mật khẩu cho ${id}.`, 'success');
      } catch (err) {
        if (err.code !== 'AUTH') showToast(err.message, 'error');
      }
    });
  });

  container.querySelectorAll('button[data-del-acc]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.delAcc;
      if (!confirm(`Xóa tài khoản "${id}"?`)) return;
      try {
        await apiTeacher('deleteAccount', { role: state.accountRole, id });
        state.accounts = state.accounts.filter((a) => a.id !== id);
        renderAccounts();
        showToast(`Đã xóa tài khoản ${id}.`, 'success');
      } catch (err) {
        if (err.code !== 'AUTH') showToast(err.message, 'error');
      }
    });
  });
}

function openAccountModal(existing = null) {
  const isStudent = state.accountRole === 'student';
  state.editingAccountId = existing ? existing.id : '';
  showBoxError('account-editor-error', '');

  $('account-editor-title').textContent = existing
    ? `Sửa tài khoản ${isStudent ? 'sinh viên' : 'giáo viên'}`
    : `Thêm tài khoản ${isStudent ? 'sinh viên' : 'giáo viên'}`;
  $('ae-id-label').innerHTML = `${isStudent ? 'MSSV' : 'MSNV'} <span class="text-rose-500">*</span>`;
  $('ae-extra-label').textContent = isStudent ? 'Lớp' : 'Email';
  $('ae-extra').placeholder = isStudent ? 'VD: 22CT111' : 'VD: gv@truong.edu.vn';

  $('ae-id').value = existing ? existing.id : '';
  $('ae-id').readOnly = Boolean(existing);
  $('ae-hoTen').value = existing ? existing.hoTen || '' : '';
  $('ae-extra').value = existing ? (isStudent ? existing.lop || '' : existing.email || '') : '';
  $('ae-password').value = '';
  $('ae-status').value = existing ? existing.trangThai || 'ACTIVE' : 'ACTIVE';

  $('ae-password-group').classList.toggle('hidden', Boolean(existing));
  $('ae-status-group').classList.toggle('hidden', !existing);

  openModal('modal-account-editor');
  (existing ? $('ae-hoTen') : $('ae-id')).focus();
}

/* ============================================================
 * TAB 4: CÀI ĐẶT ỨNG DỤNG
 * ============================================================ */

function populateSettingsForm() {
  const s = state.settings;
  $('set-siteTitle').value = s.siteTitle ?? 'Kiểm Tra Trắc Nghiệm';
  $('set-siteSubtitle').value = s.siteSubtitle ?? '';
  $('set-announcement').value = s.announcement ?? '';
  $('set-defaultDurationMinutes').value = s.defaultDurationMinutes ?? 15;
  $('set-defaultMaxScore').value = s.defaultMaxScore ?? 10;
  $('set-shuffleOptions').checked = s.shuffleOptions !== false;
  $('set-defaultShuffleQuestions').checked = Boolean(s.defaultShuffleQuestions);
  $('set-allowMultipleSubmissions').checked = Boolean(s.allowMultipleSubmissions);
  $('set-showResultsToStudents').checked = s.showResultsToStudents !== false;
  $('set-autoGradeOnSubmit').checked = Boolean(s.autoGradeOnSubmit);
  $('set-minPasswordLength').value = s.minPasswordLength ?? 6;
  $('set-sessionHours').value = s.sessionHours ?? 4;
}

/* ---------- Gắn sự kiện ---------- */

function bindEvents() {
  bindPasswordToggles();

  // Chuyển 4 tab chính
  document.querySelectorAll('[data-tab-group="teacher"]').forEach((btn) => {
    btn.addEventListener('click', () => setActiveTab('teacher', btn.dataset.tab));
  });

  // Đăng nhập giáo viên
  $('form-teacher-login')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    showBoxError('teacher-login-error', '');
    const username = $('teacher-login-msnv').value.trim();
    const password = $('teacher-login-password').value;
    if (!username || !password) {
      showBoxError('teacher-login-error', 'Vui lòng nhập đầy đủ MSNV và mật khẩu.');
      return;
    }

    const btn = $('btn-teacher-login');
    setButtonLoading(btn, true, 'Đang đăng nhập...');
    try {
      const res = await callApi('login', { role: 'teacher', username, password });
      $('teacher-login-password').value = '';
      await enterDashboard({ token: res.token, expiresAt: res.expiresAt, user: res.user });
      showToast(`Xin chào, ${res.user?.hoTen || res.user?.id}!`, 'success');
    } catch (err) {
      showBoxError('teacher-login-error', err.message);
    } finally {
      setButtonLoading(btn, false);
    }
  });

  $('btn-teacher-logout')?.addEventListener('click', logoutTeacher);
  $('btn-teacher-refresh')?.addEventListener('click', refreshAllData);

  // Tab 1: Bộ lọc & chấm tự động
  ['filter-sub-quiz', 'filter-sub-status'].forEach((id) => $(id)?.addEventListener('change', renderSubmissions));
  $('filter-sub-search')?.addEventListener('input', renderSubmissions);

  $('btn-auto-grade')?.addEventListener('click', async () => {
    const quizId = $('filter-sub-quiz')?.value || '';
    if (!quizId) return;
    if (!confirm(`Chấm tự động tất cả bài chưa chấm của "${quizId}"?`)) return;
    const btn = $('btn-auto-grade');
    setButtonLoading(btn, true, 'Đang chấm...');
    try {
      const res = await apiTeacher('autoGradeQuiz', { quizId, onlyPending: true });
      showToast(`Đã chấm tự động ${res.gradedCount} bài!`, 'success');
      await refreshAllData();
    } catch (err) {
      if (err.code !== 'AUTH') showToast(err.message, 'error');
    } finally {
      setButtonLoading(btn, false);
    }
  });

  // Modal chấm điểm
  $('btn-close-grade-modal')?.addEventListener('click', () => closeModal('modal-teacher-grade'));
  $('btn-cancel-grade')?.addEventListener('click', () => closeModal('modal-teacher-grade'));
  $('form-grade-submission')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.editingSubmission) return;
    const btn = $('btn-save-grade');
    setButtonLoading(btn, true, 'Đang lưu...');
    try {
      await apiTeacher('gradeSubmission', {
        submissionId: state.editingSubmission.submissionId,
        score: Number($('grade-score').value),
        maxScore: Number($('grade-max').value) || 10,
        teacherNote: $('grade-note').value.trim()
      });
      closeModal('modal-teacher-grade');
      showToast(`Đã lưu điểm cho ${state.editingSubmission.mssv}!`, 'success');
      await refreshAllData();
    } catch (err) {
      if (err.code !== 'AUTH') showToast(err.message, 'error');
    } finally {
      setButtonLoading(btn, false);
    }
  });

  // Tab 2: Quản lý bài kiểm tra
  $('btn-new-quiz')?.addEventListener('click', () => openQuizEditor(''));
  $('btn-close-quiz-editor')?.addEventListener('click', () => closeModal('modal-quiz-editor'));
  $('btn-cancel-quiz-editor')?.addEventListener('click', () => closeModal('modal-quiz-editor'));
  $('btn-add-question-row')?.addEventListener('click', () => {
    const nextIdx = ($('qe-questions-list')?.querySelectorAll('[data-q-row]').length || 0) + 1;
    $('qe-questions-list').appendChild(createQuestionRowElement({ id: `q${nextIdx}` }));
    updateQuestionCountLabel();
  });

  $('btn-toggle-paste-questions')?.addEventListener('click', () => {
    $('qe-paste-box').classList.toggle('hidden');
  });

  $('btn-apply-paste-questions')?.addEventListener('click', () => {
    const rows = parsePastedTable($('qe-paste-text').value);
    if (!rows.length) return;
    const listEl = $('qe-questions-list');
    let count = listEl.querySelectorAll('[data-q-row]').length;
    let added = 0;

    rows.forEach((cols) => {
      // Bỏ qua dòng tiêu đề nếu có
      if (/^(id|mã|stt|question|câu hỏi)$/i.test(cols[0])) return;
      let item;
      if (cols.length >= 6 && /^[a-zA-Z0-9_.-]{1,12}$/.test(cols[0])) {
        item = { id: cols[0], question: cols[1], A: cols[2], B: cols[3], C: cols[4], D: cols[5], DapAnDung: cols[6] || '' };
      } else {
        count++;
        item = { id: `q${count}`, question: cols[0], A: cols[1], B: cols[2], C: cols[3], D: cols[4], DapAnDung: cols[5] || '' };
      }
      if (item.question) {
        listEl.appendChild(createQuestionRowElement(item));
        added++;
      }
    });

    updateQuestionCountLabel();
    $('qe-paste-text').value = '';
    $('qe-paste-box').classList.add('hidden');
    showToast(`Đã thêm ${added} câu hỏi từ bảng dán.`, 'info');
  });

  $('form-quiz-editor')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    showBoxError('quiz-editor-error', '');

    const quiz = {
      id: $('qe-id').value.trim(),
      title: $('qe-title').value.trim(),
      description: $('qe-description').value.trim(),
      pass: $('qe-pass').value.trim(),
      durationMinutes: $('qe-duration').value.trim(),
      maxScore: $('qe-maxScore').value.trim(),
      shuffleQuestions: $('qe-shuffle').value,
      trangThai: $('qe-status').value
    };

    const questions = Array.from($('qe-questions-list').querySelectorAll('[data-q-row]')).map((row) => {
      const get = (f) => row.querySelector(`[data-q-field="${f}"]`)?.value.trim() || '';
      return {
        id: get('id'),
        question: get('question'),
        A: get('A'),
        B: get('B'),
        C: get('C'),
        D: get('D'),
        DapAnDung: get('DapAnDung')
      };
    }).filter((q) => q.question);

    const btn = $('btn-save-quiz');
    setButtonLoading(btn, true, 'Đang lưu...');
    try {
      await apiTeacher('saveQuiz', {
        originalId: state.editingQuizOriginalId,
        quiz,
        questions
      });
      closeModal('modal-quiz-editor');
      showToast('Đã lưu bài kiểm tra!', 'success');
      await refreshAllData();
    } catch (err) {
      if (err.code !== 'AUTH') showBoxError('quiz-editor-error', err.message);
    } finally {
      setButtonLoading(btn, false);
    }
  });

  // Tab 3: Quản lý tài khoản
  $('btn-role-student')?.addEventListener('click', () => switchAccountRole('student'));
  $('btn-role-teacher')?.addEventListener('click', () => switchAccountRole('teacher'));
  $('filter-account-search')?.addEventListener('input', renderAccounts);
  $('btn-add-account')?.addEventListener('click', () => openAccountModal(null));
  $('btn-cancel-account')?.addEventListener('click', () => closeModal('modal-account-editor'));

  $('form-account-editor')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    showBoxError('account-editor-error', '');
    const isStudent = state.accountRole === 'student';
    const id = $('ae-id').value.trim();
    const hoTen = $('ae-hoTen').value.trim();
    const extra = $('ae-extra').value.trim();
    const btn = $('btn-save-account');
    setButtonLoading(btn, true, 'Đang lưu...');

    try {
      if (state.editingAccountId) {
        const payload = {
          role: state.accountRole,
          id: state.editingAccountId,
          hoTen,
          trangThai: $('ae-status').value
        };
        if (isStudent) payload.lop = extra;
        else payload.email = extra;
        await apiTeacher('updateAccount', payload);
        showToast('Đã cập nhật tài khoản.', 'success');
      } else {
        const item = { id, hoTen, password: $('ae-password').value.trim() };
        if (isStudent) item.lop = extra;
        else item.email = extra;
        const res = await apiTeacher('addAccounts', { role: state.accountRole, accounts: [item] });
        if (res.skipped?.length) {
          showBoxError('account-editor-error', `${res.skipped[0].id}: ${res.skipped[0].reason}`);
          return;
        }
        showToast(`Đã thêm tài khoản ${id}.`, 'success');
      }
      closeModal('modal-account-editor');
      await switchAccountRole(state.accountRole);
    } catch (err) {
      if (err.code !== 'AUTH') showBoxError('account-editor-error', err.message);
    } finally {
      setButtonLoading(btn, false);
    }
  });

  // Nhập hàng loạt tài khoản
  $('btn-bulk-accounts')?.addEventListener('click', () => {
    const isStudent = state.accountRole === 'student';
    $('bulk-accounts-title').textContent = `Nhập hàng loạt tài khoản ${isStudent ? 'sinh viên' : 'giáo viên'}`;
    $('bulk-accounts-hint').textContent = isStudent
      ? 'Mỗi dòng 1 sinh viên (dán từ Excel hoặc phân tách bằng dấu phẩy): MSSV, Họ tên, Lớp, Mật khẩu (bỏ trống mật khẩu = trùng MSSV).'
      : 'Mỗi dòng 1 giáo viên: MSNV, Họ tên, Email, Mật khẩu (bỏ trống mật khẩu = trùng MSNV).';
    $('bulk-accounts-text').value = '';
    showBoxError('bulk-accounts-error', '');
    openModal('modal-bulk-accounts');
  });
  $('btn-cancel-bulk')?.addEventListener('click', () => closeModal('modal-bulk-accounts'));

  $('form-bulk-accounts')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    showBoxError('bulk-accounts-error', '');
    const isStudent = state.accountRole === 'student';
    const rows = parsePastedTable($('bulk-accounts-text').value, { allowComma: true });
    const accounts = rows
      .filter((c) => c[0] && !/^(mssv|msnv|id|mã)$/i.test(c[0]))
      .map((c) => {
        const item = { id: c[0], hoTen: c[1] || '', password: c[3] || '' };
        if (isStudent) item.lop = c[2] || '';
        else item.email = c[2] || '';
        return item;
      });

    if (!accounts.length) {
      showBoxError('bulk-accounts-error', 'Không tìm thấy dòng tài khoản hợp lệ nào.');
      return;
    }

    const btn = $('btn-save-bulk');
    setButtonLoading(btn, true, 'Đang nhập...');
    try {
      const res = await apiTeacher('addAccounts', { role: state.accountRole, accounts });
      closeModal('modal-bulk-accounts');
      const skipMsg = res.skipped?.length ? ` (bỏ qua ${res.skipped.length} dòng trùng/lỗi)` : '';
      showToast(`Đã thêm ${res.added} tài khoản${skipMsg}.`, 'success');
      await switchAccountRole(state.accountRole);
    } catch (err) {
      if (err.code !== 'AUTH') showBoxError('bulk-accounts-error', err.message);
    } finally {
      setButtonLoading(btn, false);
    }
  });

  // Tab 4: Lưu cài đặt
  $('form-app-settings')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('btn-save-settings');
    setButtonLoading(btn, true, 'Đang lưu...');
    try {
      const payload = {
        siteTitle: $('set-siteTitle').value.trim(),
        siteSubtitle: $('set-siteSubtitle').value.trim(),
        announcement: $('set-announcement').value.trim(),
        defaultDurationMinutes: Number($('set-defaultDurationMinutes').value) || 0,
        defaultMaxScore: Number($('set-defaultMaxScore').value) || 10,
        shuffleOptions: $('set-shuffleOptions').checked,
        defaultShuffleQuestions: $('set-defaultShuffleQuestions').checked,
        allowMultipleSubmissions: $('set-allowMultipleSubmissions').checked,
        showResultsToStudents: $('set-showResultsToStudents').checked,
        autoGradeOnSubmit: $('set-autoGradeOnSubmit').checked,
        minPasswordLength: Number($('set-minPasswordLength').value) || 6,
        sessionHours: Number($('set-sessionHours').value) || 4
      };
      const res = await apiTeacher('saveSettings', { settings: payload });
      state.settings = res.settings || payload;
      applySiteSettings(state.settings, 'Quản Lý Giáo Viên');
      saveCachedSettings(state.settings);
      showToast('Đã lưu cài đặt hệ thống!', 'success');
    } catch (err) {
      if (err.code !== 'AUTH') showToast(err.message, 'error');
    } finally {
      setButtonLoading(btn, false);
    }
  });

  // Modal đổi mật khẩu dùng chung
  setupChangePasswordModal({
    getToken: () => state.session?.token,
    getMinLength: () => state.settings?.minPasswordLength || 6,
    onAuthError: handleAuthExpired
  });
}

async function init() {
  $('config-warning-banner')?.classList.toggle('hidden', isGasConfigured());
  bindEvents();
  state.settings = await loadSiteSettings('Quản Lý Giáo Viên');

  const saved = loadSession('teacher');
  if (saved?.token) {
    await enterDashboard(saved);
  } else {
    updateHeaderUser();
    showScreen(SCREENS, 'login');
  }
}

init();
