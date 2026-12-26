import type { QuizQuestion } from "@/server/db/schema";

/**
 * Grades one answer. MCQ requires an exact (case-insensitive) match. Short answers match when
 * one side contains the other, with the user's answer at least 3 characters so a stray "a" can't
 * match. A question with no correct answer on record can never be marked correct.
 */
export function gradeAnswer(question: Pick<QuizQuestion, "type" | "correctAnswer">, userAnswer: string): boolean {
  const expected = question.correctAnswer.trim().toLowerCase();
  const answer = userAnswer.trim().toLowerCase();
  if (!expected || !answer) return false;

  if (question.type === "MCQ") {
    return answer === expected;
  }

  const containsExpected = answer.includes(expected);
  const containedByExpected = expected.includes(answer) && answer.length >= 3;
  return containsExpected || containedByExpected;
}
