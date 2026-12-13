// Invite credentials are deliberately excluded from all normal projections.
export const MATCH_COLUMNS =
  "id,creator_id,club_id,club_name,played_at,duration_minutes,sets,winner_team,photo_url,note,visibility,confirmation_status,confirmed_by,user_racket_id,racket_label,workout_id,created_at,updated_at";

export const WORKOUT_COLUMNS =
  "id,avg_hr,max_hr,calories,distance_meters,avg_speed_mps,max_speed_mps,hr_stream";

export function safeReturnPath(value?: string): string {
  return value?.startsWith("/") && !value.startsWith("//") && !value.includes("\\")
    ? value
    : "/feed";
}

export function completedSet(a: number, b: number): boolean {
  if (!Number.isInteger(a) || !Number.isInteger(b)) return false;
  return (
    (a === 6 && b >= 0 && b <= 4) ||
    (b === 6 && a >= 0 && a <= 4) ||
    (a === 7 && (b === 5 || b === 6)) ||
    (b === 7 && (a === 5 || a === 6))
  );
}
