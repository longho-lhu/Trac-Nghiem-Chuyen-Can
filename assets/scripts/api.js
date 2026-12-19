import { getGasUrl, isGasConfigured } from './config.js';

export class ApiError extends Error {
  constructor(message, code = 'ERROR') {
    super(message);
    this.code = code;
  }
}

function assertConfigured() {
  if (!isGasConfigured()) {
    throw new ApiError('Chưa cấu hình URL Google Apps Script Web App trong assets/scripts/config.js.', 'CONFIG');
  }
  return getGasUrl();
}

async function parseResponse(response) {
  const text = await response.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ApiError('Máy chủ Apps Script trả về dữ liệu không hợp lệ. Hãy kiểm tra quyền truy cập Web App là "Anyone".', 'NETWORK');
  }
  if (!data || data.ok === false) {
    throw new ApiError(data?.error || 'Yêu cầu xử lý thất bại.', data?.code || 'ERROR');
  }
  return data;
}

/** Lấy cài đặt công khai (tên ứng dụng...) cho trang đăng nhập. */
export async function fetchPublicSettings() {
  const response = await fetch(assertConfigured(), { method: 'GET', redirect: 'follow' });
  const data = await parseResponse(response);
  return data.settings || {};
}

/**
 * Gọi một action của Apps Script bằng POST text/plain
 * (tránh preflight OPTIONS vì Apps Script không hỗ trợ CORS preflight).
 */
export async function callApi(action, data = {}) {
  const url = assertConfigured();
  let response;
  try {
    response = await fetch(url, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, ...data })
    });
  } catch {
    throw new ApiError('Không kết nối được máy chủ. Vui lòng kiểm tra mạng và thử lại.', 'NETWORK');
  }
  return parseResponse(response);
}
