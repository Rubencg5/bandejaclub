import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { generateImage } from "@lovable.dev/ai-gateway";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  AI_DAILY_BACKGROUND_LIMIT,
  getAiBackgroundPrompt,
  hasReachedDailyAiLimit,
  remainingDailyAiGenerations,
  utcDayStartIso,
  type AiBackgroundStyleId,
} from "./ai-limits";

const styleSchema = z.enum(["noche", "atardecer", "cristal", "pelota", "silueta"]);

export const generateAestheticBackground = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      clubName: z.string().max(120).optional(),
      format: z.enum(["story", "post"]).default("story"),
      style: styleSchema.default("atardecer"),
    }),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const since = utcDayStartIso();
    const { count, error: countError } = await supabaseAdmin
      .from("ai_background_generations")
      .select("id", { count: "exact", head: true })
      .eq("user_id", context.userId)
      .gte("created_at", since);
    if (countError) {
      return { imageDataUrl: null, error: "No se pudo comprobar tu límite diario" };
    }
    const usedToday = count ?? 0;
    if (hasReachedDailyAiLimit(usedToday)) {
      return {
        imageDataUrl: null,
        error: `Has alcanzado el límite de ${AI_DAILY_BACKGROUND_LIMIT} fondos generados hoy. Vuelve mañana.`,
        remainingToday: 0,
      };
    }

    const prompt = getAiBackgroundPrompt(data.style as AiBackgroundStyleId, data.format);

    try {
      const res = await generateImage({
        model: "openai/gpt-image-2.5-sunburst",
        prompt,
        size: "1024x1536",
        output_format: "png",
      });
      const first = res.data?.[0];
      let bytes: Uint8Array | null = null;
      let imageDataUrl: string | null = null;
      if (first?.b64_json) {
        bytes = Uint8Array.from(Buffer.from(first.b64_json, "base64"));
        imageDataUrl = `data:image/png;base64,${first.b64_json}`;
      } else if (first?.url) {
        imageDataUrl = first.url;
        const dl = await fetch(first.url);
        if (dl.ok) bytes = new Uint8Array(await dl.arrayBuffer());
      }
      if (!imageDataUrl) {
        return { imageDataUrl: null, error: "La generación no devolvió imagen" };
      }

      let imagePath: string | null = null;
      if (bytes) {
        const filePath = `${context.userId}/ai-backgrounds/${crypto.randomUUID()}.png`;
        const { error: uploadErr } = await supabaseAdmin.storage
          .from("match-photos")
          .upload(filePath, bytes, { contentType: "image/png", upsert: false });
        if (!uploadErr) imagePath = filePath;
      }

      const { data: row } = await supabaseAdmin
        .from("ai_background_generations")
        .insert({
          user_id: context.userId,
          style: data.style,
          image_path: imagePath,
        })
        .select("id, style, image_path, created_at")
        .single();

      return {
        id: row?.id ?? null,
        style: data.style,
        imageDataUrl,
        error: null,
        remainingToday: remainingDailyAiGenerations(usedToday + 1),
      };
    } catch {
      return { imageDataUrl: null, error: "No se pudo generar el fondo en este momento" };
    }
  });

export const listSavedAiBackgrounds = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const since = utcDayStartIso();
    const [{ count }, { data: rows }] = await Promise.all([
      supabaseAdmin
        .from("ai_background_generations")
        .select("id", { count: "exact", head: true })
        .eq("user_id", context.userId)
        .gte("created_at", since),
      supabaseAdmin
        .from("ai_background_generations")
        .select("id, style, image_path, created_at")
        .eq("user_id", context.userId)
        .is("deleted_at", null)
        .not("image_path", "is", null)
        .order("created_at", { ascending: false })
        .limit(12),
    ]);

    const items: { id: string; style: string; url: string; createdAt: string }[] = [];
    for (const row of rows ?? []) {
      if (!row.image_path) continue;
      const { data: signed } = await supabaseAdmin.storage
        .from("match-photos")
        .createSignedUrl(row.image_path, 600);
      if (signed?.signedUrl) {
        items.push({
          id: row.id,
          style: row.style,
          url: signed.signedUrl,
          createdAt: row.created_at,
        });
      }
    }

    return {
      items,
      remainingToday: remainingDailyAiGenerations(count ?? 0),
      limit: AI_DAILY_BACKGROUND_LIMIT,
    };
  });

export const deleteSavedAiBackground = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row } = await supabaseAdmin
      .from("ai_background_generations")
      .select("id, image_path")
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!row) return { ok: false };
    if (row.image_path) {
      await supabaseAdmin.storage.from("match-photos").remove([row.image_path]);
    }
    await supabaseAdmin
      .from("ai_background_generations")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", data.id)
      .eq("user_id", context.userId);
    return { ok: true };
  });