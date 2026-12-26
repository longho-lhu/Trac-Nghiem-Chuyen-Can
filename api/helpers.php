<?php
declare(strict_types=1);

require_once __DIR__ . '/db.php';

const ID_PATTERN = '/^[a-zA-Z0-9_.-]+$/';
const OPTION_IDS = ['A', 'B', 'C', 'D'];
const PUBLIC_SETTING_KEYS = ['siteTitle', 'siteSubtitle', 'minPasswordLength'];

const DEFAULT_SETTINGS = [
    ['siteTitle', 'Kiểm Tra Trắc Nghiệm', 'Tên ứng dụng hiển thị trên đầu trang'],
    ['siteSubtitle', 'Đánh giá chuyên cần', 'Dòng mô tả ngắn dưới tên ứng dụng'],
    ['announcement', '', 'Thông báo hiển thị cho sinh viên sau khi đăng nhập (để trống nếu không có)'],
    ['defaultDurationMinutes', '15', 'Thời gian làm bài mặc định (phút) khi bài kiểm tra để trống; 0 = không giới hạn'],
    ['defaultMaxScore', '10', 'Thang điểm mặc định'],
    ['defaultShuffleQuestions', 'FALSE', 'Mặc định có đảo thứ tự câu hỏi không (TRUE/FALSE)'],
    ['shuffleOptions', 'TRUE', 'Đảo thứ tự phương án A/B/C/D mỗi lượt làm bài (TRUE/FALSE)'],
    ['allowMultipleSubmissions', 'FALSE', 'Cho phép sinh viên nộp 1 bài nhiều lần (TRUE/FALSE)'],
    ['showResultsToStudents', 'TRUE', 'Cho phép sinh viên xem điểm và nhận xét sau khi chấm (TRUE/FALSE)'],
    ['autoGradeOnSubmit', 'FALSE', 'Tự động chấm ngay khi nộp nếu bài có đáp án (TRUE/FALSE)'],
    ['minPasswordLength', '6', 'Độ dài tối thiểu khi người dùng tự đổi mật khẩu'],
    ['sessionHours', '4', 'Thời gian giữ phiên đăng nhập (giờ, tối đa 6)'],
];

class AppError extends RuntimeException
{
    public string $errorCode;

    public function __construct(string $message, string $errorCode = 'ERROR')
    {
        parent::__construct($message);
        $this->errorCode = $errorCode;
    }
}

function jsonResponse(array $data, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function sendCorsHeaders(): void
{
    $origin = appConfig()['cors_origin'] ?? '*';
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, Authorization');
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
        http_response_code(204);
        exit;
    }
}

function cleanStr(mixed $v): string
{
    if ($v === null) {
        return '';
    }
    return trim((string) $v);
}

function toBool(mixed $v, bool $fallback = false): bool
{
    if (is_bool($v)) {
        return $v;
    }
    $s = strtoupper(cleanStr($v));
    if (in_array($s, ['TRUE', '1', 'YES', 'CO'], true)) {
        return true;
    }
    if (in_array($s, ['FALSE', '0', 'NO', 'KHONG'], true)) {
        return false;
    }
    return $fallback;
}

function toFloat(mixed $v, float $fallback): float
{
    $s = str_replace(',', '.', cleanStr($v));
    if ($s === '' || !is_numeric($s)) {
        return $fallback;
    }
    return (float) $s;
}

function nowMysql(): string
{
    return date('Y-m-d H:i:s');
}

function mysqlToIso(?string $dt): ?string
{
    if (!$dt) {
        return null;
    }
    try {
        return (new DateTimeImmutable($dt))->format(DateTimeInterface::ATOM);
    } catch (Throwable) {
        return $dt;
    }
}

/* ============================================================
 * CÀI ĐẶT ỨNG DỤNG
 * ============================================================ */

function getSettings(): array
{
    $raw = [];
    foreach (DEFAULT_SETTINGS as $def) {
        $raw[$def[0]] = $def[1];
    }

    $stmt = db()->query('SELECT key_name, value FROM cai_dat');
    foreach ($stmt->fetchAll() as $row) {
        $k = cleanStr($row['key_name']);
        if ($k !== '') {
            $raw[$k] = $row['value'];
        }
    }

    return [
        'siteTitle'                => cleanStr($raw['siteTitle']) ?: 'Kiểm Tra Trắc Nghiệm',
        'siteSubtitle'             => cleanStr($raw['siteSubtitle']),
        'announcement'             => cleanStr($raw['announcement']),
        'defaultDurationMinutes'   => (int) max(0, round(toFloat($raw['defaultDurationMinutes'], 15))),
        'defaultMaxScore'          => max(1.0, toFloat($raw['defaultMaxScore'], 10)),
        'defaultShuffleQuestions'  => toBool($raw['defaultShuffleQuestions'], false),
        'shuffleOptions'           => toBool($raw['shuffleOptions'], true),
        'allowMultipleSubmissions' => toBool($raw['allowMultipleSubmissions'], false),
        'showResultsToStudents'    => toBool($raw['showResultsToStudents'], true),
        'autoGradeOnSubmit'        => toBool($raw['autoGradeOnSubmit'], false),
        'minPasswordLength'        => (int) max(4, round(toFloat($raw['minPasswordLength'], 6))),
        'sessionHours'             => min(6.0, max(1.0, toFloat($raw['sessionHours'], 4))),
    ];
}

function publicSettings(): array
{
    $all = getSettings();
    $out = [];
    foreach (PUBLIC_SETTING_KEYS as $k) {
        $out[$k] = $all[$k];
    }
    return $out;
}

function saveSettings(array $values): void
{
    $stmt = db()->prepare(
        'INSERT INTO cai_dat (key_name, value, mo_ta)
         VALUES (:k, :v, :m)
         ON DUPLICATE KEY UPDATE value = VALUES(value)'
    );

    foreach (DEFAULT_SETTINGS as $def) {
        $key = $def[0];
        if (!array_key_exists($key, $values)) {
            continue;
        }
        $v = $values[$key];
        if (is_bool($v)) {
            $v = $v ? 'TRUE' : 'FALSE';
        }
        $stmt->execute([
            ':k' => $key,
            ':v' => cleanStr($v),
            ':m' => $def[2],
        ]);
    }
}

/* ============================================================
 * TÀI KHOẢN & PHIÊN ĐĂNG NHẬP
 * ============================================================ */

function accountMeta(string $role): array
{
    if ($role === 'teacher') {
        return ['table' => 'giao_vien', 'idCol' => 'msnv', 'label' => 'MSNV'];
    }
    if ($role === 'student') {
        return ['table' => 'sinh_vien', 'idCol' => 'mssv', 'label' => 'MSSV'];
    }
    throw new AppError('Loại tài khoản không hợp lệ.');
}

function findAccount(string $role, string $id): ?array
{
    $meta = accountMeta($role);
    $stmt = db()->prepare("SELECT * FROM `{$meta['table']}` WHERE `{$meta['idCol']}` = :id LIMIT 1");
    $stmt->execute([':id' => cleanStr($id)]);
    $row = $stmt->fetch();
    return $row ?: null;
}

function publicAccount(string $role, array $row): array
{
    $meta = accountMeta($role);
    $out = [
        'id'         => cleanStr($row[$meta['idCol']]),
        'hoTen'      => cleanStr($row['ho_ten']),
        'trangThai'  => strtoupper(cleanStr($row['trang_thai'])) ?: 'ACTIVE',
        'ngayTao'    => mysqlToIso($row['ngay_tao'] ?? null) ?? '',
        'capNhatLuc' => mysqlToIso($row['cap_nhat_luc'] ?? null) ?? '',
    ];
    if ($role === 'student') {
        $out['lop'] = cleanStr($row['lop'] ?? '');
    }
    if ($role === 'teacher') {
        $out['email'] = cleanStr($row['email'] ?? '');
    }
    return $out;
}

function isAccountActive(array $row): bool
{
    $status = strtoupper(cleanStr($row['trang_thai'] ?? 'ACTIVE'));
    return $status === '' || $status === 'ACTIVE';
}

function createSession(string $role, array $row): array
{
    $meta = accountMeta($role);
    $settings = getSettings();
    $seconds = (int) round($settings['sessionHours'] * 3600);
    $token = bin2hex(random_bytes(32));
    $expiresAt = date('Y-m-d H:i:s', time() + $seconds);

    // Dọn các phiên đã hết hạn
    db()->exec('DELETE FROM sessions WHERE expires_at < NOW()');

    $stmt = db()->prepare(
        'INSERT INTO sessions (token, role, user_id, ho_ten, expires_at)
         VALUES (:token, :role, :uid, :ho_ten, :exp)'
    );
    $stmt->execute([
        ':token'  => $token,
        ':role'   => $role,
        ':uid'    => cleanStr($row[$meta['idCol']]),
        ':ho_ten' => cleanStr($row['ho_ten']),
        ':exp'    => $expiresAt,
    ]);

    return [
        'token'     => $token,
        'expiresAt' => mysqlToIso($expiresAt),
    ];
}

function requireAuth(array $payload, ?string $expectedRole = null): array
{
    $token = cleanStr($payload['token'] ?? '');
    if ($token === '') {
        throw new AppError('Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.', 'AUTH');
    }

    $stmt = db()->prepare('SELECT * FROM sessions WHERE token = :t AND expires_at >= NOW() LIMIT 1');
    $stmt->execute([':t' => $token]);
    $session = $stmt->fetch();

    if (!$session || ($expectedRole !== null && $session['role'] !== $expectedRole)) {
        throw new AppError('Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.', 'AUTH');
    }

    $row = findAccount($session['role'], $session['user_id']);
    if (!$row || !isAccountActive($row)) {
        $del = db()->prepare('DELETE FROM sessions WHERE token = :t');
        $del->execute([':t' => $token]);
        throw new AppError('Tài khoản không còn hoạt động. Vui lòng liên hệ giáo viên.', 'AUTH');
    }

    return [
        'session' => [
            'role'  => $session['role'],
            'id'    => $session['user_id'],
            'hoTen' => $session['ho_ten'],
        ],
        'row' => $row,
    ];
}

/* ============================================================
 * BÀI KIỂM TRA, CÂU HỎI & BÀI LÀM
 * ============================================================ */

function findQuiz(string $quizId): ?array
{
    $stmt = db()->prepare('SELECT * FROM bai_kiem_tra WHERE id = :id LIMIT 1');
    $stmt->execute([':id' => cleanStr($quizId)]);
    $row = $stmt->fetch();
    return $row ?: null;
}

function resolveQuiz(array $row, array $settings): array
{
    $duration = $row['duration_minutes'] === null
        ? $settings['defaultDurationMinutes']
        : max(0, (int) $row['duration_minutes']);

    $shuffle = $row['shuffle_questions'] === null
        ? $settings['defaultShuffleQuestions']
        : ((int) $row['shuffle_questions'] === 1);

    $maxScore = $row['max_score'] === null
        ? $settings['defaultMaxScore']
        : max(1.0, (float) $row['max_score']);

    return [
        'id'               => cleanStr($row['id']),
        'title'            => cleanStr($row['title']) ?: cleanStr($row['id']),
        'description'      => cleanStr($row['description']),
        'durationMinutes'  => $duration,
        'shuffleQuestions' => $shuffle,
        'maxScore'         => $maxScore,
        'trangThai'        => strtoupper(cleanStr($row['trang_thai'])) === 'OPEN' ? 'OPEN' : 'CLOSED',
    ];
}

function quizQuestions(string $quizId, bool $includeKey = false): array
{
    $stmt = db()->prepare(
        'SELECT id, question, opt_a, opt_b, opt_c, opt_d, dap_an_dung
         FROM cau_hoi
         WHERE quiz_id = :qid
         ORDER BY thu_tu ASC, id ASC'
    );
    $stmt->execute([':qid' => cleanStr($quizId)]);
    $rows = $stmt->fetchAll();

    $out = [];
    foreach ($rows as $idx => $r) {
        $qText = cleanStr($r['question']);
        if ($qText === '') {
            continue;
        }
        $options = [];
        $map = ['A' => $r['opt_a'], 'B' => $r['opt_b'], 'C' => $r['opt_c'], 'D' => $r['opt_d']];
        foreach (OPTION_IDS as $oid) {
            $t = cleanStr($map[$oid] ?? '');
            if ($t !== '') {
                $options[] = ['id' => $oid, 'text' => $t];
            }
        }
        if (count($options) < 2) {
            continue;
        }
        $item = [
            'id'       => cleanStr($r['id']) ?: ('q' . ($idx + 1)),
            'question' => $qText,
            'options'  => $options,
        ];
        if ($includeKey) {
            $item['correctOptionId'] = strtoupper(cleanStr($r['dap_an_dung']));
        }
        $out[] = $item;
    }
    return $out;
}

function answerKeyMap(string $quizId): array
{
    $map = [];
    foreach (quizQuestions($quizId, true) as $q) {
        if (!empty($q['correctOptionId'])) {
            $map[$q['id']] = $q['correctOptionId'];
        }
    }
    return $map;
}

function parseSubmission(array $row, bool $includeAnswers = true): array
{
    $out = [
        'submissionId'   => cleanStr($row['submission_id']),
        'quizId'         => cleanStr($row['quiz_id']),
        'quizTitle'      => cleanStr($row['quiz_title']),
        'mssv'           => cleanStr($row['mssv']),
        'hoTen'          => cleanStr($row['ho_ten']),
        'startedAt'      => cleanStr($row['started_at']),
        'submittedAt'    => mysqlToIso($row['submitted_at'] ?? null) ?? '',
        'totalQuestions' => (int) ($row['total_questions'] ?? 0),
        'answeredCount'  => (int) ($row['answered_count'] ?? 0),
        'status'         => cleanStr($row['status']) ?: 'pending',
        'score'          => $row['score'] === null ? null : (float) $row['score'],
        'maxScore'       => (float) ($row['max_score'] ?? 10),
        'teacherNote'    => cleanStr($row['teacher_note']),
        'gradedAt'       => mysqlToIso($row['graded_at'] ?? null),
        'gradedBy'       => $row['graded_by'] !== null ? cleanStr($row['graded_by']) : null,
    ];
    if ($includeAnswers) {
        $decoded = json_decode((string) ($row['answers_json'] ?? '[]'), true);
        $out['answers'] = is_array($decoded) ? $decoded : [];
    }
    return $out;
}

function gradeAnswers(array $answers, array $keyMap, int $total, float $maxScore): array
{
    $correct = 0;
    foreach ($answers as $a) {
        $qid = cleanStr($a['questionId'] ?? '');
        $sel = strtoupper(cleanStr($a['selectedOptionId'] ?? ''));
        if ($qid !== '' && isset($keyMap[$qid]) && $sel === $keyMap[$qid]) {
            $correct++;
        }
    }
    $score = $total > 0 ? round(($correct / $total) * $maxScore, 2) : 0.0;
    return ['correct' => $correct, 'score' => $score];
}
