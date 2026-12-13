import { useAuthSession } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Restablecer contraseña — Bandeja" },
      { name: "description", content: "Elige una nueva contraseña para tu cuenta de Bandeja." },
      { property: "og:title", content: "Restablecer contraseña — Bandeja" },
      {
        property: "og:description",
        content: "Elige una nueva contraseña para tu cuenta de Bandeja.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const { recovery } = useAuthSession();
  const [password, setPassword] = useState("");
  const [isRecovery, setIsRecovery] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined" && window.location.hash.includes("type=recovery")) {
      setIsRecovery(true);
    }
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isRecovery && !recovery) {
      toast.error("Abre el enlace de recuperación de tu correo");
      return;
    }
    if (password.length < 6) {
      toast.error("Mínimo 6 caracteres");
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      toast.success("Contraseña actualizada");
      navigate({ to: "/feed", replace: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo actualizar");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-background px-6 pb-12 pt-24 text-foreground">
      <div className="mx-auto max-w-md">
        <h1 className="headline text-[3rem]">Nueva contraseña</h1>
        {!isRecovery && (
          <p className="mt-3 text-sm text-muted-foreground">
            Abre este enlace desde el correo de recuperación para actualizar tu contraseña.
          </p>
        )}
        <form onSubmit={handleSubmit} className="mt-8 space-y-4">
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Nueva contraseña (mín. 6 caracteres)"
            aria-label="Nueva contraseña"
            className="field"
          />
          <Button
            type="submit"
            size="lg"
            disabled={busy || (!isRecovery && !recovery)}
            className="w-full"
          >
            {busy ? "Guardando..." : "Guardar contraseña"}
          </Button>
        </form>
      </div>
    </div>
  );
}
