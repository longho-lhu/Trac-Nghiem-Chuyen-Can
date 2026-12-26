<?php
declare(strict_types=1);

require_once __DIR__ . '/helpers.php';

function checkLoginThrottle(string $role, string $username): string
{
    $key = 'fail_' . $role . '_' . strtolower(cleanStr($username));
    $stmt = db()->prepare('SELECT fail_count, locked_until FROM login_attempts WHERE throttle_key = :k LIMIT 1');
    $stmt->execute([':k' => $key]);
    $row = $stmt->fetch();

    if ($row) {
        if (strtotime((string) $row['locked_until']) < time()) {
            $del = db()->prepare('DELETE FROM login_attempts WHERE throttle_key = :k');
            $del->execute([':k' => $key]);
        } elseif ((int) $row['fail_count'] >= 5) {
            throw new AppError('Bạn đã nhập sai quá 5 lần. Vui lòng thử lại sau 5 phút.');
        }
    }

    return $key;
}

function recordLoginFailure(string $key): void
{
    $lockedUntil = date('Y-m-d H:i:s', time() + 300);
    $stmt = db()->prepare(
        'INSERT INTO login_attempts (throttle_key, fail_count, locked_until)
         VALUES (:k, 1, :lu)
         ON DUPLICATE KEY UPDATE
           fail_count = IF(locked_until < NOW(), 1, fail_count + 1),
           locked_until = :lu2'
    );
    $stmt->execute([':k' => $key, ':lu' => $lockedUntil, ':lu2' => $lockedUntil]);
}

function clearLoginThrottle(string $key): void
{
    $stmt = db()->prepare('DELETE FROM login_attempts WHERE throttle_key = :k');
    $stmt->execute([':k' => $key]);
}

function handleLogin(array $p): array
{
    $role = (($p['role'] ?? '') === 'teacher') ? 'teacher' : 'student';
    $meta = accountMeta($role);
    $username = cleanStr($p['username'] ?? '');
    $password = (string) ($p['password'] ?? '');

    if ($username === '' || $password === '') {
        throw new AppError('Vui lòng nhập đầy đủ ' . $meta['label'] . ' và mật khẩu.');
    }

    $throttleKey = checkLoginThrottle($role, $username);
    $row = findAccount($role, $username);

    if (!$row || !password_verify($password, (string) $row['password_hash'])) {
        recordLoginFailure($throttleKey);
        throw new AppError('Sai ' . $meta['label'] . ' hoặc mật khẩu.');
    }

    if (!isAccountActive($row)) {
        throw new AppError('Tài khoản đang bị khóa. Vui lòng liên hệ giáo viên.');
    }

    clearLoginThrottle($throttleKey);
    $sess = createSession($role, $row);
    $user = array_merge(['role' => $role], publicAccount($role, $row));

    return [
        'token'     => $sess['token'],
        'expiresAt' => $sess['expiresAt'],
        'user'      => $user,
    ];
}

function handleLogout(array $p): array
{
    $token = cleanStr($p['token'] ?? '');
    if ($token !== '') {
        $stmt = db()->prepare('DELETE FROM sessions WHERE token = :t');
        $stmt->execute([':t' => $token]);
    }
    return [];
}

function handleChangePassword(array $p): array
{
    $auth = requireAuth($p, null);
    $role = $auth['session']['role'];
    $row = $auth['row'];
    $meta = accountMeta($role);
    $settings = getSettings();

    $oldPassword = (string) ($p['oldPassword'] ?? '');
    $newPassword = (string) ($p['newPassword'] ?? '');

    if (!password_verify($oldPassword, (string) $row['password_hash'])) {
        throw new AppError('Mật khẩu hiện tại không đúng.');
    }
    if (mb_strlen($newPassword, 'UTF-8') < $settings['minPasswordLength']) {
        throw new AppError('Mật khẩu mới phải có ít nhất ' . $settings['minPasswordLength'] . ' ký tự.');
    }
    if ($newPassword === $oldPassword) {
        throw new AppError('Mật khẩu mới phải khác mật khẩu hiện tại.');
    }

    $newHash = password_hash($newPassword, PASSWORD_DEFAULT);
    $stmt = db()->prepare("UPDATE `{$meta['table']}` SET password_hash = :h WHERE `{$meta['idCol']}` = :id");
    $stmt->execute([
        ':h'  => $newHash,
        ':id' => $auth['session']['id'],
    ]);

    return [];
}
