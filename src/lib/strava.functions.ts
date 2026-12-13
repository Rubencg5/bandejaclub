import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  StravaProviderError,
  ensureWebhook,
  importRecentActivities,
  webhookStatus,
} from "./strava.server";

async function signState(userId: string, secret: string): Promise<string> {
  const { createHmac } = await import("crypto");
  const ts = Date.now().toString(36);
  const payload = `${userId}.${ts}`;
  const sig = createHmac("sha256", secret).update(payload).digest("hex").slice(0, 24);
  return `${payload}.${sig}`;
}

function importError(error: unknown) {
  if (error instanceof StravaProviderError) {
    const messages = {
      athlete_limit: "Strava ha alcanzado el límite de atletas de la aplicación",
      permission: "Strava no concedió activity:read_all; vuelve a conectar y autoriza las actividades privadas",
      authorization: "La conexión con Strava ha caducado; vuelve a conectarla",
      rate_limit: "Strava ha alcanzado temporalmente su límite de peticiones; inténtalo en unos minutos",
      provider: "Strava no respondió correctamente; inténtalo de nuevo",
    };
    return messages[error.code];
  }
  console.error("[strava:import] unexpected error", error);
  return "No se pudieron importar las actividades";
}

export const getStravaStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const configured = Boolean(
      process.env["STRAVA_CLIENT_ID"] && process.env["STRAVA_CLIENT_SECRET"],
    );
    const { data: conn } = await supabaseAdmin
      .from("watch_connections")
      .select("id, external_athlete_id, updated_at")
      .eq("user_id", context.userId)
      .eq("source", "strava")
      .maybeSingle();

    const { data: workouts } = await supabaseAdmin
      .from("workouts")
      .select("id, source, external_id, started_at, duration_minutes, calories, avg_hr, max_hr, distance_meters, avg_speed_mps, max_speed_mps")
      .eq("user_id", context.userId)
      .eq("source", "strava")
      .order("started_at", { ascending: false })
      .limit(10);

    let webhook = null;
    if (configured && conn) {
      try {
        webhook = { ...(await webhookStatus()), unavailable: false };
      } catch (error) {
        console.error("[strava:status] webhook status unavailable", error);
        webhook = { registered: false, verified: false, callbackUrlMatches: false, unavailable: true };
      }
    }

    return {
      configured,
      connected: Boolean(conn),
      requiredScope: "read,activity:read_all",
      workouts: workouts ?? [],
      webhook,
    };
  });

export const getStravaAuthUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ origin: z.string().url() }))
  .handler(async ({ data, context }) => {
    const clientId = process.env["STRAVA_CLIENT_ID"];
    const clientSecret = process.env["STRAVA_CLIENT_SECRET"];
    if (!clientId || !clientSecret) {
      return { url: null, error: "Faltan las credenciales de Strava en el servidor" };
    }
    const state = await signState(context.userId, clientSecret);
    const redirectUri = `${data.origin}/api/public/strava/callback`;
    const params = new URLSearchParams({
      client_id: clientId,
      response_type: "code",
      redirect_uri: redirectUri,
      approval_prompt: "force",
      scope: "read,activity:read_all",
      state,
    });
    return { url: `https://www.strava.com/oauth/authorize?${params.toString()}`, error: null };
  });

export const importStravaActivities = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    try {
      const result = await importRecentActivities(context.userId);
      return { ok: true as const, result };
    } catch (error) {
      return { ok: false as const, error: importError(error) };
    }
  });

export const ensureStravaWebhook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    try {
      return { ok: true as const, webhook: await ensureWebhook(context.userId) };
    } catch (error) {
      return { ok: false as const, error: importError(error) };
    }
  });

export const disconnectStrava = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin
      .from("workouts")
      .delete()
      .eq("user_id", context.userId)
      .eq("source", "strava");
    await supabaseAdmin
      .from("watch_connections")
      .delete()
      .eq("user_id", context.userId)
      .eq("source", "strava");
    return { ok: true };
  });

export const linkWorkoutToMatch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ matchId: z.string().uuid(), workoutId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("matches")
      .update({ workout_id: data.workoutId })
      .eq("id", data.matchId)
      .eq("creator_id", context.userId);
    if (error) throw new Error("No se pudo vincular el entrenamiento");
    return { ok: true };
  });
