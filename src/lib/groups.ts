export type GroupPeriod = "week" | "month" | "all";
export type GroupRankingTab =
  | "matches"
  | "wins"
  | "winRate"
  | "streak"
  | "distance"
  | "calories"
  | "minutes";

export interface GroupMemberProfile {
  user_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  role: "creator" | "member";
}

export interface GroupMatchInput {
  id: string;
  played_at: string;
  duration_minutes: number;
  confirmed: boolean;
  winner_team: "A" | "B" | "draw";
  players: { user_id: string | null; team: "A" | "B" }[];
}

export interface GroupWorkoutInput {
  user_id: string;
  started_at: string;
  duration_minutes: number;
  calories: number | null;
  distance_meters: number | null;
}

export interface MemberRankingRow {
  member: GroupMemberProfile;
  matches: number;
  wins: number;
  winRate: number;
  bestStreak: number;
  hasWatchData: boolean;
  distanceMeters: number | null;
  calories: number | null;
  workoutMinutes: number | null;
}

export interface GroupStatsResult {
  totalMatches: number;
  totalMinutes: number;
  topPair: { names: [string, string]; wins: number } | null;
  rows: MemberRankingRow[];
}

export function canKickGroupMember(creatorId: string, actorId: string, targetId: string): boolean {
  return actorId === creatorId && targetId !== creatorId;
}

export function periodCutoffMs(period: GroupPeriod, nowMs = Date.now()): number {
  if (period === "week") return nowMs - 7 * 24 * 60 * 60 * 1000;
  if (period === "month") return nowMs - 30 * 24 * 60 * 60 * 1000;
  return 0;
}

export function computeGroupStats(
  members: GroupMemberProfile[],
  matches: GroupMatchInput[],
  workouts: GroupWorkoutInput[],
  period: GroupPeriod,
  nowMs = Date.now(),
): GroupStatsResult {
  const cutoff = periodCutoffMs(period, nowMs);
  const memberIds = new Set(members.map((m) => m.user_id));
  const nameById = new Map(members.map((m) => [m.user_id, m.display_name || `@${m.username}`]));

  const confirmedMatches = matches
    .filter((m) => m.confirmed && new Date(m.played_at).getTime() >= cutoff)
    .filter((m) => m.players.some((p) => p.user_id && memberIds.has(p.user_id)))
    .sort((a, b) => new Date(a.played_at).getTime() - new Date(b.played_at).getTime());

  const pairWins = new Map<string, { ids: [string, string]; wins: number }>();
  const perUser = new Map<
    string,
    { matches: number; wins: number; currentStreak: number; bestStreak: number }
  >();
  for (const m of members) {
    perUser.set(m.user_id, { matches: 0, wins: 0, currentStreak: 0, bestStreak: 0 });
  }

  for (const match of confirmedMatches) {
    const teamA = match.players.filter((p) => p.team === "A" && p.user_id && memberIds.has(p.user_id));
    const teamB = match.players.filter((p) => p.team === "B" && p.user_id && memberIds.has(p.user_id));

    for (const p of [...teamA, ...teamB]) {
      const uid = p.user_id!;
      const st = perUser.get(uid);
      if (!st) continue;
      st.matches += 1;
      const won = match.winner_team === p.team;
      if (won) {
        st.wins += 1;
        st.currentStreak += 1;
        if (st.currentStreak > st.bestStreak) st.bestStreak = st.currentStreak;
      } else {
        st.currentStreak = 0;
      }
    }

    const winners = match.winner_team === "A" ? teamA : match.winner_team === "B" ? teamB : [];
    if (winners.length === 2 && winners[0]?.user_id && winners[1]?.user_id) {
      const sorted = [winners[0].user_id, winners[1].user_id].sort() as [string, string];
      const key = `${sorted[0]}:${sorted[1]}`;
      const prev = pairWins.get(key);
      pairWins.set(key, { ids: sorted, wins: (prev?.wins ?? 0) + 1 });
    }
  }

  const watchByUser = new Map<string, { distance: number; calories: number; minutes: number; count: number }>();
  for (const w of workouts) {
    if (!memberIds.has(w.user_id)) continue;
    if (new Date(w.started_at).getTime() < cutoff) continue;
    const prev = watchByUser.get(w.user_id) ?? { distance: 0, calories: 0, minutes: 0, count: 0 };
    prev.distance += w.distance_meters ?? 0;
    prev.calories += w.calories ?? 0;
    prev.minutes += w.duration_minutes ?? 0;
    prev.count += 1;
    watchByUser.set(w.user_id, prev);
  }

  const rows: MemberRankingRow[] = members.map((member) => {
    const st = perUser.get(member.user_id) ?? { matches: 0, wins: 0, bestStreak: 0 };
    const w = watchByUser.get(member.user_id);
    return {
      member,
      matches: st.matches,
      wins: st.wins,
      winRate: st.matches > 0 ? Math.round((st.wins / st.matches) * 100) : 0,
      bestStreak: st.bestStreak,
      hasWatchData: Boolean(w && w.count > 0),
      distanceMeters: w && w.count > 0 ? w.distance : null,
      calories: w && w.count > 0 ? w.calories : null,
      workoutMinutes: w && w.count > 0 ? w.minutes : null,
    };
  });

  let topPair: { names: [string, string]; wins: number } | null = null;
  for (const entry of pairWins.values()) {
    if (!topPair || entry.wins > topPair.wins) {
      topPair = {
        names: [nameById.get(entry.ids[0]) ?? "Jugador", nameById.get(entry.ids[1]) ?? "Jugador"],
        wins: entry.wins,
      };
    }
  }

  return {
    totalMatches: confirmedMatches.length,
    totalMinutes: confirmedMatches.reduce((acc, m) => acc + (m.duration_minutes || 0), 0),
    topPair,
    rows,
  };
}

export function sortGroupRanking(rows: MemberRankingRow[], tab: GroupRankingTab): MemberRankingRow[] {
  return [...rows].sort((a, b) => {
    if (tab === "matches") return b.matches - a.matches || b.wins - a.wins;
    if (tab === "wins") return b.wins - a.wins || b.winRate - a.winRate;
    if (tab === "winRate") return b.winRate - a.winRate || b.matches - a.matches;
    if (tab === "streak") return b.bestStreak - a.bestStreak || b.wins - a.wins;
    if (tab === "distance") return (b.distanceMeters ?? -1) - (a.distanceMeters ?? -1);
    if (tab === "calories") return (b.calories ?? -1) - (a.calories ?? -1);
    return (b.workoutMinutes ?? -1) - (a.workoutMinutes ?? -1);
  });
}