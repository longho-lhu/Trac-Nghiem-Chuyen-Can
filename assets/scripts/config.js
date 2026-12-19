/**
 * Cấu hình kết nối Google Apps Script Web App.
 * Sau khi Deploy Web App theo hướng dẫn trong KE-HOACH.md (Mục 6),
 * dán đường dẫn có dạng "https://script.google.com/macros/s/.../exec" vào đây.
 */
export const GAS_WEB_APP_URL = 'https://script.google.com/macros/s/AKfycbxvdkeZVDodL1j5nCcEPoxgwlcV-ax_xYG9r7GiuWP2u13_InFtqIb57AK-uh9sShAUkw/exec';

export function getGasUrl() {
  return (GAS_WEB_APP_URL || '').trim();
}

export function isGasConfigured() {
  return /^https:\/\/script\.google\.com\/macros\/s\/.+\/exec/.test(getGasUrl());
}
