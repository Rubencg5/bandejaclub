import { describe, expect, it } from "vitest";
import { betBlockReason, odds, payout, projectedPayout } from "@/lib/betting";

describe("apuestas con tokens", () => {
  it("la cuota sale del bote: total apostado entre lo apostado a esa pareja", () => {
    expect(odds(100, 300)).toBe(4);
    expect(odds(300, 100)).toBeCloseTo(1.33, 2);
    expect(odds(0, 100)).toBeNull();
  });

  it("los acertantes se reparten el bote en proporción a lo apostado", () => {
    expect(payout(50, 400, 100)).toBe(200);
    expect(payout(30, 100, 100)).toBe(30);
    expect(projectedPayout(100, 0, 300)).toBe(400);
  });

  it("si nadie acierta se devuelve lo apostado", () => {
    expect(payout(80, 80, 0)).toBe(80);
  });

  it("no apuestan el anfitrión, los jugadores del partido ni nadie tras la hora de inicio", () => {
    const base = {
      isHost: false,
      isPlayer: false,
      hasBet: false,
      status: "scheduled",
      scheduledAt: "2030-01-01T10:00:00Z",
      now: Date.parse("2030-01-01T09:00:00Z"),
    };
    expect(betBlockReason(base)).toBeNull();
    expect(betBlockReason({ ...base, isHost: true })).not.toBeNull();
    expect(betBlockReason({ ...base, isPlayer: true })).not.toBeNull();
    expect(betBlockReason({ ...base, hasBet: true })).not.toBeNull();
    expect(betBlockReason({ ...base, now: Date.parse("2030-01-01T10:00:00Z") })).not.toBeNull();
    expect(betBlockReason({ ...base, status: "finished" })).not.toBeNull();
  });
});
