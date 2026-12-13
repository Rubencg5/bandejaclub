export type WatchSource = "strava" | "garmin" | "apple_health" | "health_connect";

export interface WorkoutRecord {
  id?: string;
  source: WatchSource;
  external_id: string;
  started_at: string;
  duration_minutes: number;
  calories?: number | null;
  avg_hr?: number | null;
  max_hr?: number | null;
  raw_sport_type?: string | null;
  distance_meters?: number | null;
  avg_speed_mps?: number | null;
  max_speed_mps?: number | null;
  hr_stream?: number[] | null;
}

export function metersToKilometers(value: number): number {
  return Math.round((value / 1000) * 10) / 10;
}

export function metersPerSecondToKmh(value: number): number {
  return Math.round(value * 3.6 * 10) / 10;
}

export function isPadelActivity(sportType?: string | null, legacyType?: string | null): boolean {
  const s = (sportType ?? "").trim().toLowerCase();
  const t = (legacyType ?? "").trim().toLowerCase();
  return s === "padel" || t === "padel";
}

export type StravaErrorKind =
  | "athlete_limit"
  | "permission"
  | "authorization"
  | "rate_limit"
  | "provider";

export function classifyStravaError(status: number, providerMessage: string): StravaErrorKind {
  if (/limit.{0,30}athlete|athlete.{0,30}limit/i.test(providerMessage)) return "athlete_limit";
  if (status === 429) return "rate_limit";
  if (status === 401) return "authorization";
  if (status === 403) return "permission";
  return "provider";
}

export function deduplicateWorkouts<T extends Pick<WorkoutRecord, "source" | "external_id">>(
  existing: T[],
  incoming: T[],
): T[] {
  const seen = new Set(existing.map((w) => `${w.source}:${w.external_id}`));
  const unique: T[] = [];
  for (const item of incoming) {
    const key = `${item.source}:${item.external_id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(item);
  }
  return unique;
}

export function findMatchWithinWindow<T extends { id: string; played_at: string }>(
  matches: T[],
  workoutStartedAt: string,
  windowHours = 2,
): T | null {
  const targetMs = new Date(workoutStartedAt).getTime();
  if (Number.isNaN(targetMs)) return null;
  const maxDiff = windowHours * 60 * 60 * 1000;
  let best: T | null = null;
  let bestDiff = Infinity;
  for (const m of matches) {
    const diff = Math.abs(new Date(m.played_at).getTime() - targetMs);
    if (diff <= maxDiff && diff < bestDiff) {
      best = m;
      bestDiff = diff;
    }
  }
  return best;
}