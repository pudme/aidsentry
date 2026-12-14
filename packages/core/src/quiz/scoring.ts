import { controlById } from "../catalog/glba-v1.js";
import { AppError } from "../errors.js";
import { QUIZ_QUESTIONS, type QuizAnswerValue, type QuizQuestion } from "./questions.js";

export type RequirementBand = "red" | "amber" | "green";

export interface QuizAnswerInput {
  questionId: string;
  value: QuizAnswerValue;
}

export interface RequirementResult {
  questionId: string;
  controlId: string;
  title: string;
  citation: string;
  answer: QuizAnswerValue;
  band: RequirementBand;
  explanation: string;
}

export interface QuizScoreResult {
  score: number;
  overallBand: RequirementBand;
  requirements: RequirementResult[];
  topGaps: RequirementResult[];
}

function bandForAnswer(value: QuizAnswerValue): RequirementBand {
  if (value === "yes") return "green";
  if (value === "not_sure") return "amber";
  return "red";
}

function pointsForAnswer(value: QuizAnswerValue): number {
  if (value === "yes") return 100;
  if (value === "not_sure") return 50;
  return 0;
}

export function overallBandForScore(score: number): RequirementBand {
  if (score >= 80) return "green";
  if (score >= 50) return "amber";
  return "red";
}

export function scoreQuiz(
  answers: QuizAnswerInput[],
  questions: QuizQuestion[] = QUIZ_QUESTIONS,
): QuizScoreResult {
  if (answers.length !== questions.length) {
    throw new AppError("VALIDATION", "Answer every quiz question", 400);
  }

  const byId = new Map(answers.map((a) => [a.questionId, a.value]));
  const requirements: RequirementResult[] = [];

  for (const question of questions) {
    const value = byId.get(question.id);
    if (!value) {
      throw new AppError("VALIDATION", `Missing answer for ${question.id}`, 400);
    }
    const control = controlById(question.controlId);
    if (!control) {
      throw new AppError("INTERNAL", `Unknown control ${question.controlId}`, 500);
    }
    requirements.push({
      questionId: question.id,
      controlId: control.id,
      title: control.title,
      citation: control.citation,
      answer: value,
      band: bandForAnswer(value),
      explanation: control.explanation,
    });
  }

  const raw =
    requirements.reduce((sum, r) => sum + pointsForAnswer(r.answer), 0) / requirements.length;
  const score = Math.round(raw);

  const gapRank = (band: RequirementBand): number =>
    band === "red" ? 0 : band === "amber" ? 1 : 2;

  const topGaps = [...requirements]
    .filter((r) => r.band !== "green")
    .sort((a, b) => gapRank(a.band) - gapRank(b.band) || a.controlId.localeCompare(b.controlId))
    .slice(0, 3);

  return {
    score,
    overallBand: overallBandForScore(score),
    requirements,
    topGaps,
  };
}
