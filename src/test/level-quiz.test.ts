import { describe, expect, it } from "vitest";
import { canTakeLevelQuiz, LEVEL_QUIZ, quizLevel } from "@/lib/level-quiz";

const all = (pick: (n: number) => number) => LEVEL_QUIZ.map((q) => pick(q.options.length));

describe("Cuestionario de nivel inicial", () => {
  it("da el nivel más bajo a un principiante y uno alto a un jugador avanzado", () => {
    expect(quizLevel(all(() => 0))).toBe(1.6);
    expect(quizLevel(all((n) => n - 1))).toBe(5.7);
  });
  it("da niveles distintos según las respuestas, sin salir de 1 a 6", () => {
    const mid = quizLevel([2, 1, 1, 2, 2, 2, 0]);
    expect(mid).toBe(3.4);
    const better = quizLevel([2, 2, 2, 3, 3, 3, 1]);
    expect(better).toBe(4.5);
    for (const level of [quizLevel(all(() => 0)), mid, better, quizLevel(all((n) => n - 1))]) {
      expect(level).toBeGreaterThanOrEqual(1);
      expect(level).toBeLessThanOrEqual(6);
    }
  });
  it("no calcula nada si falta alguna respuesta", () => {
    expect(quizLevel([0, 0, 0])).toBeNull();
  });
  it("solo se puede hacer antes del primer partido puntuado", () => {
    expect(canTakeLevelQuiz(0)).toBe(true);
    expect(canTakeLevelQuiz(1)).toBe(false);
  });
});
