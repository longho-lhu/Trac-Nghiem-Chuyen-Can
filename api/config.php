<?php
declare(strict_types=1);

/**
 * Cấu hình kết nối MySQL & thông số Backend PHP.
 *
 * Bạn có thể cấu hình theo 1 trong 2 cách:
 *   Cách 1 (Khuyên dùng): Dán chuỗi kết nối vào DB_CONNECTION_STRING
 *     - Dạng URL: mysql://username:password@host:3306/database_name
 *     - Hoặc dạng PDO DSN (kết hợp DB_USER & DB_PASS bên dưới)
 *   Cách 2: Điền riêng DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASS.
 *
 * Mẹo bảo mật: Nên tạo file `api/config.local.php` (đã có trong .gitignore)
 * trả về mảng ghi đè cấu hình để không đẩy mật khẩu MySQL lên Git.
 */

$config = [
    // Chuỗi kết nối MySQL (VD: 'mysql://root:123456@127.0.0.1:3306/trac_nghiem')
    // Nếu đặt biến môi trường DATABASE_URL hoặc MYSQL_URL trên hosting thì hệ thống tự đọc.
    'db_url'  => getenv('DATABASE_URL') ?: (getenv('MYSQL_URL') ?: ''),

    // Thông số kết nối rời (chỉ dùng khi db_url để trống)
    'db_host' => getenv('DB_HOST') ?: '127.0.0.1',
    'db_port' => (int) (getenv('DB_PORT') ?: 3306),
    'db_name' => getenv('DB_NAME') ?: 'trac_nghiem_chuyen_can',
    'db_user' => getenv('DB_USER') ?: 'root',
    'db_pass' => getenv('DB_PASS') ?: '',
    'db_charset' => 'utf8mb4',

    // Tài khoản giáo viên đầu tiên (chỉ tạo khi bảng giao_vien đang trống khi chạy setup.php)
    'initial_teacher' => [
        'msnv'     => 'GV001',
        'ho_ten'   => 'Quản trị viên',
        'email'    => '',
        'password' => 'DoiMatKhau@2026',
    ],

    // Khóa bảo vệ khi chạy api/setup.php qua trình duyệt (?key=...)
    // Hãy đổi chuỗi này hoặc xóa file setup.php sau khi khởi tạo xong.
    'setup_key' => getenv('SETUP_KEY') ?: 'SETUP_2026',

    // CORS: '*' nếu frontend và API khác domain; hoặc điền domain cụ thể VD 'https://quiz.truong.edu.vn'
    'cors_origin' => '*',

    // Múi giờ hệ thống
    'timezone' => 'Asia/Ho_Chi_Minh',
];

$localFile = __DIR__ . '/config.local.php';
if (is_file($localFile)) {
    $local = require $localFile;
    if (is_array($local)) {
        $config = array_replace_recursive($config, $local);
    }
}

date_default_timezone_set($config['timezone'] ?? 'Asia/Ho_Chi_Minh');

return $config;
