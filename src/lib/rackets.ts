import type { MatchWithDetails } from "./padel";

export type RacketShape = "redonda" | "lagrima" | "diamante";

export interface CatalogRacket {
  id: string;
  brand: string;
  model: string;
  year: number | null;
  shape: RacketShape;
}

export interface UserRacketRow {
  id: string;
  user_id: string;
  racket_id: string | null;
  custom_brand: string | null;
  custom_model: string | null;
  custom_shape: RacketShape | null;
  nickname: string | null;
  is_current: boolean;
  retired_at: string | null;
  created_at: string;
  racket?: CatalogRacket | null;
}

export function formatUserRacketLabel(ur: UserRacketRow): string {
  const base = ur.racket
    ? `${ur.racket.brand} ${ur.racket.model}`
    : [ur.custom_brand, ur.custom_model].filter(Boolean).join(" ").trim() || "Pala sin nombre";
  return ur.nickname ? `${ur.nickname} (${base})` : base;
}

export interface RacketStatSummary {
  key: string;
  label: string;
  matches: number;
  wins: number;
  winRate: number;
  setWinRate: number;
  streak: number;
  lowSample: boolean;
}

export function computeRacketStats(
  matches: Array<
    Pick<
      MatchWithDetails,
      "played_at" | "sets" | "winner_team" | "confirmation_status" | "match_players"
    > & {
      user_racket_id?: string | null;
      racket_label?: string | null;
    }
  >,
  userId: string,
): RacketStatSummary[] {
  const confirmed = matches
    .filter((m) => m.confirmation_status === "confirmed")
    .sort((a, b) => new Date(b.played_at).getTime() - new Date(a.played_at).getTime());

  const groups = new Map<
    string,
    {
      label: string;
      matches: number;
      wins: number;
      setsWon: number;
      setsTotal: number;
      results: boolean[];
    }
  >();

  for (const m of confirmed) {
    const key = m.user_racket_id ?? m.racket_label?.trim() ?? null;
    const label = m.racket_label?.trim() ?? null;
    if (!key || !label) continue;
    const me = m.match_players.find((p) => p.user_id === userId);
    if (!me) continue;

    const entry = groups.get(key) ?? {
      label,
      matches: 0,
      wins: 0,
      setsWon: 0,
      setsTotal: 0,
      results: [],
    };
    entry.matches += 1;
    const won = m.winner_team === me.team;
    if (won) entry.wins += 1;
    entry.results.push(won);
    for (const s of m.sets) {
      entry.setsTotal += 1;
      const myGames = me.team === "A" ? s.a : s.b;
      const oppGames = me.team === "A" ? s.b : s.a;
      if (myGames > oppGames) entry.setsWon += 1;
    }
    groups.set(key, entry);
  }

  return Array.from(groups.entries())
    .map(([key, g]) => {
      let streak = 0;
      for (const r of g.results) {
        if (r) streak += 1;
        else break;
      }
      return {
        key,
        label: g.label,
        matches: g.matches,
        wins: g.wins,
        winRate: g.matches > 0 ? Math.round((g.wins / g.matches) * 100) : 0,
        setWinRate: g.setsTotal > 0 ? Math.round((g.setsWon / g.setsTotal) * 100) : 0,
        streak,
        lowSample: g.matches < 5,
      };
    })
    .sort((a, b) => b.matches - a.matches || b.winRate - a.winRate);
}