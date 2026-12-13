import { describe, expect, it } from "vitest";
import { formatDelta, ratingDelta } from "@/lib/rating";

describe("nivel calculado", () => {
  it("entre parejas igualadas, ganar sube lo mismo que perder baja", () => {
    expect(ratingDelta(3.5, 3.5, true, 12, 6, 0)).toBe(0.2);
    expect(ratingDelta(3.5, 3.5, false, 6, 12, 0)).toBe(-0.2);
  });

  it("ganar a una pareja mejor sube mucho más que ganar a una peor", () => {
    expect(ratingDelta(3.0, 4.0, true, 12, 10, 12)).toBe(0.15);
    expect(ratingDelta(4.0, 3.0, true, 12, 10, 12)).toBe(0.01);
  });

  it("los primeros partidos mueven el nivel el doble", () => {
    expect(ratingDelta(3.5, 3.5, true, 12, 12, 9)).toBe(0.15);
    expect(ratingDelta(3.5, 3.5, true, 12, 12, 10)).toBe(0.08);
  });

  it("muestra el cambio con signo", () => {
    expect(formatDelta(0.2)).toBe("+0.20");
    expect(formatDelta(-0.05)).toBe("−0.05");
  });
});
