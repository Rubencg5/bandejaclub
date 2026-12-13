import { safeReturnPath } from "@/lib/match-select";
import { Button } from "@/components/ui/button";
import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuthSession } from "@/lib/auth-context";
import { BrandLogo } from "@/components/BrandLogo";

const loginSearchSchema = z.object({
  redirect: z.string().optional(),
  mode: z.string().optional(),
});

export const Route = createFileRoute("/login")({
  validateSearch: loginSearchSchema,
  head: () => ({
    meta: [
      { title: "Entrar — Bandeja" },
      {
        name: "description",
        content: "Inicia sesión o crea tu cuenta en Bandeja para registrar partidos de pádel.",
      },
      { property: "og:title", content: "Entrar — Bandeja" },
      { property: "og:description", content: "Inicia sesión o crea tu cuenta en Bandeja." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const { redirect, mode: initialMode } = Route.useSearch();
  const { user } = useAuthSession();
  const [mode, setMode] = useState<"signin" | "signup" | "forgot">(
    initialMode === "signup" ? "signup" : "signin",
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmationSent, setConfirmationSent] = useState(false);

  useEffect(() => {
    if (user) void navigate({ to: safeReturnPath(redirect), replace: true });
  }, [user, redirect, navigate]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      toast.error("Introduce tu email");
      return;
    }
    setBusy(true);
    try {
      if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        toast.success("Te hemos enviado un enlace para cambiar tu contraseña");
        setMode("signin");
        return;
      }

      if (password.length < 6) {
        toast.error("La contraseña debe tener al menos 6 caracteres");
        return;
      }

      if (mode === "signup") {
        const cleanUsername = username
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9_]/g, "");
        if (cleanUsername.length < 3) {
          toast.error("El usuario debe tener al menos 3 caracteres (letras, números o _)");
          return;
        }
        const { data: taken } = await supabase
          .from("profiles")
          .select("id")
          .eq("username", cleanUsername)
          .maybeSingle();
        if (taken) {
          toast.error("Ese usuario ya está ocupado");
          return;
        }
        if (redirect) sessionStorage.setItem("bandeja:return", safeReturnPath(redirect));
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: {
              username: cleanUsername,
              display_name: displayName.trim() || cleanUsername,
            },
          },
        });
        if (error) throw error;
        if (!data.session) {
          setConfirmationSent(true);
          toast.success("Revisa tu correo para confirmar tu cuenta");
          return;
        }
        toast.success("¡Cuenta creada!");
        const target = safeReturnPath(redirect);
        navigate({ to: target, replace: true });
        return;
      }

      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw error;
      toast.success("¡Bienvenido de vuelta!");
      const target = safeReturnPath(redirect);
      navigate({ to: target, replace: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error de autenticación");
    } finally {
      setBusy(false);
    }
  };

  const tabClass = (active: boolean) =>
    `h-10 flex-1 rounded-full text-sm font-semibold ${
      active
        ? "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground"
        : "bg-card text-foreground hover:bg-secondary hover:text-foreground"
    }`;
  const heading =
    mode === "signup"
      ? "Crea tu cuenta"
      : mode === "forgot"
        ? "Recupera tu contraseña"
        : "Hola de nuevo";

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="mx-auto flex min-h-screen max-w-md flex-col px-6 pb-10 pt-8">
        <Link to="/" className="flex items-center gap-2" aria-label="Bandeja, ir al inicio">
          <BrandLogo />
        </Link>

        {confirmationSent ? (
          <div className="mt-16">
            <h1 className="headline text-[3rem]">Confirma tu correo</h1>
            <p className="mt-4 text-sm text-muted-foreground">
              Hemos enviado un enlace de confirmación a{" "}
              <strong className="text-foreground">{email}</strong>. Ábrelo para entrar en tu cuenta.
            </p>
            <Button
              variant="secondary"
              type="button"
              size="lg"
              onClick={() => {
                setConfirmationSent(false);
                setMode("signin");
              }}
              className="mt-8 w-full"
            >
              Volver a iniciar sesión
            </Button>
          </div>
        ) : (
          <div className="mt-16 flex flex-1 flex-col">
            <h1 className="headline text-[3rem]">{heading}</h1>
            <p className="mt-3 text-sm text-muted-foreground">
              Registra tus partidos de pádel, sigue tus estadísticas y comparte el marcador.
            </p>

            {mode !== "forgot" && (
              <div className="mt-8 flex gap-2">
                <Button
                  variant="ghost"
                  type="button"
                  onClick={() => setMode("signin")}
                  className={tabClass(mode === "signin")}
                >
                  Entrar
                </Button>
                <Button
                  variant="ghost"
                  type="button"
                  onClick={() => setMode("signup")}
                  className={tabClass(mode === "signup")}
                >
                  Crear cuenta
                </Button>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {mode === "signup" && (
                <>
                  <div>
                    <label htmlFor="login-name" className="eyebrow mb-1.5 block">
                      Nombre visible
                    </label>
                    <input
                      id="login-name"
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Ej. Jacobo Huerta"
                      className="field"
                    />
                  </div>
                  <div>
                    <label htmlFor="login-username" className="eyebrow mb-1.5 block">
                      Usuario único (@)
                    </label>
                    <input
                      id="login-username"
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="jacobo_padel"
                      className="field"
                    />
                  </div>
                </>
              )}

              <div>
                <label htmlFor="login-email" className="eyebrow mb-1.5 block">
                  Email
                </label>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tu@email.com"
                  className="field"
                />
              </div>

              {mode !== "forgot" && (
                <div>
                  <label htmlFor="login-password" className="eyebrow mb-1.5 block">
                    Contraseña
                  </label>
                  <input
                    id="login-password"
                    type="password"
                    autoComplete={mode === "signup" ? "new-password" : "current-password"}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    className="field"
                  />
                </div>
              )}

              <Button type="submit" size="lg" disabled={busy} className="mt-2 w-full">
                {busy
                  ? "Cargando..."
                  : mode === "signup"
                    ? "Crear cuenta"
                    : mode === "forgot"
                      ? "Enviar enlace de recuperación"
                      : "Iniciar sesión"}
              </Button>
            </form>

            {mode === "signin" && (
              <Button
                variant="ghost"
                type="button"
                onClick={() => setMode("forgot")}
                className="mt-3 w-full text-xs font-medium text-muted-foreground hover:bg-transparent hover:text-primary"
              >
                ¿Olvidaste tu contraseña?
              </Button>
            )}
            {mode === "forgot" && (
              <Button
                variant="ghost"
                type="button"
                onClick={() => setMode("signin")}
                className="mt-3 w-full text-xs font-medium text-muted-foreground hover:bg-transparent hover:text-primary"
              >
                Volver a iniciar sesión
              </Button>
            )}
            <p className="mt-5 text-center text-xs text-muted-foreground">
              Al continuar aceptas nuestras{" "}
              <Link to="/condiciones" className="font-medium text-primary hover:underline">
                Condiciones de uso
              </Link>{" "}
              y la{" "}
              <Link to="/privacidad" className="font-medium text-primary hover:underline">
                Política de privacidad
              </Link>
              .
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
