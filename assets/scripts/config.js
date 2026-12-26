/**
 * Cấu hình đường dẫn Backend API PHP.
 * Mặc định sử dụng đường dẫn tương đối `api/index.php` (chạy cùng thư mục web server PHP).
 * Nếu tách frontend và backend khác domain, điền URL đầy đủ (VD: 'https://api.truong.edu.vn/api/index.php').
 */
export const API_BASE_URL = 'api/index.php';

export function getApiUrl() {
  return (API_BASE_URL || 'api/index.php').trim();
}
