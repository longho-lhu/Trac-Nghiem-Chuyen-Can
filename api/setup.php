<?php
declare(strict_types=1);

/**
 * Script khởi tạo cơ sở dữ liệu MySQL (chạy 1 lần sau khi cấu hình chuỗi kết nối trong api/config.php).
 *
 * Cách chạy:
 *   - Qua CLI (khuyên dùng): php api/setup.php
 *   - Hoặc qua trình duyệt:  http://<domain>/api/setup.php?key=SETUP_2026
 *     (giá trị `setup_key` cấu hình trong api/config.php; nên xóa file này sau khi chạy xong trên production)
 */

require_once __DIR__ . '/helpers.php';

$isCli = PHP_SAPI === 'cli';

if (!$isCli) {
    header('Content-Type: application/json; charset=utf-8');
    $expectedKey = (string) (appConfig()['setup_key'] ?? '');
    $givenKey = (string) ($_GET['key'] ?? '');
    if ($expectedKey === '' || !hash_equals($expectedKey, $givenKey)) {
        http_response_code(403);
        echo json_encode(['ok' => false, 'error' => 'Sai hoặc thiếu tham số ?key= để chạy setup.'], JSON_UNESCAPED_UNICODE);
        exit;
    }
}

try {
    $pdo = db();
    $sql = file_get_contents(__DIR__ . '/schema.sql');
    if ($sql === false) {
        throw new RuntimeException('Không đọc được file api/schema.sql.');
    }

    // Bỏ dòng chú thích -- rồi tách từng câu lệnh CREATE TABLE
    $cleanSql = preg_replace('/^\s*--.*$/m', '', $sql) ?? $sql;
    $statements = array_filter(
        array_map('trim', preg_split('/;\s*(?:\r?\n|$)/', $cleanSql)),
        static fn ($s) => $s !== ''
    );
    foreach ($statements as $stmt) {
        $pdo->exec($stmt);
    }

    // Khởi tạo cài đặt mặc định (chỉ thêm các key còn thiếu)
    $insSet = $pdo->prepare('INSERT IGNORE INTO cai_dat (key_name, value, mo_ta) VALUES (:k, :v, :m)');
    foreach (DEFAULT_SETTINGS as $def) {
        $insSet->execute([':k' => $def[0], ':v' => $def[1], ':m' => $def[2]]);
    }

    // Tạo tài khoản giáo viên đầu tiên nếu bảng giao_vien đang trống
    $teacherCreated = false;
    $initTeacher = appConfig()['initial_teacher'] ?? [];
    if ((int) $pdo->query('SELECT COUNT(*) FROM giao_vien')->fetchColumn() === 0 && !empty($initTeacher['msnv'])) {
        $insTeacher = $pdo->prepare(
            "INSERT INTO giao_vien (msnv, ho_ten, email, password_hash, trang_thai)
             VALUES (:msnv, :hoten, :email, :hash, 'ACTIVE')"
        );
        $insTeacher->execute([
            ':msnv'  => $initTeacher['msnv'],
            ':hoten' => $initTeacher['ho_ten'] ?? 'Quản trị viên',
            ':email' => $initTeacher['email'] ?? '',
            ':hash'  => password_hash((string) ($initTeacher['password'] ?? 'DoiMatKhau@2026'), PASSWORD_DEFAULT),
        ]);
        $teacherCreated = true;
    }

    // Tạo bài kiểm tra mẫu (CLOSED) nếu bảng bai_kiem_tra đang trống
    $sampleCreated = false;
    if ((int) $pdo->query('SELECT COUNT(*) FROM bai_kiem_tra')->fetchColumn() === 0) {
        $pdo->exec(
            "INSERT INTO bai_kiem_tra (id, title, description, pass, trang_thai)
             VALUES ('mau-01', 'Bài kiểm tra mẫu', 'Kiến thức HTML & CSS cơ bản', 'MAU01@2026', 'CLOSED')"
        );
        $insQ = $pdo->prepare(
            'INSERT INTO cau_hoi (quiz_id, id, thu_tu, question, opt_a, opt_b, opt_c, opt_d, dap_an_dung)
             VALUES (:qid, :id, :ord, :q, :a, :b, :c, :d, :ans)'
        );
        $insQ->execute([
            ':qid' => 'mau-01', ':id' => 'q1', ':ord' => 1,
            ':q' => 'Thẻ nào tạo tiêu đề lớn nhất?',
            ':a' => '<h1>', ':b' => '<head>', ':c' => '<title>', ':d' => '<header>', ':ans' => 'A',
        ]);
        $insQ->execute([
            ':qid' => 'mau-01', ':id' => 'q2', ':ord' => 2,
            ':q' => 'CSS viết tắt của từ nào?',
            ':a' => 'Cascading Style Sheets', ':b' => 'Color Style System',
            ':c' => 'Creative Style Sheet', ':d' => 'Computer Style Sheet', ':ans' => 'A',
        ]);
        $sampleCreated = true;
    }

    $result = [
        'ok'             => true,
        'message'        => 'Khởi tạo cơ sở dữ liệu MySQL thành công!',
        'teacherCreated' => $teacherCreated ? ($initTeacher['msnv'] ?? '') : 'Đã có tài khoản giáo viên',
        'sampleCreated'  => $sampleCreated,
    ];

    if ($isCli) {
        echo $result['message'] . PHP_EOL;
        if ($teacherCreated) {
            echo 'Tài khoản GV đầu tiên: ' . $initTeacher['msnv'] . ' / ' . $initTeacher['password'] . PHP_EOL;
        }
    } else {
        echo json_encode($result, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
    }
} catch (Throwable $e) {
    if ($isCli) {
        fwrite(STDERR, 'Lỗi khởi tạo DB: ' . $e->getMessage() . PHP_EOL);
        exit(1);
    }
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => $e->getMessage()], JSON_UNESCAPED_UNICODE);
}
