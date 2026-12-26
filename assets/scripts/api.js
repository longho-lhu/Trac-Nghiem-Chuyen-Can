import { getApiUrl } from './config.js';

export class ApiError extends Error {
  constructor(message, code = 'ERROR') {
    super(message);
    this.code = code;
  }
}

async function parseResponse(response) {
  const text = await response.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ApiError('Máy chủ PHP API trả về dữ liệu không hợp lệ. Hãy kiểm tra kết nối MySQL và cấu hình PHP.', 'NETWORK');
  }
  if (!data || data.ok === false) {
    throw new ApiError(data?.error || 'Yêu cầu xử lý thất bại.', data?.code || 'ERROR');
  }
  return data;
}

/** Lấy cài đặt công khai (tên ứng dụng...) cho trang đăng nhập. */
export async function fetchPublicSettings() {
  const response = await fetch(getApiUrl(), { method: 'GET' });
  const data = await parseResponse(response);
  return data.settings || {};
}

/** Gọi một action của Backend PHP API bằng POST JSON. */
export async function callApi(action, data = {}) {
  let response;
  try {
    response = await fetch(getApiUrl(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json;charset=utf-8' },
      body: JSON.stringify({ action, ...data })
    });
  } catch {
    throw new ApiError('Không kết nối được máy chủ API. Vui lòng kiểm tra kết nối mạng và web server PHP.', 'NETWORK');
  }
  return parseResponse(response);
}
