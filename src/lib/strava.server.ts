import { classifyStravaError, findMatchWithinWindow, isPadelActivity } from "./workouts";

const STRAVA_API = "https://www.strava.com/api/v3";
export const STRAVA_WEBHOOK_CALLBACK =
  "https://bandejaclub.lovable.app/api/public/strava/webhook";

export interface StravaActivity {
  id: number;
  name?: string;
  sport_type?: string;
  type?: string;
  start_date?: string;
  elapsed_time?: number;
  calories?: number;
  average_heartrate?: number;
  max_heartrate?: number;
  distance?: number;
  average_speed?: number;
  max_speed?: number;
  private?: boolean;
}

interface StravaConnection {
  id: string;
  user_id: string;
  access_token: string;
  refresh_token: string;
  expires_at: string;
  external_athlete_id: string | null;
}

export class StravaProviderError extends Error {
  constructor(
    public code: ReturnType<typeof classifyStravaError>,
    message: string,
  ) {
    super(message);
  }
}

async function adminClient() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

function credentials() {
  const clientId = process.env["STRAVA_CLIENT_ID"];
  const clientSecret = process.env["STRAVA_CLIENT_SECRET"];
  if (!clientId || !clientSecret) throw new Error("Strava no está configurado");
  return { clientId, clientSecret };
}

async function providerError(response: Response, operation: string) {
  const body = (await response.text()).slice(0, 800);
  const code = classifyStravaError(response.status, body);
  console.error(`[strava:${operation}] provider error`, { status: response.status, code, body });
  return new StravaProviderError(code, `Strava respondió ${response.status}`);
}

export async function getConnectionForUser(userId: string): Promise<StravaConnection | null> {
  const supabaseAdmin = await adminClient();
  const { data, error } = await supabaseAdmin
    .from("watch_connections")
    .select("id, user_id, access_token, refresh_token, expires_at, external_athlete_id")
    .eq("user_id", userId)
    .eq("source", "strava")
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function getConnectionForAthlete(athleteId: string): Promise<StravaConnection | null> {
  const supabaseAdmin = await adminClient();
  const { data, error } = await supabaseAdmin
    .from("watch_connections")
    .select("id, user_id, access_token, refresh_token, expires_at, external_athlete_id")
    .eq("source", "strava")
    .eq("external_athlete_id", athleteId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function validAccessToken(connection: StravaConnection): Promise<string> {
  if (new Date(connection.expires_at).getTime() > Date.now() + 60_000) {
    return connection.access_token;
  }

  const { clientId, clientSecret } = credentials();
  const response = await fetch("https://www.strava.com/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "refresh_token",
      refresh_token: connection.refresh_token,
    }),
  });
  if (!response.ok) throw await providerError(response, "refresh");

  const refreshed = (await response.json()) as {
    access_token: string;
    refresh_token: string;
    expires_at: number;
  };
  const supabaseAdmin = await adminClient();
  const { error } = await supabaseAdmin
    .from("watch_connections")
    .update({
      access_token: refreshed.access_token,
      refresh_token: refreshed.refresh_token,
      expires_at: new Date(refreshed.expires_at * 1000).toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", connection.id);
  if (error) throw error;
  console.info("[strava:refresh] access token renewed", { userId: connection.user_id });
  return refreshed.access_token;
}

export async function fetchActivity(accessToken: string, activityId: number) {
  const response = await fetch(`${STRAVA_API}/activities/${activityId}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) throw await providerError(response, "activity");
  return (await response.json()) as StravaActivity;
}

export function downsampleStream(values: number[], targetPoints = 64): number[] {
  if (values.length <= targetPoints) return values.map((v) => Math.round(v));
  const result: number[] = [];
  const step = (values.length - 1) / (targetPoints - 1);
  for (let i = 0; i < targetPoints; i++) {
    const idx = Math.round(i * step);
    const v = values[idx];
    if (typeof v === "number" && Number.isFinite(v)) result.push(Math.round(v));
  }
  return result;
}

export async function fetchHeartrateStream(
  accessToken: string,
  activityId: number,
): Promise<number[] | null> {
  try {
    const response = await fetch(
      `${STRAVA_API}/activities/${activityId}/streams?keys=heartrate&key_by_type=true`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    if (!response.ok) return null;
    const payload = (await response.json()) as { heartrate?: { data?: unknown[] } };
    const raw = payload.heartrate?.data;
    if (!Array.isArray(raw) || raw.length < 2) return null;
    const nums = raw.filter((v): v is number => typeof v === "number" && Number.isFinite(v) && v > 0);
    return nums.length >= 2 ? downsampleStream(nums, 64) : null;
  } catch {
    return null;
  }
}

async function saveActivity(
  connection: StravaConnection,
  activity: StravaActivity,
  existingId?: string | null,
  hrStream?: number[] | null,
) {
  if (!isPadelActivity(activity.sport_type, activity.type)) {
    console.info("[strava:filter] ignored non-padel activity", {
      activityId: activity.id,
      name: activity.name,
      sportType: activity.sport_type,
      legacyType: activity.type,
    });
    return null;
  }

  const supabaseAdmin = await adminClient();
  let previousId = existingId;
  if (previousId === undefined) {
    const { data: existing, error } = await supabaseAdmin
      .from("workouts")
      .select("id")
      .eq("source", "strava")
      .eq("external_id", String(activity.id))
      .maybeSingle();
    if (error) throw error;
    previousId = existing?.id ?? null;
  }

  const startedAt = activity.start_date ?? new Date().toISOString();
  const { data: workout, error } = await supabaseAdmin
    .from("workouts")
    .upsert(
      {
        user_id: connection.user_id,
        source: "strava",
        external_id: String(activity.id),
        started_at: startedAt,
        duration_minutes: Math.max(1, Math.round((activity.elapsed_time ?? 5400) / 60)),
        calories: activity.calories ? Math.round(activity.calories) : null,
        avg_hr: activity.average_heartrate ? Math.round(activity.average_heartrate) : null,
        max_hr: activity.max_heartrate ? Math.round(activity.max_heartrate) : null,
        distance_meters: activity.distance ? Math.round(activity.distance) : null,
        avg_speed_mps: activity.average_speed ?? null,
        max_speed_mps: activity.max_speed ?? null,
        raw_sport_type: activity.sport_type ?? activity.type ?? "Padel",
        ...(hrStream ? { hr_stream: hrStream } : {}),
      },
      { onConflict: "source,external_id" },
    )
    .select("id")
    .single();
  if (error) throw error;

  const { data: recentMatches, error: matchesError } = await supabaseAdmin
    .from("matches")
    .select("id, played_at")
    .eq("creator_id", connection.user_id)
    .is("workout_id", null)
    .order("played_at", { ascending: false })
    .limit(10);
  if (matchesError) throw matchesError;
  const nearby = findMatchWithinWindow(recentMatches ?? [], startedAt, 2);

  if (!previousId) {
    await supabaseAdmin.from("notifications").insert({
      user_id: connection.user_id,
      actor_id: connection.user_id,
      type: nearby ? "workout_match_link" : "workout_imported",
      match_id: nearby?.id ?? null,
    });
  }

  console.info("[strava:import] padel activity saved", {
    userId: connection.user_id,
    activityId: activity.id,
    name: activity.name,
    sportType: activity.sport_type ?? activity.type,
    startedAt,
    isNew: !previousId,
  });
  return { id: workout.id, isNew: !previousId, nearbyMatchId: nearby?.id ?? null };
}

export async function importWebhookActivity(ownerId: number, activityId: number) {
  const connection = await getConnectionForAthlete(String(ownerId));
  if (!connection) {
    console.info("[strava:webhook] no connected athlete", { ownerId, activityId });
    return { ignored: "unknown_athlete" as const };
  }
  const accessToken = await validAccessToken(connection);
  const [activity, hrStream] = await Promise.all([
    fetchActivity(accessToken, activityId),
    fetchHeartrateStream(accessToken, activityId),
  ]);
  const saved = await saveActivity(connection, activity, undefined, hrStream);
  return saved ? { imported: true as const } : { ignored: "non_padel" as const };
}

export async function importRecentActivities(userId: string) {
  const connection = await getConnectionForUser(userId);
  if (!connection) throw new StravaProviderError("authorization", "Strava no está conectado");
  const accessToken = await validAccessToken(connection);
  const response = await fetch(`${STRAVA_API}/athlete/activities?per_page=30&page=1`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) throw await providerError(response, "recent");
  const activities = (await response.json()) as StravaActivity[];

  console.info("[strava:recent] activities received", {
    userId,
    count: activities.length,
    activities: activities.map((activity) => ({
      id: activity.id,
      name: activity.name,
      sportType: activity.sport_type,
      legacyType: activity.type,
      startDate: activity.start_date,
      private: activity.private,
    })),
  });

  const padel = activities.filter((activity) => isPadelActivity(activity.sport_type, activity.type));
  const supabaseAdmin = await adminClient();
  const externalIds = padel.map((activity) => String(activity.id));
  const { data: existing, error } = externalIds.length
    ? await supabaseAdmin
        .from("workouts")
        .select("id, external_id, calories, hr_stream")
        .eq("user_id", userId)
        .eq("source", "strava")
        .in("external_id", externalIds)
    : { data: [], error: null };
  if (error) throw error;
  const existingMap = new Map((existing ?? []).map((workout) => [workout.external_id, workout]));

  const imported = [];
  // Skip already-complete workouts to keep sync fast; process new or incomplete ones in small parallel batches (max 3 * 2 = 6 concurrent outbound calls).
  const toFetch = padel.filter((summary) => {
    const prev = existingMap.get(String(summary.id));
    if (!prev) return true;
    const needsHr = Boolean(summary.average_heartrate && !prev.hr_stream);
    const needsCal = prev.calories === null;
    return needsHr || needsCal;
  });

  for (let i = 0; i < toFetch.length; i += 3) {
    const batch = toFetch.slice(i, i + 3);
    const results = await Promise.all(
      batch.map(async (summary) => {
        const prev = existingMap.get(String(summary.id));
        const [detail, hrStream] = await Promise.all([
          fetchActivity(accessToken, summary.id),
          summary.average_heartrate ? fetchHeartrateStream(accessToken, summary.id) : Promise.resolve(null),
        ]);
        const saved = await saveActivity(connection, detail, prev?.id ?? null, hrStream);
        if (!saved) return null;
        return {
          id: String(summary.id),
          name: detail.name ?? "Actividad de pádel",
          startedAt: detail.start_date ?? null,
          isNew: saved.isNew,
          workoutId: saved.id,
        };
      }),
    );
    for (const item of results) {
      if (item) imported.push(item);
    }
  }

  return {
    checked: activities.length,
    padelFound: padel.length,
    imported: imported.filter((activity) => activity.isNew).length,
    updated: imported.filter((activity) => !activity.isNew).length,
    activities: imported,
    recent: activities.slice(0, 30).map((activity) => ({
      id: String(activity.id),
      name: activity.name ?? "Sin nombre",
      sportType: activity.sport_type ?? activity.type ?? "Desconocido",
      startedAt: activity.start_date ?? null,
    })),
  };
}

interface PushSubscription {
  id: number;
  application_id?: number;
  callback_url?: string;
  created_at?: string;
  updated_at?: string;
}

export async function webhookStatus() {
  const { clientId, clientSecret } = credentials();
  const params = new URLSearchParams({ client_id: clientId, client_secret: clientSecret });
  const response = await fetch(`${STRAVA_API}/push_subscriptions?${params.toString()}`);
  if (!response.ok) throw await providerError(response, "subscriptions");
  const subscriptions = (await response.json()) as PushSubscription[];
  const current = subscriptions.find((item) => item.callback_url === STRAVA_WEBHOOK_CALLBACK);
  return {
    registered: Boolean(current),
    verified: Boolean(current),
    callbackUrlMatches: Boolean(current),
    subscriptionCount: subscriptions.length,
    subscriptionId: current?.id ?? null,
  };
}

export async function ensureWebhook(userId: string) {
  const connection = await getConnectionForUser(userId);
  if (!connection) throw new StravaProviderError("authorization", "Strava no está conectado");
  const initial = await webhookStatus();
  if (initial.registered) return initial;

  const { clientId, clientSecret } = credentials();
  const verifyToken = process.env["STRAVA_WEBHOOK_VERIFY_TOKEN"];
  if (!verifyToken) throw new Error("Falta STRAVA_WEBHOOK_VERIFY_TOKEN en el servidor");
  const response = await fetch(`${STRAVA_API}/push_subscriptions`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      callback_url: STRAVA_WEBHOOK_CALLBACK,
      verify_token: verifyToken,
    }),
  });
  if (!response.ok) throw await providerError(response, "subscribe");
  const subscription = (await response.json()) as PushSubscription;
  console.info("[strava:webhook] subscription created and verified", {
    subscriptionId: subscription.id,
    callbackUrl: subscription.callback_url,
  });
  return webhookStatus();
}
