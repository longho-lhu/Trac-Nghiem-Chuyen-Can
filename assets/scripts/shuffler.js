/**
 * Thuật toán Fisher-Yates (xáo trộn đồng đều, không làm thay đổi mảng gốc).
 */
export function shuffleArray(items) {
  const result = Array.isArray(items) ? [...items] : [];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Chuẩn bị phiên làm bài cho sinh viên:
 * - Tùy chọn đảo thứ tự câu hỏi nếu quiz.shuffleQuestions === true
 * - Đảo thứ tự các phương án nếu quiz.shuffleOptions !== false và lưu lại displayedOrder (mảng id gốc)
 */
export function prepareQuizSession(quiz) {
  const rawQuestions = Array.isArray(quiz?.questions) ? quiz.questions : [];
  const orderedQuestions = quiz?.shuffleQuestions ? shuffleArray(rawQuestions) : [...rawQuestions];

  return orderedQuestions.map((question) => {
    const shuffledOptions = quiz?.shuffleOptions === false ? [...(question.options || [])] : shuffleArray(question.options || []);
    return {
      id: question.id,
      question: question.question,
      options: shuffledOptions,
      displayedOrder: shuffledOptions.map((opt) => opt.id)
    };
  });
}
