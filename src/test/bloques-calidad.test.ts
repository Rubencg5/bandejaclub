import { describe, expect, it } from "vitest";
import {
  AI_BACKGROUND_STYLES,
  AI_DAILY_BACKGROUND_LIMIT,
  getAiBackgroundPrompt,
  hasReachedDailyAiLimit,
  remainingDailyAiGenerations,
} from "@/lib/ai-limits";
import { deduplicateWorkouts, isPadelActivity } from "@/lib/workouts";
import {
  canKickGroupMember,
  computeGroupStats,
  sortGroupRanking,
  type GroupMatchInput,
  type GroupMemberProfile,
  type GroupWorkoutInput,
} from "@/lib/groups";
import { canMessagePair, countUnreadMessages } from "@/lib/messages";
import { filterAndSortClubs } from "@/lib/clubs";

describe("Bloque 8: calidad y permisos", () => {
  it("enforces daily AI background limit of 5 and 5 clean styles", () => {
    expect(AI_DAILY_BACKGROUND_LIMIT).toBe(5);
    expect(hasReachedDailyAiLimit(4)).toBe(false);
    expect(hasReachedDailyAiLimit(5)).toBe(true);
    expect(remainingDailyAiGenerations(3)).toBe(2);
    expect(remainingDailyAiGenerations(7)).toBe(0);
    expect(AI_BACKGROUND_STYLES).toHaveLength(5);
    for (const style of AI_BACKGROUND_STYLES) {
      const prompt = getAiBackgroundPrompt(style.id, "story");
      expect(prompt).toContain("no text");
      expect(prompt).toContain("no logos");
      expect(prompt).toContain("no identifiable faces or people");
    }
  });

  it("filters only Padel activities and deduplicates Strava workouts", () => {
    expect(isPadelActivity("Padel", "Workout")).toBe(true);
    expect(isPadelActivity("Tennis", "Tennis")).toBe(false);
    expect(isPadelActivity("Run", "Run")).toBe(false);

    const deduped = deduplicateWorkouts(
      [{ source: "strava", external_id: "1001" }],
      [
        { source: "strava", external_id: "1001" },
        { source: "strava", external_id: "1002" },
      ],
    );
    expect(deduped).toHaveLength(1);
    expect(deduped[0]?.external_id).toBe("1002");
  });

  it("enforces group kick permissions and computes confirmed-only group rankings", () => {
    expect(canKickGroupMember("creator-1", "creator-1", "member-2")).toBe(true);
    expect(canKickGroupMember("creator-1", "member-2", "member-3")).toBe(false);
    expect(canKickGroupMember("creator-1", "creator-1", "creator-1")).toBe(false);

    const now = Date.UTC(2026, 11, 3, 12, 0, 0);
    const members: GroupMemberProfile[] = [
      { user_id: "u1", username: "ana", display_name: "Ana", avatar_url: null, role: "creator" },
      { user_id: "u2", username: "luis", display_name: "Luis", avatar_url: null, role: "member" },
      { user_id: "u3", username: "marta", display_name: "Marta", avatar_url: null, role: "member" },
    ];
    const matches: GroupMatchInput[] = [
      {
        id: "m1",
        played_at: new Date(now - 2 * 86400_000).toISOString(),
        duration_minutes: 90,
        confirmed: true,
        winner_team: "A",
        players: [
          { user_id: "u1", team: "A" },
          { user_id: "u2", team: "A" },
          { user_id: "u3", team: "B" },
        ],
      },
      {
        id: "m2",
        played_at: new Date(now - 1 * 86400_000).toISOString(),
        duration_minutes: 60,
        confirmed: false,
        winner_team: "B",
        players: [{ user_id: "u3", team: "B" }],
      },
    ];
    const workouts: GroupWorkoutInput[] = [
      {
        user_id: "u1",
        started_at: new Date(now - 2 * 86400_000).toISOString(),
        duration_minutes: 90,
        calories: 620,
        distance_meters: 3400,
      },
    ];

    const stats = computeGroupStats(members, matches, workouts, "week", now);
    expect(stats.totalMatches).toBe(1);
    expect(stats.topPair?.wins).toBe(1);
    const byDistance = sortGroupRanking(stats.rows, "distance");
    expect(byDistance[0]?.member.user_id).toBe("u1");
    expect(byDistance[0]?.hasWatchData).toBe(true);
    expect(byDistance[1]?.hasWatchData).toBe(false);
  });

  it("enforces DM follow/block rules and counts unread messages", () => {
    expect(canMessagePair({ aId: "u1", bId: "u2", aFollowsB: true, bFollowsA: false, blocked: false })).toBe(true);
    expect(canMessagePair({ aId: "u1", bId: "u2", aFollowsB: false, bFollowsA: true, blocked: false })).toBe(true);
    expect(canMessagePair({ aId: "u1", bId: "u2", aFollowsB: false, bFollowsA: false, blocked: false })).toBe(false);
    expect(canMessagePair({ aId: "u1", bId: "u2", aFollowsB: true, bFollowsA: true, blocked: true })).toBe(false);
    expect(canMessagePair({ aId: "u1", bId: "u1", aFollowsB: true, bFollowsA: true, blocked: false })).toBe(false);

    const unread = countUnreadMessages(
      [
        { sender_id: "u2", created_at: "2026-12-03T10:00:00Z" },
        { sender_id: "u2", created_at: "2026-12-03T11:05:00Z" },
        { sender_id: "u1", created_at: "2026-12-03T11:10:00Z" },
      ],
      "u1",
      "2026-12-03T11:00:00Z",
    );
    expect(unread).toBe(1);
  });

  it("searches Valencia clubs by name or municipality", () => {
    const clubs = [
      { id: "1", name: "7Padel", city: "València", municipality: "València", address: null, status: "approved" },
      { id: "2", name: "Padel Alboraya Indoor", city: "Alboraya", municipality: "Alboraya", address: null, status: "approved" },
      { id: "3", name: "Tu Padel València 2 - Picanya", city: "Picanya", municipality: "Picanya", address: null, status: "approved" },
    ];
    expect(filterAndSortClubs(clubs, "alboraya").map((c) => c.id)).toEqual(["2"]);
    expect(filterAndSortClubs(clubs, "picanya").map((c) => c.id)).toEqual(["3"]);
    expect(filterAndSortClubs(clubs, "7padel").map((c) => c.id)).toEqual(["1"]);
  });
});