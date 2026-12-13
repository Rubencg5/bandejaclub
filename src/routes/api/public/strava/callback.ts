import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/strava/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const code = url.searchParams.get("code");
        const state = url.searchParams.get("state");
        const scope = url.searchParams.get("scope") ?? "";
        const clientId = process.env["STRAVA_CLIENT_ID"];
        const clientSecret = process.env["STRAVA_CLIENT_SECRET"];

        if (!code || !state || !clientId || !clientSecret) {
          return Response.redirect(`${url.origin}/feed?strava=error`, 302);
        }

        const parts = state.split(".");
        if (parts.length !== 3) {
          return Response.redirect(`${url.origin}/feed?strava=invalid_state`, 302);
        }
        const [userId, ts, sig] = parts;
        if (!userId || !ts || !sig) {
          return Response.redirect(`${url.origin}/feed?strava=invalid_state`, 302);
        }

        const { createHmac, timingSafeEqual } = await import("crypto");
        const expected = createHmac("sha256", clientSecret)
          .update(`${userId}.${ts}`)
          .digest("hex")
          .slice(0, 24);
        if (
          sig.length !== expected.length ||
          !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))
        ) {
          return Response.redirect(`${url.origin}/feed?strava=invalid_state`, 302);
        }

        console.info("[strava:callback] authorization returned", { userId, scope });
        if (!scope.split(",").includes("activity:read_all")) {
          console.warn("[strava:callback] activity:read_all missing", { userId, scope });
          return Response.redirect(`${url.origin}/feed?strava=missing_scope`, 302);
        }

        const tokenResp = await fetch("https://www.strava.com/oauth/token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            client_id: clientId,
            client_secret: clientSecret,
            code,
            grant_type: "authorization_code",
          }),
        });
        if (!tokenResp.ok) {
          const providerMessage = (await tokenResp.text()).slice(0, 500);
          console.error("[strava:callback] token exchange failed", {
            status: tokenResp.status,
            athleteLimit: /limit.*athlete|athlete.*limit/i.test(providerMessage),
          });
          return Response.redirect(`${url.origin}/feed?strava=token_error`, 302);
        }
        const tokenData = (await tokenResp.json()) as {
          access_token: string;
          refresh_token: string;
          expires_at: number;
          athlete?: { id?: number };
        };

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { error } = await supabaseAdmin.from("watch_connections").upsert(
          {
            user_id: userId,
            source: "strava",
            external_athlete_id: tokenData.athlete?.id ? String(tokenData.athlete.id) : null,
            access_token: tokenData.access_token,
            refresh_token: tokenData.refresh_token,
            expires_at: new Date(tokenData.expires_at * 1000).toISOString(),
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id,source" },
        );
        if (error) {
          console.error("[strava:callback] connection save failed", { userId, error });
          return Response.redirect(`${url.origin}/feed?strava=save_error`, 302);
        }

        console.info("[strava:callback] connected", {
          userId,
          athleteId: tokenData.athlete?.id,
          scope,
        });
        return Response.redirect(`${url.origin}/feed?strava=connected`, 302);
      },
    },
  },
});
