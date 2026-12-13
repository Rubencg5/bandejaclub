import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const deleteMyAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const uid = context.userId;

    for (const bucket of ["avatars", "match-photos"] as const) {
      const { data: files } = await supabaseAdmin.storage.from(bucket).list(uid, { limit: 100 });
      if (files && files.length > 0) {
        const paths = files.map((f) => `${uid}/${f.name}`);
        await supabaseAdmin.storage.from(bucket).remove(paths);
      }
    }

    await supabaseAdmin.from("workouts").delete().eq("user_id", uid);
    await supabaseAdmin.from("watch_connections").delete().eq("user_id", uid);
    await supabaseAdmin.from("ai_background_generations").delete().eq("user_id", uid);

    const { error } = await supabaseAdmin.auth.admin.deleteUser(uid);
    if (error) {
      console.error("[account:delete] failed", { uid, error });
      return { ok: false as const, error: "No se pudo borrar la cuenta en este momento" };
    }
    return { ok: true as const };
  });