<?php
declare(strict_types=1);

require_once __DIR__ . '/helpers.php';

/* ---------- Cài đặt ---------- */

function handleGetSettings(array $p): array
{
    requireAuth($p, 'teacher');
    return ['settings' => getSettings()];
}

function handleSaveSettings(array $p): array
{
    requireAuth($p, 'teacher');
    saveSettings(is_array($p['settings'] ?? null) ? $p['settings'] : []);
    return ['settings' => getSettings()];
}

/* ---------- Bài kiểm tra & câu hỏi ---------- */

function handleListQuizzes(array $p): array
{
    requireAuth($p, 'teacher');
    $settings = getSettings();

    $qStats = [];
    $stmtQ = db()->query(
        "SELECT quiz_id, COUNT(*) AS cnt, SUM(CASE WHEN dap_an_dung <> '' THEN 1 ELSE 0 END) AS key_cnt
         FROM cau_hoi GROUP BY quiz_id"
    );
    foreach ($stmtQ->fetchAll() as $r) {
        $qStats[strtolower(cleanStr($r['quiz_id']))] = [
            'count' => (int) $r['cnt'],
            'keys'  => (int) $r['key_cnt'],
        ];
    }

    $sStats = [];
    $stmtS = db()->query(
        "SELECT quiz_id, COUNT(*) AS total, SUM(CASE WHEN status <> 'graded' THEN 1 ELSE 0 END) AS pending
         FROM bai_lam GROUP BY quiz_id"
    );
    foreach ($stmtS->fetchAll() as $r) {
        $sStats[strtolower(cleanStr($r['quiz_id']))] = [
            'total'   => (int) $r['total'],
            'pending' => (int) $r['pending'],
        ];
    }

    $quizzes = [];
    foreach (db()->query('SELECT * FROM bai_kiem_tra ORDER BY ngay_tao DESC')->fetchAll() as $row) {
        $q = resolveQuiz($row, $settings);
        $k = strtolower($q['id']);
        $quizzes[] = array_merge($q, [
            'pass'                => cleanStr($row['pass']),
            'rawDurationMinutes'  => $row['duration_minutes'] === null ? '' : (string) $row['duration_minutes'],
            'rawShuffleQuestions' => $row['shuffle_questions'] === null ? '' : ((int) $row['shuffle_questions'] === 1 ? 'TRUE' : 'FALSE'),
            'rawMaxScore'         => $row['max_score'] === null ? '' : (string) (float) $row['max_score'],
            'questionCount'       => $qStats[$k]['count'] ?? 0,
            'hasAnswerKey'        => ($qStats[$k]['keys'] ?? 0) > 0,
            'submissionCount'     => $sStats[$k]['total'] ?? 0,
            'pendingCount'        => $sStats[$k]['pending'] ?? 0,
            'ngayTao'             => mysqlToIso($row['ngay_tao'] ?? null) ?? '',
            'capNhatLuc'          => mysqlToIso($row['cap_nhat_luc'] ?? null) ?? '',
        ]);
    }

    return ['quizzes' => $quizzes];
}

function handleGetQuizDetail(array $p): array
{
    requireAuth($p, 'teacher');
    $row = findQuiz(cleanStr($p['quizId'] ?? ''));
    if (!$row) {
        throw new AppError('Không tìm thấy bài kiểm tra.');
    }

    return [
        'quiz' => [
            'id'               => cleanStr($row['id']),
            'title'            => cleanStr($row['title']),
            'description'      => cleanStr($row['description']),
            'pass'             => cleanStr($row['pass']),
            'durationMinutes'  => $row['duration_minutes'] === null ? '' : (string) $row['duration_minutes'],
            'shuffleQuestions' => $row['shuffle_questions'] === null ? '' : ((int) $row['shuffle_questions'] === 1 ? 'TRUE' : 'FALSE'),
            'maxScore'         => $row['max_score'] === null ? '' : (string) (float) $row['max_score'],
            'trangThai'        => strtoupper(cleanStr($row['trang_thai'])) === 'OPEN' ? 'OPEN' : 'CLOSED',
        ],
        'questions' => quizQuestions(cleanStr($row['id']), true),
    ];
}

function handleSaveQuiz(array $p): array
{
    requireAuth($p, 'teacher');
    $q = is_array($p['quiz'] ?? null) ? $p['quiz'] : [];
    $originalId = cleanStr($p['originalId'] ?? '');
    $isNew = $originalId === '';
    $id = $isNew ? cleanStr($q['id'] ?? '') : $originalId;

    if ($id === '' || !preg_match(ID_PATTERN, $id)) {
        throw new AppError('Mã bài kiểm tra chỉ gồm chữ không dấu, số, dấu gạch ngang/gạch dưới/chấm.');
    }
    $title = cleanStr($q['title'] ?? '');
    $pass = cleanStr($q['pass'] ?? '');
    if ($title === '') {
        throw new AppError('Vui lòng nhập tên bài kiểm tra.');
    }
    if ($pass === '') {
        throw new AppError('Vui lòng nhập Pass bài thi.');
    }

    $existing = findQuiz($id);
    if ($isNew && $existing) {
        throw new AppError('Mã bài kiểm tra "' . $id . '" đã tồn tại.');
    }
    if (!$isNew && !$existing) {
        throw new AppError('Không tìm thấy bài kiểm tra cần sửa.');
    }

    // Kiểm tra trùng Pass với bài khác
    $stmtPass = db()->prepare('SELECT id FROM bai_kiem_tra WHERE pass = :pass AND id <> :id LIMIT 1');
    $stmtPass->execute([':pass' => $pass, ':id' => $id]);
    $conflict = $stmtPass->fetch();
    if ($conflict) {
        throw new AppError('Pass này đang được dùng cho bài "' . $conflict['id'] . '". Vui lòng chọn Pass khác.');
    }

    $rawDur = cleanStr($q['durationMinutes'] ?? '');
    $duration = $rawDur === '' ? null : max(0, (int) round(toFloat($rawDur, 0)));

    $rawShuf = strtoupper(cleanStr($q['shuffleQuestions'] ?? ''));
    $shuffle = $rawShuf === '' ? null : (toBool($rawShuf, false) ? 1 : 0);

    $rawMax = cleanStr($q['maxScore'] ?? '');
    $maxScore = $rawMax === '' ? null : max(1.0, toFloat($rawMax, 10));

    $status = strtoupper(cleanStr($q['trangThai'] ?? 'CLOSED')) === 'OPEN' ? 'OPEN' : 'CLOSED';
    $description = cleanStr($q['description'] ?? '');

    $pdo = db();
    $pdo->beginTransaction();
    try {
        if ($isNew) {
            $stmt = $pdo->prepare(
                'INSERT INTO bai_kiem_tra (id, title, description, pass, duration_minutes, shuffle_questions, max_score, trang_thai)
                 VALUES (:id, :title, :desc, :pass, :dur, :shuf, :maxs, :st)'
            );
        } else {
            $stmt = $pdo->prepare(
                'UPDATE bai_kiem_tra
                 SET title = :title, description = :desc, pass = :pass,
                     duration_minutes = :dur, shuffle_questions = :shuf,
                     max_score = :maxs, trang_thai = :st
                 WHERE id = :id'
            );
        }
        $stmt->execute([
            ':id'    => $id,
            ':title' => $title,
            ':desc'  => $description,
            ':pass'  => $pass,
            ':dur'   => $duration,
            ':shuf'  => $shuffle,
            ':maxs'  => $maxScore,
            ':st'    => $status,
        ]);

        if (is_array($p['questions'] ?? null)) {
            $delQ = $pdo->prepare('DELETE FROM cau_hoi WHERE quiz_id = :qid');
            $delQ->execute([':qid' => $id]);

            $insQ = $pdo->prepare(
                'INSERT INTO cau_hoi (quiz_id, id, thu_tu, question, opt_a, opt_b, opt_c, opt_d, dap_an_dung)
                 VALUES (:qid, :id, :ord, :q, :a, :b, :c, :d, :ans)'
            );

            $seen = [];
            $order = 0;
            foreach ($p['questions'] as $idx => $item) {
                if (!is_array($item)) {
                    continue;
                }
                $qText = cleanStr($item['question'] ?? '');
                if ($qText === '') {
                    continue;
                }
                $qid = cleanStr($item['id'] ?? '') ?: ('q' . ($idx + 1));
                if (isset($seen[$qid])) {
                    throw new AppError('Mã câu hỏi "' . $qid . '" bị trùng.');
                }
                $seen[$qid] = true;

                $optA = cleanStr($item['A'] ?? '');
                $optB = cleanStr($item['B'] ?? '');
                $optC = cleanStr($item['C'] ?? '');
                $optD = cleanStr($item['D'] ?? '');
                $nonEmpty = count(array_filter([$optA, $optB, $optC, $optD], static fn ($x) => $x !== ''));
                if ($nonEmpty < 2) {
                    throw new AppError('Câu "' . $qid . '" cần ít nhất 2 phương án.');
                }

                $key = strtoupper(cleanStr($item['DapAnDung'] ?? ''));
                if ($key !== '' && !in_array($key, OPTION_IDS, true)) {
                    throw new AppError('Đáp án đúng của câu "' . $qid . '" phải là A, B, C hoặc D.');
                }

                $order++;
                $insQ->execute([
                    ':qid' => $id,
                    ':id'  => $qid,
                    ':ord' => $order,
                    ':q'   => $qText,
                    ':a'   => $optA,
                    ':b'   => $optB,
                    ':c'   => $optC,
                    ':d'   => $optD,
                    ':ans' => $key,
                ]);
            }
        }

        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }

    return ['id' => $id];
}

function handleSetQuizStatus(array $p): array
{
    requireAuth($p, 'teacher');
    $id = cleanStr($p['quizId'] ?? '');
    if (!findQuiz($id)) {
        throw new AppError('Không tìm thấy bài kiểm tra.');
    }
    $status = strtoupper(cleanStr($p['trangThai'] ?? 'CLOSED')) === 'OPEN' ? 'OPEN' : 'CLOSED';
    $stmt = db()->prepare('UPDATE bai_kiem_tra SET trang_thai = :st WHERE id = :id');
    $stmt->execute([':st' => $status, ':id' => $id]);
    return ['trangThai' => $status];
}

function handleDeleteQuiz(array $p): array
{
    requireAuth($p, 'teacher');
    $id = cleanStr($p['quizId'] ?? '');
    if (!findQuiz($id)) {
        throw new AppError('Không tìm thấy bài kiểm tra.');
    }

    $pdo = db();
    $pdo->beginTransaction();
    try {
        // ON DELETE CASCADE sẽ tự xóa bảng cau_hoi
        $stmt = $pdo->prepare('DELETE FROM bai_kiem_tra WHERE id = :id');
        $stmt->execute([':id' => $id]);

        if (!empty($p['deleteSubmissions'])) {
            $delSub = $pdo->prepare('DELETE FROM bai_lam WHERE quiz_id = :id');
            $delSub->execute([':id' => $id]);
        }
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }

    return [];
}

/* ---------- Chấm bài ---------- */

function handleListSubmissions(array $p): array
{
    requireAuth($p, 'teacher');
    $quizFilter = cleanStr($p['quizId'] ?? '');

    if ($quizFilter !== '') {
        $stmt = db()->prepare('SELECT * FROM bai_lam WHERE quiz_id = :qid ORDER BY submitted_at DESC');
        $stmt->execute([':qid' => $quizFilter]);
    } else {
        $stmt = db()->query('SELECT * FROM bai_lam ORDER BY submitted_at DESC');
    }

    $keyCache = [];
    $submissions = [];
    foreach ($stmt->fetchAll() as $row) {
        $s = parseSubmission($row, true);
        $k = strtolower($s['quizId']);
        if (!isset($keyCache[$k])) {
            $keyCache[$k] = answerKeyMap($s['quizId']);
        }
        $s['answerKeyMap'] = $keyCache[$k];
        $submissions[] = $s;
    }

    return ['submissions' => $submissions];
}

function handleGradeSubmission(array $p): array
{
    $auth = requireAuth($p, 'teacher');
    if (!isset($p['score']) || !is_numeric($p['score']) || (float) $p['score'] < 0) {
        throw new AppError('Điểm số không hợp lệ.');
    }

    $submissionId = cleanStr($p['submissionId'] ?? '');
    $stmtFind = db()->prepare('SELECT max_score FROM bai_lam WHERE submission_id = :sid LIMIT 1');
    $stmtFind->execute([':sid' => $submissionId]);
    $row = $stmtFind->fetch();
    if (!$row) {
        throw new AppError('Không tìm thấy bài làm.');
    }

    $score = (float) $p['score'];
    $maxScore = isset($p['maxScore']) && is_numeric($p['maxScore']) && (float) $p['maxScore'] > 0
        ? (float) $p['maxScore']
        : (float) $row['max_score'];
    $teacherNote = cleanStr($p['teacherNote'] ?? '');
    $gradedAt = nowMysql();

    $stmt = db()->prepare(
        "UPDATE bai_lam
         SET status = 'graded', score = :score, max_score = :maxs,
             teacher_note = :note, graded_at = :gat, graded_by = :gby
         WHERE submission_id = :sid"
    );
    $stmt->execute([
        ':score' => $score,
        ':maxs'  => $maxScore,
        ':note'  => $teacherNote,
        ':gat'   => $gradedAt,
        ':gby'   => $auth['session']['id'],
        ':sid'   => $submissionId,
    ]);

    return [
        'gradedAt' => mysqlToIso($gradedAt),
        'gradedBy' => $auth['session']['id'],
    ];
}

function handleAutoGradeQuiz(array $p): array
{
    $auth = requireAuth($p, 'teacher');
    $quizId = cleanStr($p['quizId'] ?? '');
    if ($quizId === '') {
        throw new AppError('Vui lòng chọn bài kiểm tra để chấm tự động.');
    }

    $keyMap = answerKeyMap($quizId);
    if (count($keyMap) === 0) {
        throw new AppError('Bài kiểm tra này chưa có đáp án đúng (cột DapAnDung).');
    }

    $onlyPending = ($p['onlyPending'] ?? true) !== false;
    $sql = 'SELECT * FROM bai_lam WHERE quiz_id = :qid' . ($onlyPending ? " AND status <> 'graded'" : '');
    $stmt = db()->prepare($sql);
    $stmt->execute([':qid' => $quizId]);
    $rows = $stmt->fetchAll();

    $upd = db()->prepare(
        "UPDATE bai_lam
         SET status = 'graded', score = :score, teacher_note = :note, graded_at = :gat, graded_by = :gby
         WHERE submission_id = :sid"
    );

    $gradedAt = nowMysql();
    $count = 0;
    foreach ($rows as $row) {
        $answers = json_decode((string) ($row['answers_json'] ?? '[]'), true);
        if (!is_array($answers)) {
            continue;
        }
        $total = (int) ($row['total_questions'] ?: count($answers));
        $maxScore = (float) ($row['max_score'] ?: 10);
        $g = gradeAnswers($answers, $keyMap, $total, $maxScore);
        $note = cleanStr($row['teacher_note']) ?: ('Đúng ' . $g['correct'] . '/' . $total . ' câu');

        $upd->execute([
            ':score' => $g['score'],
            ':note'  => $note,
            ':gat'   => $gradedAt,
            ':gby'   => $auth['session']['id'],
            ':sid'   => $row['submission_id'],
        ]);
        $count++;
    }

    return ['gradedCount' => $count];
}

function handleDeleteSubmission(array $p): array
{
    requireAuth($p, 'teacher');
    $stmt = db()->prepare('DELETE FROM bai_lam WHERE submission_id = :sid');
    $stmt->execute([':sid' => cleanStr($p['submissionId'] ?? '')]);
    if ($stmt->rowCount() === 0) {
        throw new AppError('Không tìm thấy bài làm.');
    }
    return [];
}

/* ---------- Quản lý tài khoản ---------- */

function handleListAccounts(array $p): array
{
    requireAuth($p, 'teacher');
    $role = (($p['role'] ?? '') === 'teacher') ? 'teacher' : 'student';
    $meta = accountMeta($role);

    $rows = db()->query("SELECT * FROM `{$meta['table']}` ORDER BY `{$meta['idCol']}` ASC")->fetchAll();
    $accounts = array_map(static fn ($r) => publicAccount($role, $r), $rows);

    return ['accounts' => $accounts];
}

function handleAddAccounts(array $p): array
{
    requireAuth($p, 'teacher');
    $role = (($p['role'] ?? '') === 'teacher') ? 'teacher' : 'student';
    $meta = accountMeta($role);

    $existing = [];
    foreach (db()->query("SELECT `{$meta['idCol']}` AS id FROM `{$meta['table']}`")->fetchAll() as $r) {
        $existing[strtolower(cleanStr($r['id']))] = true;
    }

    if ($role === 'student') {
        $stmt = db()->prepare(
            "INSERT INTO sinh_vien (mssv, ho_ten, lop, password_hash, trang_thai)
             VALUES (:id, :hoten, :extra, :hash, 'ACTIVE')"
        );
    } else {
        $stmt = db()->prepare(
            "INSERT INTO giao_vien (msnv, ho_ten, email, password_hash, trang_thai)
             VALUES (:id, :hoten, :extra, :hash, 'ACTIVE')"
        );
    }

    $added = 0;
    $skipped = [];

    foreach (is_array($p['accounts'] ?? null) ? $p['accounts'] : [] as $a) {
        if (!is_array($a)) {
            continue;
        }
        $id = cleanStr($a['id'] ?? '');
        if ($id === '') {
            continue;
        }
        if (!preg_match(ID_PATTERN, $id)) {
            $skipped[] = ['id' => $id, 'reason' => $meta['label'] . ' chứa ký tự không hợp lệ'];
            continue;
        }
        $low = strtolower($id);
        if (isset($existing[$low])) {
            $skipped[] = ['id' => $id, 'reason' => 'Đã tồn tại'];
            continue;
        }

        $rawPass = trim((string) ($a['password'] ?? ''));
        $password = $rawPass !== '' ? $rawPass : $id;
        $extra = $role === 'student' ? cleanStr($a['lop'] ?? '') : cleanStr($a['email'] ?? '');

        $stmt->execute([
            ':id'    => $id,
            ':hoten' => cleanStr($a['hoTen'] ?? ''),
            ':extra' => $extra,
            ':hash'  => password_hash($password, PASSWORD_DEFAULT),
        ]);

        $existing[$low] = true;
        $added++;
    }

    return ['added' => $added, 'skipped' => $skipped];
}

function handleUpdateAccount(array $p): array
{
    $auth = requireAuth($p, 'teacher');
    $role = (($p['role'] ?? '') === 'teacher') ? 'teacher' : 'student';
    $meta = accountMeta($role);
    $id = cleanStr($p['id'] ?? '');

    $row = findAccount($role, $id);
    if (!$row) {
        throw new AppError('Không tìm thấy tài khoản.');
    }

    $isSelf = $role === 'teacher' && strcasecmp($id, $auth['session']['id']) === 0;
    $hoTen = array_key_exists('hoTen', $p) ? cleanStr($p['hoTen']) : cleanStr($row['ho_ten']);
    $status = array_key_exists('trangThai', $p)
        ? (strtoupper(cleanStr($p['trangThai'])) === 'LOCKED' ? 'LOCKED' : 'ACTIVE')
        : cleanStr($row['trang_thai']);

    if ($isSelf && $status === 'LOCKED') {
        throw new AppError('Bạn không thể tự khóa tài khoản của mình.');
    }

    if ($role === 'student') {
        $lop = array_key_exists('lop', $p) ? cleanStr($p['lop']) : cleanStr($row['lop']);
        $stmt = db()->prepare('UPDATE sinh_vien SET ho_ten = :ht, lop = :lop, trang_thai = :st WHERE mssv = :id');
        $stmt->execute([':ht' => $hoTen, ':lop' => $lop, ':st' => $status, ':id' => $id]);
    } else {
        $email = array_key_exists('email', $p) ? cleanStr($p['email']) : cleanStr($row['email']);
        $stmt = db()->prepare('UPDATE giao_vien SET ho_ten = :ht, email = :email, trang_thai = :st WHERE msnv = :id');
        $stmt->execute([':ht' => $hoTen, ':email' => $email, ':st' => $status, ':id' => $id]);
    }

    $updated = findAccount($role, $id);
    return ['account' => publicAccount($role, $updated)];
}

function handleResetPassword(array $p): array
{
    requireAuth($p, 'teacher');
    $role = (($p['role'] ?? '') === 'teacher') ? 'teacher' : 'student';
    $meta = accountMeta($role);
    $id = cleanStr($p['id'] ?? '');

    $row = findAccount($role, $id);
    if (!$row) {
        throw new AppError('Không tìm thấy tài khoản.');
    }

    $rawPass = trim((string) ($p['newPassword'] ?? ''));
    $newPassword = $rawPass !== '' ? $rawPass : cleanStr($row[$meta['idCol']]);

    $stmt = db()->prepare("UPDATE `{$meta['table']}` SET password_hash = :h WHERE `{$meta['idCol']}` = :id");
    $stmt->execute([
        ':h'  => password_hash($newPassword, PASSWORD_DEFAULT),
        ':id' => cleanStr($row[$meta['idCol']]),
    ]);

    return [];
}

function handleDeleteAccount(array $p): array
{
    $auth = requireAuth($p, 'teacher');
    $role = (($p['role'] ?? '') === 'teacher') ? 'teacher' : 'student';
    $meta = accountMeta($role);
    $id = cleanStr($p['id'] ?? '');

    if ($role === 'teacher' && strcasecmp($id, $auth['session']['id']) === 0) {
        throw new AppError('Bạn không thể tự xóa tài khoản của mình.');
    }

    $stmt = db()->prepare("DELETE FROM `{$meta['table']}` WHERE `{$meta['idCol']}` = :id");
    $stmt->execute([':id' => $id]);
    if ($stmt->rowCount() === 0) {
        throw new AppError('Không tìm thấy tài khoản.');
    }

    // Xóa phiên đăng nhập đang hoạt động của tài khoản bị xóa
    $delSess = db()->prepare('DELETE FROM sessions WHERE role = :role AND user_id = :id');
    $delSess->execute([':role' => $role, ':id' => $id]);

    return [];
}
