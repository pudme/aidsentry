import { describe, expect, it } from "vitest";
import { QUIZ_QUESTIONS } from "./questions.js";
import { overallBandForScore, scoreQuiz, type QuizAnswerInput } from "./scoring.js";

function answersAll(value: QuizAnswerInput["value"]): QuizAnswerInput[] {
  return QUIZ_QUESTIONS.map((q) => ({ questionId: q.id, value }));
}

describe("quiz scoring bands", () => {
  it("scores all-yes as 100 green", () => {
    const result = scoreQuiz(answersAll("yes"));
    expect(result.score).toBe(100);
    expect(result.overallBand).toBe("green");
    expect(result.requirements.every((r) => r.band === "green")).toBe(true);
    expect(result.topGaps).toHaveLength(0);
  });

  it("scores all-not-sure as 50 amber", () => {
    const result = scoreQuiz(answersAll("not_sure"));
    expect(result.score).toBe(50);
    expect(result.overallBand).toBe("amber");
    expect(result.requirements.every((r) => r.band === "amber")).toBe(true);
    expect(result.topGaps).toHaveLength(3);
  });

  it("scores all-no as 0 red", () => {
    const result = scoreQuiz(answersAll("no"));
    expect(result.score).toBe(0);
    expect(result.overallBand).toBe("red");
    expect(result.requirements.every((r) => r.band === "red")).toBe(true);
    expect(result.topGaps).toHaveLength(3);
  });

  it("maps overall score thresholds for each band", () => {
    expect(overallBandForScore(100)).toBe("green");
    expect(overallBandForScore(80)).toBe("green");
    expect(overallBandForScore(79)).toBe("amber");
    expect(overallBandForScore(50)).toBe("amber");
    expect(overallBandForScore(49)).toBe("red");
    expect(overallBandForScore(0)).toBe("red");
  });

  it("prioritizes red gaps over amber in top 3", () => {
    const answers = answersAll("yes");
    const first = QUIZ_QUESTIONS[0];
    const second = QUIZ_QUESTIONS[1];
    const third = QUIZ_QUESTIONS[2];
    if (!first || !second || !third) throw new Error("expected quiz questions");
    answers[0] = { questionId: first.id, value: "not_sure" };
    answers[1] = { questionId: second.id, value: "no" };
    answers[2] = { questionId: third.id, value: "no" };
    const result = scoreQuiz(answers);
    expect(result.topGaps[0]?.band).toBe("red");
    expect(result.topGaps[1]?.band).toBe("red");
    expect(result.topGaps[2]?.band).toBe("amber");
  });
});
