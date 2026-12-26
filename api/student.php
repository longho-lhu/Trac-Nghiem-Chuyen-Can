<?php
declare(strict_types=1);

require_once __DIR__ . '/helpers.php';

function handleListOpenQuizzes(array $p): array
{
    $auth = requireAuth($p, 'student');
    $settings = getSettings();
    $mssv = $auth['session']['id'];

    // Đếm số câu hỏi theo từng bài
    $qCounts = [];
    foreach (db()->query('SELECT quiz_id, COUNT(*) AS cnt FROM cau_hoi GROUP BY quiz_id')->fetchAll() as $r) {
        $qCounts[strtolower(cleanStr($r['quiz_id']))] = (int) $r['cnt'];
    }

    // Các bài sinh viên này đã nộp
    $submitted = [];
    $stmtSub = db()->prepare('SELECT DISTINCT quiz_id FROM bai_lam WHERE mssv = :mssv');
    $stmtSub->execute([':mssv' => $mssv]);
    foreach ($stmtSub->fetchAll() as $r) {
        $submitted[strtolower(cleanStr($r['quiz_id']))] = true;
    }

    $stmt = db()->query("SELECT * FROM bai_kiem_tra WHERE trang_thai = 'OPEN' ORDER BY ngay_tao DESC");
    $quizzes = [];
    foreach ($stmt->fetchAll() as $row) {
        $q = resolveQuiz($row, $settings);
        $key = strtolower($q['id']);
        $done = !empty($submitted[$key]);
        $quizzes[] = [
            'id'              => $q['id'],
            'title'           => $q['title'],
            'description'     => $q['description'],
            'durationMinutes' => $q['durationMinutes'],
            'questionCount'   => $qCounts[$key] ?? 0,
            'submitted'       => $done,
            'canStart'        => !$done || $settings['allowMultipleSubmissions'],
        ];
    }

    return [
        'quizzes'      => $quizzes,
        'announcement' => $settings['announcement'],
        'settings'     => [
            'siteTitle'             => $settings['siteTitle'],
            'siteSubtitle'          => $settings['siteSubtitle'],
            'showResultsToStudents' => $settings['showResultsToStudents'],
        ],
    ];
}

function hasStudentSubmitted(string $quizId, string $mssv): bool
{
    $stmt = db()->prepare('SELECT 1 FROM bai_lam WHERE quiz_id = :qid AND mssv = :mssv LIMIT 1');
    $stmt->execute([':qid' => $quizId, ':mssv' => $mssv]);
    return (bool) $stmt->fetchColumn();
}

function handleStartQuiz(array $p): array
{
    $auth = requireAuth($p, 'student');
    $settings = getSettings();
    $row = findQuiz(cleanStr($p['quizId'] ?? ''));

    if (!$row) {
        throw new AppError('Không tìm thấy bài kiểm tra.');
    }
    $quiz = resolveQuiz($row, $settings);
    if ($quiz['trangThai'] !== 'OPEN') {
        throw new AppError('Bài kiểm tra này đã đóng.');
    }
    if (cleanStr($row['pass']) !== cleanStr($p['pass'] ?? '')) {
        throw new AppError('Pass bài thi không đúng.');
    }
    if (!$settings['allowMultipleSubmissions'] && hasStudentSubmitted($quiz['id'], $auth['session']['id'])) {
        throw new AppError('Bạn đã nộp bài kiểm tra này rồi.');
    }

    $questions = quizQuestions($quiz['id'], false);
    if (count($questions) === 0) {
        throw new AppError('Bài kiểm tra này chưa có câu hỏi.');
    }

    return [
        'quiz' => [
            'id'               => $quiz['id'],
            'title'            => $quiz['title'],
            'description'      => $quiz['description'],
            'durationMinutes'  => $quiz['durationMinutes'],
            'shuffleQuestions' => $quiz['shuffleQuestions'],
            'shuffleOptions'   => $settings['shuffleOptions'],
            'questions'        => $questions,
        ],
    ];
}

function handleSubmitQuiz(array $p): array
{
    $auth = requireAuth($p, 'student');
    $settings = getSettings();
    $mssv = $auth['session']['id'];

    $quizRow = findQuiz(cleanStr($p['quizId'] ?? ''));
    if (!$quizRow) {
        throw new AppError('Không tìm thấy bài kiểm tra.');
    }
    $quiz = resolveQuiz($quizRow, $settings);

    $rawSubId = preg_replace('/[^a-zA-Z0-9_.-]/', '_', cleanStr($p['submissionId'] ?? ''));
    $submissionId = $rawSubId ?: ($quiz['id'] . '_' . $mssv . '_' . date('Ymd_His'));

    // Chống trùng lặp khi gửi lại do lỗi mạng
    $stmtExist = db()->prepare('SELECT submitted_at FROM bai_lam WHERE submission_id = :sid LIMIT 1');
    $stmtExist->execute([':sid' => $submissionId]);
    $existing = $stmtExist->fetch();
    if ($existing) {
        return [
            'submissionId' => $submissionId,
            'savedAt'      => mysqlToIso($existing['submitted_at']),
            'duplicated'   => true,
        ];
    }

    if (!$settings['allowMultipleSubmissions'] && hasStudentSubmitted($quiz['id'], $mssv)) {
        throw new AppError('Bạn đã nộp bài kiểm tra này rồi.');
    }

    $questions = quizQuestions($quiz['id'], true);
    $submittedMap = [];
    foreach (is_array($p['answers'] ?? null) ? $p['answers'] : [] as $a) {
        if (is_array($a) && !empty($a['questionId'])) {
            $submittedMap[cleanStr($a['questionId'])] = $a;
        }
    }

    $answers = [];
    $answeredCount = 0;
    foreach ($questions as $q) {
        $a = $submittedMap[$q['id']] ?? [];
        $selectedId = strtoupper(cleanStr($a['selectedOptionId'] ?? ''));
        $chosenOpt = null;
        foreach ($q['options'] as $opt) {
            if ($opt['id'] === $selectedId) {
                $chosenOpt = $opt;
                break;
            }
        }
        if ($chosenOpt !== null) {
            $answeredCount++;
        }
        $displayedOrder = is_array($a['displayedOrder'] ?? null)
            ? array_slice($a['displayedOrder'], 0, 6)
            : array_map(static fn ($o) => $o['id'], $q['options']);

        $answers[] = [
            'questionId'         => $q['id'],
            'questionText'       => $q['question'],
            'selectedOptionId'   => $chosenOpt ? $chosenOpt['id'] : null,
            'selectedOptionText' => $chosenOpt ? $chosenOpt['text'] : null,
            'displayedOrder'     => $displayedOrder,
        ];
    }

    $submittedAt = nowMysql();
    $status = 'pending';
    $score = null;
    $teacherNote = '';
    $gradedAt = null;
    $gradedBy = null;

    if ($settings['autoGradeOnSubmit']) {
        $keyMap = [];
        foreach ($questions as $q) {
            if (!empty($q['correctOptionId'])) {
                $keyMap[$q['id']] = $q['correctOptionId'];
            }
        }
        if (count($keyMap) > 0) {
            $g = gradeAnswers($answers, $keyMap, count($answers), $quiz['maxScore']);
            $status = 'graded';
            $score = $g['score'];
            $teacherNote = 'Đúng ' . $g['correct'] . '/' . count($answers) . ' câu (chấm tự động)';
            $gradedAt = $submittedAt;
            $gradedBy = 'AUTO';
        }
    }

    $stmt = db()->prepare(
        'INSERT INTO bai_lam
         (submission_id, quiz_id, quiz_title, mssv, ho_ten, started_at, submitted_at,
          total_questions, answered_count, status, score, max_score, teacher_note,
          graded_at, graded_by, answers_json)
         VALUES
         (:sid, :qid, :qtitle, :mssv, :hoten, :started, :submitted,
          :total, :answered, :status, :score, :max_score, :note,
          :graded_at, :graded_by, :answers)'
    );
    $stmt->execute([
        ':sid'       => $submissionId,
        ':qid'       => $quiz['id'],
        ':qtitle'    => $quiz['title'],
        ':mssv'      => $mssv,
        ':hoten'     => cleanStr($auth['row']['ho_ten']),
        ':started'   => cleanStr($p['startedAt'] ?? ''),
        ':submitted' => $submittedAt,
        ':total'     => count($answers),
        ':answered'  => $answeredCount,
        ':status'    => $status,
        ':score'     => $score,
        ':max_score' => $quiz['maxScore'],
        ':note'      => $teacherNote,
        ':graded_at' => $gradedAt,
        ':graded_by' => $gradedBy,
        ':answers'   => json_encode($answers, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
    ]);

    return [
        'submissionId' => $submissionId,
        'savedAt'      => mysqlToIso($submittedAt),
    ];
}

function handleMyResults(array $p): array
{
    $auth = requireAuth($p, 'student');
    $settings = getSettings();

    $stmt = db()->prepare('SELECT * FROM bai_lam WHERE mssv = :mssv ORDER BY submitted_at DESC');
    $stmt->execute([':mssv' => $auth['session']['id']]);

    $results = [];
    foreach ($stmt->fetchAll() as $r) {
        $s = parseSubmission($r, true);
        if (!$settings['showResultsToStudents']) {
            $s['status'] = 'hidden';
            $s['score'] = null;
            $s['teacherNote'] = '';
        }
        $results[] = $s;
    }

    return [
        'results'               => $results,
        'showResultsToStudents' => $settings['showResultsToStudents'],
    ];
}
