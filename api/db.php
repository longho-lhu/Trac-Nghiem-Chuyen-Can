<?php
declare(strict_types=1);

/**
 * Kết nối MySQL qua PDO.
 * Hỗ trợ chuỗi kết nối dạng URI: mysql://user:pass@host:3306/dbname?ssl-mode=REQUIRED
 * hoặc PDO DSN: mysql:host=...;port=3306;dbname=...;charset=utf8mb4
 */

function appConfig(): array
{
    static $cfg = null;
    if ($cfg === null) {
        $cfg = require __DIR__ . '/config.php';
    }
    return $cfg;
}

function parseMysqlConnection(array $cfg): array
{
    $url = trim((string) ($cfg['db_url'] ?? ''));
    $charset = $cfg['db_charset'] ?? 'utf8mb4';

    if ($url !== '') {
        // Hỗ trợ dạng mysql://user:pass@host:port/dbname
        if (str_starts_with($url, 'mysql://') || str_starts_with($url, 'mariadb://')) {
            $parts = parse_url($url);
            if ($parts === false || empty($parts['host']) || empty($parts['path'])) {
                throw new RuntimeException('Chuỗi kết nối MySQL (db_url) không hợp lệ.');
            }
            $host = $parts['host'];
            $port = (int) ($parts['port'] ?? 3306);
            $dbname = ltrim($parts['path'], '/');
            $user = isset($parts['user']) ? rawurldecode($parts['user']) : '';
            $pass = isset($parts['pass']) ? rawurldecode($parts['pass']) : '';
            $dsn = "mysql:host={$host};port={$port};dbname={$dbname};charset={$charset}";
            return [$dsn, $user, $pass];
        }

        // Hỗ trợ dạng PDO DSN trực tiếp (mysql:host=...;dbname=...)
        if (str_starts_with($url, 'mysql:')) {
            $dsn = str_contains($url, 'charset=') ? $url : ($url . ';charset=' . $charset);
            return [$dsn, (string) ($cfg['db_user'] ?? ''), (string) ($cfg['db_pass'] ?? '')];
        }
    }

    $host = (string) ($cfg['db_host'] ?? '127.0.0.1');
    $port = (int) ($cfg['db_port'] ?? 3306);
    $dbname = (string) ($cfg['db_name'] ?? '');
    $user = (string) ($cfg['db_user'] ?? '');
    $pass = (string) ($cfg['db_pass'] ?? '');

    if ($dbname === '') {
        throw new RuntimeException('Chưa cấu hình tên cơ sở dữ liệu MySQL trong api/config.php.');
    }

    $dsn = "mysql:host={$host};port={$port};dbname={$dbname};charset={$charset}";
    return [$dsn, $user, $pass];
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo !== null) {
        return $pdo;
    }

    $cfg = appConfig();
    [$dsn, $user, $pass] = parseMysqlConnection($cfg);

    try {
        $pdo = new PDO($dsn, $user, $pass, [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
        ]);
    } catch (PDOException $e) {
        throw new RuntimeException('Không kết nối được cơ sở dữ liệu MySQL: ' . $e->getMessage(), 0, $e);
    }

    return $pdo;
}
