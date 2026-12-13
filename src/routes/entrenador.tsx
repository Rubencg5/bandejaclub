import { createFileRoute, Link } from "@tanstack/react-router";
import { Mic, Square } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { useVoiceCoach } from "@/hooks/use-voice-coach";
import { useAuthSession } from "@/lib/auth-context";

export const Route = createFileRoute("/entrenador")({
  head: () => ({
    meta: [
      { title: "Entrenador de voz — Bandeja" },
      {
        name: "description",
        content: "Habla con tu entrenador de pádel: técnica, táctica, físico y planes de entrenamiento.",
      },
      { property: "og:title", content: "Entrenador de voz — Bandeja" },
      {
        property: "og:description",
        content: "Habla con tu entrenador de pádel: técnica, táctica, físico y planes de entrenamiento.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CoachPage,
});

const IDEAS = [
  "Mi bandeja se me va siempre a la red",
  "¿Cómo salgo bien de la pared de fondo?",
  "Dame un plan de 4 semanas",
];

function CoachPage() {
  const { user, profile, loading } = useAuthSession();

  if (loading) return <AppShell title="Entrenador">{null}</AppShell>;
  if (!user) {
    return (
      <AppShell title="Entrenador">
        <p className="text-muted-foreground">
          El entrenador completo es para jugadores con cuenta en Bandeja.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button asChild>
            <Link to="/login" search={{ mode: "signup", redirect: "/entrenador" }}>
              Crear cuenta
            </Link>
          </Button>
          <Button asChild variant="secondary">
            <Link to="/login" search={{ redirect: "/entrenador" }}>
              Ya tengo cuenta
            </Link>
          </Button>
        </div>
      </AppShell>
    );
  }
  return (
    <FullCoach
      player={
        profile
          ? {
              name: profile.display_name || profile.username,
              level: profile.level,
              side: profile.preferred_side,
              club: profile.home_club,
            }
          : null
      }
    />
  );
}

function FullCoach({ player }: { player: Parameters<typeof useVoiceCoach>[1] }) {
  const coach = useVoiceCoach("full", player);
  return (
    <AppShell title="Entrenador">
      <p className="text-muted-foreground">Cuéntale qué te falla y te dice qué corregir.</p>
      <Button
        size="lg"
        onClick={() => void coach.toggle()}
        disabled={coach.state === "loading"}
        aria-pressed={coach.state === "on"}
        className="mt-8 h-14 w-full text-base"
      >
        {coach.state === "on" ? (
          <>
            <Square className="h-4 w-4 fill-current" aria-hidden /> Terminar conversación
          </>
        ) : (
          <>
            <Mic className="h-5 w-5" aria-hidden />
            {coach.state === "loading" ? "Conectando…" : "Habla con el entrenador"}
          </>
        )}
      </Button>
      <p role="status" aria-live="polite" className="mt-4 text-sm text-muted-foreground">
        {coach.status}
      </p>
      <ul className="mt-8 grid gap-2">
        {IDEAS.map((q) => (
          <li key={q} className="rounded-full bg-card px-4 py-3 text-sm">
            “{q}”
          </li>
        ))}
      </ul>
    </AppShell>
  );
}
