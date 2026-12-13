import { describe, expect, it } from "vitest";
import {
  computePlayerStats,
  computeWinnerTeam,
  gamesWonPercentage,
  type MatchWithDetails,
} from "@/lib/padel";
import { completedSet, safeReturnPath } from "@/lib/match-select";
import { z } from "zod";

function makeMatch(overrides: Partial<MatchWithDetails>): MatchWithDetails {
  return {
    id: "m1",
    creator_id: "u1",
    club_id: null,
    club_name: "Club Norte",
    played_at: "2026-12-01T10:30:00Z",
    duration_minutes: 90,
    sets: [
      { a: 6, b: 4 },
      { a: 6, b: 3 },
    ],
    winner_team: "A",
    photo_url: null,
    note: null,
    visibility: "public",
    confirmation_status: "confirmed",
    confirmed_by: "u3",
    invite_token: "tok1",
    created_at: "2026-12-01T12:00:00Z",
    match_players: [
      { id: "p1", match_id: "m1", user_id: "u1", guest_name: null, team: "A", side: "drive" },
      { id: "p2", match_id: "m1", user_id: null, guest_name: "Carlos", team: "A", side: "reves" },
      { id: "p3", match_id: "m1", user_id: "u3", guest_name: null, team: "B", side: null },
    ],
    ...overrides,
  };
}

describe("padel stats and scoring", () => {
  it("accepts numeric query flags from external story and guest links", () => {
    const flag = z.coerce.string().optional();
    expect(flag.parse(1)).toBe("1");
    expect(flag.parse("1")).toBe("1");
  });
  it("accepts completed padel sets and rejects invalid results", () => {
    expect(completedSet(6, 4)).toBe(true);
    expect(completedSet(7, 6)).toBe(true);
    expect(completedSet(7, 5)).toBe(true);
    expect(completedSet(6, 5)).toBe(false);
    expect(completedSet(7, 2)).toBe(false);
    expect(completedSet(0, 0)).toBe(false);
    expect(completedSet(6, 3.5)).toBe(false);
  });
  it("keeps sign-in returns on this app", () => {
    expect(safeReturnPath("/partido/123?invite=abc")).toBe("/partido/123?invite=abc");
    expect(safeReturnPath("//evil.example")).toBe("/feed");
    expect(safeReturnPath("https://evil.example")).toBe("/feed");
    expect(safeReturnPath("/\\evil.example")).toBe("/feed");
  });
  it("computes an actual games-won percentage for story cards", () => {
    expect(
      gamesWonPercentage([
        { a: 6, b: 4 },
        { a: 6, b: 3 },
      ]),
    ).toBe(63);
    expect(
      gamesWonPercentage(
        [
          { a: 6, b: 4 },
          { a: 6, b: 3 },
        ],
        "B",
      ),
    ).toBe(37);
  });
  it("uses the player's actual team for wins and losses", () => {
    const stats = computePlayerStats("u3", [makeMatch({ winner_team: "A" })]);
    expect(stats.winRate).toBe(0);
    expect(stats.losses).toBe(1);
    expect(stats.currentStreak).toEqual({ type: "L", count: 1 });
  });
  it("separates performance by side played for each match", () => {
    const a = makeMatch({ winner_team: "A" });
    const b = makeMatch({
      id: "m2",
      winner_team: "B",
      match_players: a.match_players.map((p) => (p.user_id === "u1" ? { ...p, side: "reves" } : p)),
    });
    const stats = computePlayerStats("u1", [a, b]);
    expect(stats.bySide.drive.winRate).toBe(100);
    expect(stats.bySide.reves.winRate).toBe(0);
    expect(stats.winRate).toBe(50);
  });
  it("computes winner team from sets", () => {
    expect(
      computeWinnerTeam([
        { a: 6, b: 4 },
        { a: 6, b: 2 },
      ]),
    ).toBe("A");
    expect(
      computeWinnerTeam([
        { a: 4, b: 6 },
        { a: 3, b: 6 },
      ]),
    ).toBe("B");
    expect(
      computeWinnerTeam([
        { a: 6, b: 4 },
        { a: 4, b: 6 },
      ]),
    ).toBe("draw");
  });

  it("computes win rate, streak, sets %, side and partner stats", () => {
    const matches = [
      makeMatch({ id: "m1", played_at: "2026-12-01T10:00:00Z", winner_team: "A" }),
      makeMatch({
        id: "m2",
        played_at: "2026-12-02T20:00:00Z",
        winner_team: "A",
        sets: [
          { a: 7, b: 5 },
          { a: 4, b: 6 },
          { a: 6, b: 4 },
        ],
      }),
    ];
    const stats = computePlayerStats("u1", matches);
    expect(stats.totalMatches).toBe(2);
    expect(stats.wins).toBe(2);
    expect(stats.winRate).toBe(100);
    expect(stats.currentStreak).toEqual({ type: "W", count: 2 });
    expect(stats.setsWon).toBe(4);
    expect(stats.setsTotal).toBe(5);
    expect(stats.setsWinRate).toBe(80);
    expect(stats.bySide.drive.matches).toBe(2);
    expect(stats.partners[0]?.name).toBe("Carlos");
  });
});
