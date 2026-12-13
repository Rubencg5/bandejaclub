export interface PadelSet {
  a: number;
  b: number;
}

export interface MatchPlayerRow {
  id: string;
  match_id: string;
  user_id: string | null;
  guest_name: string | null;
  team: "A" | "B";
  side: "drive" | "reves" | null;
  profile?: {
    id: string;
    username: string;
    display_name: string;
    avatar_url: string | null;
    level: number;
  } | null;
}

export interface MatchWithDetails {
  id: string;
  creator_id: string;
  club_id: string | null;
  club_name: string | null;
  played_at: string;
  duration_minutes: number;
  sets: PadelSet[];
  winner_team: "A" | "B" | "draw" | null;
  photo_url: string | null;
  note: string | null;
  visibility: "public" | "followers" | "private";
  confirmation_status: "pending" | "confirmed" | "rejected";
  confirmed_by: string | null;
  invite_token?: string;
  created_at: string;
  creator?: {
    id: string;
    username: string;
    display_name: string;
    avatar_url: string | null;
    level: number;
  } | null;
  match_players: MatchPlayerRow[];
  likes_count?: number;
  liked_by_me?: boolean;
  comments_count?: number;
  workout?: {
    id: string;
    avg_hr: number | null;
    max_hr: number | null;
    calories: number | null;
    distance_meters: number | null;
    avg_speed_mps: number | null;
    max_speed_mps: number | null;
  } | null;
}

export function parseSets(raw: unknown): PadelSet[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item): item is { a: number; b: number } =>
        typeof item === "object" &&
        item !== null &&
        typeof (item as { a?: unknown }).a === "number" &&
        typeof (item as { b?: unknown }).b === "number",
    )
    .map((s) => ({ a: s.a, b: s.b }));
}

export function computeWinnerTeam(sets: PadelSet[]): "A" | "B" | "draw" {
  let setsA = 0;
  let setsB = 0;
  for (const s of sets) {
    if (s.a > s.b) setsA++;
    else if (s.b > s.a) setsB++;
  }
  if (setsA > setsB) return "A";
  if (setsB > setsA) return "B";
  return "draw";
}

export function formatScoreLine(sets: PadelSet[]): string {
  if (sets.length === 0) return "0-0";
  return sets.map((s) => `${s.a}-${s.b}`).join(" · ");
}

export function gamesWonPercentage(sets: PadelSet[], team: "A" | "B" = "A"): number {
  const total = sets.reduce((n, s) => n + s.a + s.b, 0);
  const won = sets.reduce((n, s) => n + (team === "A" ? s.a : s.b), 0);
  return total ? Math.round((won / total) * 100) : 0;
}

export function playerDisplayName(p: MatchPlayerRow): string {
  return p.profile?.display_name ?? p.guest_name ?? "Invitado";
}

export interface PlayerStats {
  totalMatches: number;
  wins: number;
  losses: number;
  winRate: number;
  currentStreak: { type: "W" | "L" | "none"; count: number };
  setsWon: number;
  setsTotal: number;
  setsWinRate: number;
  bySide: {
    drive: { matches: number; wins: number; winRate: number };
    reves: { matches: number; wins: number; winRate: number };
  };
  byClub: Array<{ club: string; matches: number; wins: number; winRate: number }>;
  byTimeSlot: Array<{ slot: string; matches: number; wins: number; winRate: number }>;
  partners: Array<{
    name: string;
    username: string | null;
    matches: number;
    wins: number;
    winRate: number;
  }>;
  monthlyActivity: Array<{ month: string; matches: number; wins: number }>;
}

function getTimeSlot(iso: string): string {
  const hour = new Date(iso).getHours();
  if (hour < 13) return "Mañana";
  if (hour < 19) return "Tarde";
  return "Noche";
}

export function computePlayerStats(userId: string, matches: MatchWithDetails[]): PlayerStats {
  const sorted = [...matches].sort(
    (a, b) => new Date(b.played_at).getTime() - new Date(a.played_at).getTime(),
  );

  let wins = 0;
  let losses = 0;
  let setsWon = 0;
  let setsTotal = 0;
  let streakType: "W" | "L" | "none" = "none";
  let streakCount = 0;
  let streakBroken = false;

  const sideMap = { drive: { matches: 0, wins: 0 }, reves: { matches: 0, wins: 0 } };
  const clubMap = new Map<string, { matches: number; wins: number }>();
  const slotMap = new Map<string, { matches: number; wins: number }>();
  const partnerMap = new Map<
    string,
    { name: string; username: string | null; matches: number; wins: number }
  >();
  const monthMap = new Map<string, { matches: number; wins: number }>();

  for (const m of sorted) {
    const me = m.match_players.find((p) => p.user_id === userId);
    if (!me) continue;

    const won = m.winner_team === me.team;
    const lost = m.winner_team !== null && m.winner_team !== "draw" && m.winner_team !== me.team;
    if (won) wins++;
    else if (lost) losses++;

    if (!streakBroken && (won || lost)) {
      const t = won ? "W" : "L";
      if (streakType === "none") {
        streakType = t;
        streakCount = 1;
      } else if (streakType === t) {
        streakCount++;
      } else {
        streakBroken = true;
      }
    }

    for (const s of m.sets) {
      setsTotal++;
      const myGames = me.team === "A" ? s.a : s.b;
      const oppGames = me.team === "A" ? s.b : s.a;
      if (myGames > oppGames) setsWon++;
    }

    if (me.side === "drive" || me.side === "reves") {
      sideMap[me.side].matches++;
      if (won) sideMap[me.side].wins++;
    }

    const club = m.club_name?.trim() || "Sin club";
    const clubEntry = clubMap.get(club) ?? { matches: 0, wins: 0 };
    clubEntry.matches++;
    if (won) clubEntry.wins++;
    clubMap.set(club, clubEntry);

    const slot = getTimeSlot(m.played_at);
    const slotEntry = slotMap.get(slot) ?? { matches: 0, wins: 0 };
    slotEntry.matches++;
    if (won) slotEntry.wins++;
    slotMap.set(slot, slotEntry);

    const partner = m.match_players.find((p) => p.team === me.team && p.id !== me.id);
    if (partner) {
      const key = partner.user_id ?? `guest:${(partner.guest_name ?? "").toLowerCase()}`;
      const name = playerDisplayName(partner);
      const pEntry = partnerMap.get(key) ?? {
        name,
        username: partner.profile?.username ?? null,
        matches: 0,
        wins: 0,
      };
      pEntry.matches++;
      if (won) pEntry.wins++;
      partnerMap.set(key, pEntry);
    }

    const d = new Date(m.played_at);
    const mKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const mEntry = monthMap.get(mKey) ?? { matches: 0, wins: 0 };
    mEntry.matches++;
    if (won) mEntry.wins++;
    monthMap.set(mKey, mEntry);
  }

  const totalMatches = sorted.filter((m) =>
    m.match_players.some((p) => p.user_id === userId),
  ).length;
  const pct = (w: number, t: number) => (t > 0 ? Math.round((w / t) * 100) : 0);

  const monthNames = [
    "Ene",
    "Feb",
    "Mar",
    "Abr",
    "May",
    "Jun",
    "Jul",
    "Ago",
    "Sep",
    "Oct",
    "Nov",
    "Dic",
  ];
  const monthlyActivity = Array.from(monthMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-6)
    .map(([key, val]) => {
      const parts = key.split("-");
      const idx = Number(parts[1] ?? "1") - 1;
      return { month: monthNames[idx] ?? key, matches: val.matches, wins: val.wins };
    });

  return {
    totalMatches,
    wins,
    losses,
    winRate: pct(wins, totalMatches),
    currentStreak: { type: streakType, count: streakCount },
    setsWon,
    setsTotal,
    setsWinRate: pct(setsWon, setsTotal),
    bySide: {
      drive: { ...sideMap.drive, winRate: pct(sideMap.drive.wins, sideMap.drive.matches) },
      reves: { ...sideMap.reves, winRate: pct(sideMap.reves.wins, sideMap.reves.matches) },
    },
    byClub: Array.from(clubMap.entries())
      .map(([club, v]) => ({ club, ...v, winRate: pct(v.wins, v.matches) }))
      .sort((a, b) => b.matches - a.matches)
      .slice(0, 5),
    byTimeSlot: ["Mañana", "Tarde", "Noche"].map((slot) => {
      const v = slotMap.get(slot) ?? { matches: 0, wins: 0 };
      return { slot, ...v, winRate: pct(v.wins, v.matches) };
    }),
    partners: Array.from(partnerMap.values())
      .map((p) => ({ ...p, winRate: pct(p.wins, p.matches) }))
      .sort((a, b) => b.matches - a.matches)
      .slice(0, 5),
    monthlyActivity,
  };
}
