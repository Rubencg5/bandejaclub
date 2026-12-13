import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const stravaEventSchema = z.object({
  object_type: z.string(),
  aspect_type: z.string(),
  object_id: z.number(),
  owner_id: z.number(),
  subscription_id: z.number(),
});

let cachedSubscriptionId: number | null = null;

export const Route = createFileRoute("/api/public/strava/webhook")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const mode = url.searchParams.get("hub.mode");
        const verifyToken = url.searchParams.get("hub.verify_token");
        const challenge = url.searchParams.get("hub.challenge");
        const expected = process.env["STRAVA_WEBHOOK_VERIFY_TOKEN"];
        let valid = false;
        if (mode === "subscribe" && verifyToken && expected && verifyToken.length === expected.length) {
          const { timingSafeEqual } = await import("crypto");
          valid = timingSafeEqual(Buffer.from(verifyToken), Buffer.from(expected));
        }
        console.info("[strava:webhook] validation request", { mode, valid });
        if (valid) return Response.json({ "hub.challenge": challenge });
        return new Response("Forbidden", { status: 403 });
      },
      POST: async ({ request }) => {
        const raw = await request.json().catch(() => null);
        const parsed = stravaEventSchema.safeParse(raw);
        if (!parsed.success) {
          console.warn("[strava:webhook] invalid payload");
          return new Response("Invalid payload", { status: 400 });
        }

        const event = parsed.data;
        const { importWebhookActivity, webhookStatus } = await import("@/lib/strava.server");
        try {
          if (cachedSubscriptionId === null || event.subscription_id !== cachedSubscriptionId) {
            const status = await webhookStatus();
            cachedSubscriptionId = status.subscriptionId;
          }
          if (!cachedSubscriptionId || event.subscription_id !== cachedSubscriptionId) {
            console.warn("[strava:webhook] subscription_id mismatch", {
              received: event.subscription_id,
              expected: cachedSubscriptionId,
            });
            return new Response("Forbidden", { status: 403 });
          }
        } catch (error) {
          console.error("[strava:webhook] failed to verify subscription_id", { error });
          return new Response("Unable to verify subscription", { status: 502 });
        }

        console.info("[strava:webhook] event received", {
          objectType: event.object_type,
          aspectType: event.aspect_type,
          objectId: event.object_id,
          ownerId: event.owner_id,
          subscriptionId: event.subscription_id,
        });
        if (
          event.object_type !== "activity" ||
          (event.aspect_type !== "create" && event.aspect_type !== "update")
        ) {
          return Response.json({ ignored: true });
        }

        try {
          const result = await importWebhookActivity(event.owner_id, event.object_id);
          console.info("[strava:webhook] event processed", { objectId: event.object_id, result });
          return Response.json(result);
        } catch (error) {
          console.error("[strava:webhook] event failed", { objectId: event.object_id, error });
          return Response.json({ error: "processing_failed" }, { status: 502 });
        }
      },
    },
  },
});
