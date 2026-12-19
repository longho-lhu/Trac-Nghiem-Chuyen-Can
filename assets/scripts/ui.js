const DISPLAY_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);
  return date.toLocaleString('vi-VN', {
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
}

export function formatDurationSeconds(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const colors = {
    info: 'bg-slate-900 text-white',
    success: 'bg-emerald-600 text-white',
    error: 'bg-rose-600 text-white',
    warning: 'bg-amber-500 text-white'
  };

  const toast = document.createElement('div');
  toast.className = `pointer-events-auto rounded-xl px-4 py-3 text-sm font-medium shadow-lg transition-opacity duration-300 ${colors[type] || colors.info}`;
  toast.textContent = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('opacity-0');
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

export function setButtonLoading(button, isLoading, loadingText = 'Đang xử lý...') {
  if (!button) return;
  if (isLoading) {
    if (!button.dataset.originalHtml) {
      button.dataset.originalHtml = button.innerHTML;
    }
    button.disabled = true;
    button.textContent = loadingText;
  } else {
    button.disabled = false;
    if (button.dataset.originalHtml) {
      button.innerHTML = button.dataset.originalHtml;
    }
  }
}

export function showScreen(screenName) {
  const screens = ['home', 'exam', 'result', 'teacher'];
  screens.forEach((name) => {
    const el = document.getElementById(`screen-${name}`);
    if (el) {
      el.classList.toggle('hidden', name !== screenName);
    }
  });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

export function setActiveHomeTab(tabName) {
  const buttons = document.querySelectorAll('.home-tab-btn');
  const panels = document.querySelectorAll('.home-tab-panel');

  buttons.forEach((btn) => {
    const active = btn.dataset.tab === tabName;
    btn.classList.toggle('text-indigo-600', active);
    btn.classList.toggle('bg-white', active);
    btn.classList.toggle('border-indigo-600', active);
    btn.classList.toggle('text-slate-600', !active);
    btn.classList.toggle('border-transparent', !active);
  });

  panels.forEach((panel) => {
    panel.classList.toggle('hidden', panel.id !== `tab-panel-${tabName}`);
  });
}

export function updateConnectionBadge(isConfigured, isHardcoded) {
  const badge = document.getElementById('gas-status-badge');
  const banner = document.getElementById('gas-setup-banner');
  if (!badge) return;

  if (isConfigured) {
    badge.className = 'hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200';
    badge.innerHTML = '<span class="w-2 h-2 rounded-full bg-emerald-500"></span><span>Đã kết nối Apps Script</span>';
    if (banner) banner.classList.add('hidden');
  } else {
    badge.className = 'hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200';
    badge.innerHTML = '<span class="w-2 h-2 rounded-full bg-amber-500"></span><span>Chưa cấu hình URL</span>';
    if (banner && !isHardcoded) banner.classList.remove('hidden');
  }
}

export function showBoxError(elementId, message) {
  const el = document.getElementById(elementId);
  if (!el) return;
  if (message) {
    el.textContent = message;
    el.classList.remove('hidden');
  } else {
    el.textContent = '';
    el.classList.add('hidden');
  }
}

export function renderExamQuestions(questions, answersMap, onSelectAnswer) {
  const container = document.getElementById('exam-questions-container');
  if (!container) return;

  if (!questions.length) {
    container.innerHTML = '<div class="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-500">Bài kiểm tra này chưa có câu hỏi nào.</div>';
    return;
  }

  container.innerHTML = questions
    .map((q, index) => {
      const selectedId = answersMap[q.id] || '';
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
          <div class="space-y-2.5">
            ${optionsHtml}
          </div>
        </article>
      `;
    })
    .join('');

  container.querySelectorAll('input[type="radio"]').forEach((radio) => {
    radio.addEventListener('change', (e) => {
      onSelectAnswer(e.target.dataset.questionId, e.target.value);
    });
  });
}

export function renderExamPalette(questions, answersMap, onJump) {
  const palette = document.getElementById('exam-palette');
  if (!palette) return;

  palette.innerHTML = questions
    .map((q, idx) => {
      const answered = Boolean(answersMap[q.id]);
      const cls = answered
        ? 'bg-indigo-600 text-white border-indigo-600 hover:bg-indigo-700'
        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100';
      return `
        <button
          type="button"
          data-jump-index="${idx}"
          class="h-10 rounded-xl border text-xs font-bold transition ${cls}"
        >
          ${idx + 1}
        </button>
      `;
    })
    .join('');

  palette.querySelectorAll('button[data-jump-index]').forEach((btn) => {
    btn.addEventListener('click', () => {
      onJump(Number(btn.dataset.jumpIndex));
    });
  });
}

export function updateExamProgress(answeredCount, totalCount) {
  const el = document.getElementById('exam-progress-text');
  if (el) {
    el.textContent = `${answeredCount} / ${totalCount} câu`;
  }
}

export function renderSubmissionSummary(payload, response) {
  const box = document.getElementById('result-summary-box');
  if (!box) return;

  box.innerHTML = `
    <div class="flex justify-between gap-4 py-1 border-b border-slate-200/70">
      <span class="text-slate-500">MSSV:</span>
      <span class="font-semibold text-slate-900">${escapeHtml(payload.mssv)}</span>
    </div>
    <div class="flex justify-between gap-4 py-1 border-b border-slate-200/70">
      <span class="text-slate-500">Bài kiểm tra:</span>
      <span class="font-semibold text-slate-900 text-right">${escapeHtml(payload.quizTitle)}</span>
    </div>
    <div class="flex justify-between gap-4 py-1 border-b border-slate-200/70">
      <span class="text-slate-500">Số câu đã trả lời:</span>
      <span class="font-semibold text-slate-900">${payload.answeredCount} / ${payload.totalQuestions} câu</span>
    </div>
    <div class="flex justify-between gap-4 py-1 border-b border-slate-200/70">
      <span class="text-slate-500">Thời gian nộp:</span>
      <span class="font-semibold text-slate-900">${escapeHtml(formatDateTime(payload.submittedAt))}</span>
    </div>
    <div class="flex justify-between gap-4 py-1">
      <span class="text-slate-500">File lưu trữ:</span>
      <span class="font-mono text-xs text-slate-700 truncate max-w-[260px]">${escapeHtml(response?.fileName || 'Đã lưu trên Drive')}</span>
    </div>
  `;
}

export function renderStudentResults(results, onOpenDetail) {
  const container = document.getElementById('student-results-list');
  if (!container) return;

  if (!results.length) {
    container.innerHTML = `
      <div class="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
        Không tìm thấy bài làm nào cho MSSV này.
      </div>
    `;
    return;
  }

  container.innerHTML = results
    .map((item, idx) => {
      const isGraded = item.status === 'graded' && item.score !== null;
      const badge = isGraded
        ? `<span class="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">Điểm: ${escapeHtml(item.score)} / ${escapeHtml(item.maxScore || 10)}</span>`
        : '<span class="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">Chờ giáo viên chấm</span>';

      const noteHtml = item.teacherNote
        ? `<p class="text-xs text-slate-600 mt-2 bg-slate-50 rounded-lg px-3 py-2 border border-slate-200"><strong>Nhận xét GV:</strong> ${escapeHtml(item.teacherNote)}</p>`
        : '';

      return `
        <div class="rounded-xl border border-slate-200 p-4 hover:border-indigo-300 transition bg-white">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 class="font-bold text-slate-900 text-sm sm:text-base">${escapeHtml(item.quizTitle || item.quizId)}</h3>
              <p class="text-xs text-slate-500 mt-0.5">
                Nộp lúc: ${escapeHtml(formatDateTime(item.submittedAt))} • Đã làm ${item.answeredCount}/${item.totalQuestions} câu
              </p>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              ${badge}
              <button
                type="button"
                data-result-index="${idx}"
                class="px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition"
              >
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
      onOpenDetail(results[Number(btn.dataset.resultIndex)]);
    });
  });
}

export function openStudentDetailModal(submission) {
  const modal = document.getElementById('modal-student-detail');
  const title = document.getElementById('student-detail-title');
  const meta = document.getElementById('student-detail-meta');
  const body = document.getElementById('student-detail-body');
  if (!modal || !title || !meta || !body) return;

  title.textContent = submission.quizTitle || submission.quizId;
  const scoreText =
    submission.status === 'graded' && submission.score !== null
      ? `Điểm: ${submission.score}/${submission.maxScore || 10}`
      : 'Trạng thái: Chờ giáo viên chấm';

  meta.textContent = `MSSV: ${submission.mssv} • Nộp lúc: ${formatDateTime(submission.submittedAt)} • ${scoreText}`;

  const answers = submission.answers || [];
  body.innerHTML = answers
    .map((ans, idx) => {
      const chosen = ans.selectedOptionId
        ? `<span class="font-semibold text-indigo-700">${escapeHtml(ans.selectedOptionText || ans.selectedOptionId)}</span>`
        : '<span class="italic text-slate-400">Chưa chọn đáp án</span>';

      return `
        <div class="rounded-xl border border-slate-200 p-4 bg-slate-50/70 space-y-1.5">
          <div class="text-xs font-bold text-slate-500">Câu ${idx + 1} (${escapeHtml(ans.questionId)})</div>
          <div class="text-sm font-semibold text-slate-900">${escapeHtml(ans.questionText || '(Không có nội dung câu hỏi)')}</div>
          <div class="text-sm text-slate-700 pt-1">
            Phương án đã chọn: ${chosen}
          </div>
        </div>
      `;
    })
    .join('');

  modal.classList.remove('hidden');
}

export function closeStudentDetailModal() {
  document.getElementById('modal-student-detail')?.classList.add('hidden');
}

export function populateTeacherQuizFilter(submissions) {
  const select = document.getElementById('teacher-filter-quiz');
  if (!select) return;

  const previous = select.value;
  const quizzes = new Map();
  submissions.forEach((sub) => {
    if (sub.quizId && !quizzes.has(sub.quizId)) {
      quizzes.set(sub.quizId, sub.quizTitle || sub.quizId);
    }
  });

  const options = ['<option value="">Tất cả bài kiểm tra</option>'];
  quizzes.forEach((title, id) => {
    options.push(`<option value="${escapeHtml(id)}">${escapeHtml(title)} (${escapeHtml(id)})</option>`);
  });

  select.innerHTML = options.join('');
  if (quizzes.has(previous)) {
    select.value = previous;
  }
}

export function renderTeacherStats(submissions) {
  const total = submissions.length;
  const graded = submissions.filter((s) => s.status === 'graded').length;
  const pending = total - graded;

  const elTotal = document.getElementById('stat-total');
  const elPending = document.getElementById('stat-pending');
  const elGraded = document.getElementById('stat-graded');
  if (elTotal) elTotal.textContent = String(total);
  if (elPending) elPending.textContent = String(pending);
  if (elGraded) elGraded.textContent = String(graded);
}

export function renderTeacherSubmissions(submissions, onOpenGrade) {
  const container = document.getElementById('teacher-submissions-container');
  if (!container) return;

  if (!submissions.length) {
    container.innerHTML = `
      <div class="p-8 text-center text-sm text-slate-500">
        Chưa có bài làm nào khớp với bộ lọc hiện tại.
      </div>
    `;
    return;
  }

  const rowsHtml = submissions
    .map((sub, idx) => {
      const isGraded = sub.status === 'graded' && sub.score !== null;
      const statusBadge = isGraded
        ? '<span class="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">Đã chấm</span>'
        : '<span class="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">Chờ chấm</span>';
      const scoreText = isGraded ? `${sub.score} / ${sub.maxScore || 10}` : '—';

      return `
        <tr class="hover:bg-slate-50 transition border-b border-slate-100 last:border-b-0">
          <td class="px-4 py-3 text-sm font-bold text-slate-900 whitespace-nowrap">${escapeHtml(sub.mssv)}</td>
          <td class="px-4 py-3 text-sm text-slate-700">
            <div class="font-medium text-slate-900">${escapeHtml(sub.quizTitle || sub.quizId)}</div>
            <div class="text-xs text-slate-400 font-mono">${escapeHtml(sub.quizId)}</div>
          </td>
          <td class="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">${escapeHtml(formatDateTime(sub.submittedAt))}</td>
          <td class="px-4 py-3 text-sm text-slate-700 whitespace-nowrap">${sub.answeredCount}/${sub.totalQuestions}</td>
          <td class="px-4 py-3 whitespace-nowrap">${statusBadge}</td>
          <td class="px-4 py-3 text-sm font-bold text-slate-900 whitespace-nowrap">${escapeHtml(scoreText)}</td>
          <td class="px-4 py-3 text-right whitespace-nowrap">
            <button
              type="button"
              data-grade-index="${idx}"
              class="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition"
            >
              ${isGraded ? 'Sửa điểm' : 'Chấm bài'}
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
            <th class="px-4 py-3">MSSV</th>
            <th class="px-4 py-3">Bài kiểm tra</th>
            <th class="px-4 py-3">Thời gian nộp</th>
            <th class="px-4 py-3">Số câu</th>
            <th class="px-4 py-3">Trạng thái</th>
            <th class="px-4 py-3">Điểm</th>
            <th class="px-4 py-3 text-right">Thao tác</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
    </div>
  `;

  container.querySelectorAll('button[data-grade-index]').forEach((btn) => {
    btn.addEventListener('click', () => {
      onOpenGrade(submissions[Number(btn.dataset.gradeIndex)]);
    });
  });
}

export function openTeacherGradeModal(submission) {
  const modal = document.getElementById('modal-teacher-grade');
  const title = document.getElementById('teacher-grade-title');
  const meta = document.getElementById('teacher-grade-meta');
  const answersEl = document.getElementById('teacher-grade-answers');
  const suggestionEl = document.getElementById('teacher-auto-suggestion');
  const scoreInput = document.getElementById('input-grade-score');
  const maxInput = document.getElementById('input-grade-max');
  const noteInput = document.getElementById('input-grade-note');

  if (!modal || !title || !meta || !answersEl) return;

  title.textContent = `Chấm bài: ${submission.mssv} — ${submission.quizTitle || submission.quizId}`;
  meta.textContent = `Nộp lúc: ${formatDateTime(submission.submittedAt)} • File: ${submission.fileName}`;

  const keyMap = submission.answerKeyMap || {};
  const hasKeys = Object.keys(keyMap).length > 0;
  const answers = submission.answers || [];
  let correctCount = 0;

  answersEl.innerHTML = answers
    .map((ans, idx) => {
      const correctId = keyMap[ans.questionId] || '';
      const selectedId = ans.selectedOptionId || '';
      let badge = '';

      if (hasKeys && correctId) {
        if (selectedId && selectedId.toUpperCase() === correctId.toUpperCase()) {
          correctCount++;
          badge = '<span class="px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">Đúng</span>';
        } else {
          badge = `<span class="px-2 py-0.5 rounded-full text-xs font-bold bg-rose-100 text-rose-800">Sai (Đáp án đúng: ${escapeHtml(correctId)})</span>`;
        }
      }

      const selectedText = selectedId
        ? `<span class="font-semibold text-slate-900">[${escapeHtml(selectedId)}] ${escapeHtml(ans.selectedOptionText || '')}</span>`
        : '<span class="italic text-slate-400">Bỏ trống</span>';

      return `
        <div class="bg-white rounded-xl border border-slate-200 p-4 space-y-1.5">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-bold text-slate-500">Câu ${idx + 1} (${escapeHtml(ans.questionId)})</span>
            ${badge}
          </div>
          <p class="text-sm font-semibold text-slate-900">${escapeHtml(ans.questionText || '')}</p>
          <p class="text-sm text-slate-700">SV chọn: ${selectedText}</p>
        </div>
      `;
    })
    .join('');

  const total = Number(submission.totalQuestions) || answers.length;
  const suggestedScore = total > 0 ? Math.round((correctCount / total) * 10 * 100) / 100 : 0;

  if (hasKeys) {
    suggestionEl.textContent = `Đối chiếu tự động từ cột G (DapAnDung): Đúng ${correctCount}/${total} câu — Gợi ý điểm: ${suggestedScore}/10.`;
    suggestionEl.classList.remove('hidden');
  } else {
    suggestionEl.classList.add('hidden');
  }

  maxInput.value = String(submission.maxScore || 10);
  if (submission.status === 'graded' && submission.score !== null) {
    scoreInput.value = String(submission.score);
  } else if (hasKeys) {
    scoreInput.value = String(suggestedScore);
  } else {
    scoreInput.value = '';
  }

  noteInput.value = submission.teacherNote || (hasKeys && submission.status !== 'graded' ? `Đúng ${correctCount}/${total} câu` : '');

  modal.classList.remove('hidden');
}

export function closeTeacherGradeModal() {
  document.getElementById('modal-teacher-grade')?.classList.add('hidden');
}
