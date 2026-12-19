import { callApi, fetchPublicSettings } from './api.js';
import { loadCachedSettings, saveCachedSettings } from './storage.js';

/* ---------- Định dạng & bảo mật hiển thị ---------- */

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
    minute: '2-digit'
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

export function $(id) {
  return document.getElementById(id);
}

/* ---------- Thông báo & trạng thái nút ---------- */

export function showToast(message, type = 'info') {
  const container = $('toast-container');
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
  }, 3800);
}

export function setButtonLoading(button, isLoading, loadingText = 'Đang xử lý...') {
  if (!button) return;
  if (isLoading) {
    if (!button.dataset.originalHtml) button.dataset.originalHtml = button.innerHTML;
    button.disabled = true;
    button.textContent = loadingText;
  } else {
    button.disabled = false;
    if (button.dataset.originalHtml) {
      button.innerHTML = button.dataset.originalHtml;
      delete button.dataset.originalHtml;
    }
  }
}

export function showBoxError(elementId, message) {
  const el = $(elementId);
  if (!el) return;
  el.textContent = message || '';
  el.classList.toggle('hidden', !message);
}

export function openModal(id) {
  $(id)?.classList.remove('hidden');
}

export function closeModal(id) {
  $(id)?.classList.add('hidden');
}

export function showScreen(screenIds, active) {
  screenIds.forEach((name) => $(`screen-${name}`)?.classList.toggle('hidden', name !== active));
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/** Nút "Hiện/Ẩn" mật khẩu: <button data-toggle-password="input-id"> */
export function bindPasswordToggles(root = document) {
  root.querySelectorAll('button[data-toggle-password]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = $(btn.dataset.togglePassword);
      if (!target) return;
      const isPassword = target.type === 'password';
      target.type = isPassword ? 'text' : 'password';
      btn.textContent = isPassword ? 'Ẩn' : 'Hiện';
    });
  });
}

/** Tab chung: các nút [data-tab-group="x"][data-tab="y"] và panel id="x-panel-y" */
export function setActiveTab(group, tabName) {
  document.querySelectorAll(`[data-tab-group="${group}"]`).forEach((btn) => {
    const active = btn.dataset.tab === tabName;
    btn.classList.toggle('tab-active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
  });
  document.querySelectorAll(`[data-tab-panel="${group}"]`).forEach((panel) => {
    panel.classList.toggle('hidden', panel.id !== `${group}-panel-${tabName}`);
  });
}

/* ---------- Cài đặt công khai (tên ứng dụng) ---------- */

export function applySiteSettings(settings, suffix = '') {
  if (!settings) return;
  if (settings.siteTitle) {
    document.querySelectorAll('[data-site-title]').forEach((el) => (el.textContent = settings.siteTitle));
    document.title = suffix ? `${suffix} • ${settings.siteTitle}` : settings.siteTitle;
  }
  if (settings.siteSubtitle !== undefined) {
    document.querySelectorAll('[data-site-subtitle]').forEach((el) => (el.textContent = settings.siteSubtitle));
  }
}

export async function loadSiteSettings(suffix = '') {
  const cached = loadCachedSettings();
  if (cached) applySiteSettings(cached, suffix);
  try {
    const fresh = await fetchPublicSettings();
    saveCachedSettings({ ...(cached || {}), ...fresh });
    applySiteSettings(fresh, suffix);
    return fresh;
  } catch {
    return cached || {};
  }
}

/* ---------- Modal đổi mật khẩu (dùng chung cho SV & GV) ---------- */

export function setupChangePasswordModal({ getToken, getMinLength, onAuthError }) {
  const form = $('form-change-password');
  if (!form) return;

  const reset = () => {
    form.reset();
    showBoxError('change-password-error', '');
  };

  document.querySelectorAll('[data-open-change-password]').forEach((btn) => {
    btn.addEventListener('click', () => {
      reset();
      const hint = $('change-password-hint');
      if (hint) hint.textContent = `Mật khẩu mới tối thiểu ${getMinLength?.() || 6} ký tự.`;
      openModal('modal-change-password');
      $('input-old-password')?.focus();
    });
  });

  $('btn-cancel-password')?.addEventListener('click', () => closeModal('modal-change-password'));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    showBoxError('change-password-error', '');
    const oldPassword = $('input-old-password').value;
    const newPassword = $('input-new-password').value;
    const confirmPassword = $('input-confirm-password').value;
    const minLength = getMinLength?.() || 6;

    if (newPassword.length < minLength) {
      showBoxError('change-password-error', `Mật khẩu mới phải có ít nhất ${minLength} ký tự.`);
      return;
    }
    if (newPassword !== confirmPassword) {
      showBoxError('change-password-error', 'Xác nhận mật khẩu mới không khớp.');
      return;
    }

    const btn = $('btn-save-password');
    setButtonLoading(btn, true, 'Đang lưu...');
    try {
      await callApi('changePassword', { token: getToken(), oldPassword, newPassword });
      closeModal('modal-change-password');
      reset();
      showToast('Đổi mật khẩu thành công!', 'success');
    } catch (err) {
      if (err.code === 'AUTH') {
        closeModal('modal-change-password');
        onAuthError?.(err);
      } else {
        showBoxError('change-password-error', err.message);
      }
    } finally {
      setButtonLoading(btn, false);
    }
  });
}

/* ---------- Đọc dữ liệu dán từ Excel (tab-separated) ---------- */

export function parsePastedTable(text, { allowComma = false } = {}) {
  return String(text || '')
    .replace(/\r/g, '')
    .split('\n')
    .map((line) => {
      if (line.includes('\t')) return line.split('\t');
      return allowComma ? line.split(/\s*[,;]\s*/) : [line];
    })
    .map((cells) => cells.map((c) => c.trim().replace(/^"(.*)"$/, '$1')))
    .filter((cells) => cells.some((c) => c !== ''));
}

export function downloadTextFile(filename, content, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
