/**
 * Cấu hình kết nối Google Apps Script Web App.
 * Sau khi Deploy Web App theo hướng dẫn trong KE-HOACH.md (Mục 6),
 * dán đường dẫn có dạng "https://script.google.com/macros/s/.../exec" vào đây.
 */
export const DEFAULT_GAS_WEB_APP_URL = 'https://script.google.com/macros/s/AKfycbxvdkeZVDodL1j5nCcEPoxgwlcV-ax_xYG9r7GiuWP2u13_InFtqIb57AK-uh9sShAUkw/exec';

const OVERRIDE_URL_KEY = 'quiz_app_gas_url_override';

/**
 * Lấy URL Google Apps Script đang hoạt động (ưu tiên cấu hình cứng trong config.js).
 */
export function getGasUrl() {
  const configured = (DEFAULT_GAS_WEB_APP_URL || '').trim();
  if (configured && configured !== 'YOUR_GOOGLE_APPS_SCRIPT_WEB_APP_URL') {
    return configured;
  }
  try {
    return (localStorage.getItem(OVERRIDE_URL_KEY) || '').trim();
  } catch {
    return '';
  }
}

/**
 * Cho phép lưu tạm URL GAS trên trình duyệt khi chưa điền cứng vào config.js (tiện để test).
 */
export function saveOverrideGasUrl(url) {
  try {
    const cleaned = String(url || '').trim();
    if (cleaned) {
      localStorage.setItem(OVERRIDE_URL_KEY, cleaned);
    } else {
      localStorage.removeItem(OVERRIDE_URL_KEY);
    }
  } catch {
    // Bỏ qua nếu trình duyệt chặn storage
  }
}

export function isUsingHardcodedUrl() {
  const configured = (DEFAULT_GAS_WEB_APP_URL || '').trim();
  return Boolean(configured && configured !== 'YOUR_GOOGLE_APPS_SCRIPT_WEB_APP_URL');
}

export function isGasConfigured() {
  const url = getGasUrl();
  return /^https:\/\/script\.google\.com\/macros\/s\/.+\/exec/.test(url);
}
