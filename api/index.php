<?php
declare(strict_types=1);

/**
 * Điểm vào chính (Front Controller) cho toàn bộ Backend API PHP.
 * - GET  api/index.php          -> Trả cài đặt công khai cho trang đăng nhập
 * - POST api/index.php (JSON)   -> Thực thi action tương ứng { action, token, ... }
 */

require_once __DIR__ . '/helpers.php';
require_once __DIR__ . '/auth.php';
require_once __DIR__ . '/student.php';
require_once __DIR__ . '/teacher.php';

sendCorsHeaders();

$handlers = [
    // Xác thực
    'login'            => 'handleLogin',
    'logout'           => 'handleLogout',
    'changePassword'   => 'handleChangePassword',

    // Sinh viên
    'listOpenQuizzes'  => 'handleListOpenQuizzes',
    'startQuiz'        => 'handleStartQuiz',
    'submitQuiz'       => 'handleSubmitQuiz',
    'myResults'        => 'handleMyResults',

    // Giáo viên
    'getSettings'      => 'handleGetSettings',
    'saveSettings'     => 'handleSaveSettings',
    'listQuizzes'      => 'handleListQuizzes',
    'getQuizDetail'    => 'handleGetQuizDetail',
    'saveQuiz'         => 'handleSaveQuiz',
    'setQuizStatus'    => 'handleSetQuizStatus',
    'deleteQuiz'       => 'handleDeleteQuiz',
    'listSubmissions'  => 'handleListSubmissions',
    'gradeSubmission'  => 'handleGradeSubmission',
    'autoGradeQuiz'    => 'handleAutoGradeQuiz',
    'deleteSubmission' => 'handleDeleteSubmission',
    'listAccounts'     => 'handleListAccounts',
    'addAccounts'      => 'handleAddAccounts',
    'updateAccount'    => 'handleUpdateAccount',
    'resetPassword'    => 'handleResetPassword',
    'deleteAccount'    => 'handleDeleteAccount',
];

try {
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

    if ($method === 'GET') {
        jsonResponse(['ok' => true, 'settings' => publicSettings()]);
    }

    if ($method !== 'POST') {
        jsonResponse(['ok' => false, 'error' => 'Phương thức HTTP không được hỗ trợ.', 'code' => 'METHOD'], 405);
    }

    $rawBody = file_get_contents('php://input');
    $payload = json_decode($rawBody ?: '', true);
    if (!is_array($payload)) {
        throw new AppError('Dữ liệu JSON gửi lên không hợp lệ.');
    }

    $action = cleanStr($payload['action'] ?? '');
    if ($action === '' || !isset($handlers[$action])) {
        throw new AppError('Action không hợp lệ.');
    }

    $fn = $handlers[$action];
    $result = $fn($payload);
    jsonResponse(array_merge(['ok' => true], is_array($result) ? $result : []));
} catch (AppError $e) {
    $status = $e->errorCode === 'AUTH' ? 401 : 400;
    jsonResponse(['ok' => false, 'error' => $e->getMessage(), 'code' => $e->errorCode], $status);
} catch (Throwable $e) {
    jsonResponse(['ok' => false, 'error' => 'Lỗi hệ thống: ' . $e->getMessage(), 'code' => 'SERVER'], 500);
}
