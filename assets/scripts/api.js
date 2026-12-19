import { getGasUrl, isGasConfigured } from './config.js';

function assertConfigured() {
  if (!isGasConfigured()) {
    throw new Error(
      'Chưa cấu hình URL Google Apps Script Web App. Vui lòng dán URL vào assets/scripts/config.js hoặc nhập URL ở khung cài đặt.'
    );
  }
  return getGasUrl();
}

async function parseGasResponse(response) {
  const text = await response.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(
      'Máy chủ Google Apps Script trả về dữ liệu không phải JSON. Hãy kiểm tra lại quyền truy cập Web App là "Anyone".'
    );
  }

  if (!data || data.ok === false) {
    throw new Error(data?.error || 'Yêu cầu xử lý thất bại.');
  }
  return data;
}

async function getFromGas(params) {
  const baseUrl = assertConfigured();
  const query = new URLSearchParams(params);
  const url = `${baseUrl}?${query.toString()}`;

  const response = await fetch(url, {
    method: 'GET',
    redirect: 'follow'
  });

  return parseGasResponse(response);
}

/**
 * Gửi POST bằng text/plain để tránh preflight OPTIONS (Google Apps Script không hỗ trợ OPTIONS).
 */
async function postToGas(payload) {
  const baseUrl = assertConfigured();

  const response = await fetch(baseUrl, {
    method: 'POST',
    redirect: 'follow',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8'
    },
    body: JSON.stringify(payload)
  });

  return parseGasResponse(response);
}

export async function fetchQuizByPass(mssv, pass) {
  const data = await getFromGas({
    action: 'getQuiz',
    mssv: mssv.trim(),
    pass: pass.trim()
  });
  return data.quiz;
}

export async function fetchStudentResults(mssv) {
  const data = await getFromGas({
    action: 'getStudentResults',
    mssv: mssv.trim()
  });
  return data.results || [];
}

export async function submitQuizAnswers(submissionPayload) {
  return postToGas({
    action: 'submitQuiz',
    ...submissionPayload
  });
}

export async function loginTeacher(msnv, password) {
  return postToGas({
    action: 'teacherLogin',
    msnv: msnv.trim(),
    password: password.trim()
  });
}

export async function fetchTeacherSubmissions(token, filters = {}) {
  const data = await postToGas({
    action: 'listSubmissions',
    token,
    quizId: filters.quizId || '',
    mssv: filters.mssv || ''
  });
  return data.submissions || [];
}

export async function saveSubmissionGrade(token, { fileId, score, maxScore, teacherNote }) {
  return postToGas({
    action: 'gradeSubmission',
    token,
    fileId,
    score,
    maxScore,
    teacherNote
  });
}

export async function runAutoGradeQuiz(token, { quizId, onlyPending = true }) {
  return postToGas({
    action: 'autoGradeQuiz',
    token,
    quizId,
    onlyPending
  });
}
