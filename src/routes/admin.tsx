import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AppShell } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { useAuthSession } from "@/lib/auth-context";
import { useIsAdmin } from "@/hooks/use-is-admin";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [{ title: "Administración — Bandeja" }, { name: "robots", content: "noindex" }],
  }),
  component: AdminPage,
});

type Metrics = {
  players: number;
  players_7d: number;
  demo_players: number;
  active_players_7d: number;
  matches: number;
  matches_7d: number;
  matches_confirmed: number;
  matches_pending: number;
  demo_matches: number;
  waitlist: number;
  waitlist_7d: number;
  messages: number;
  challenges: number;
  stories_active: number;
  groups: number;
  watches: number;
  workouts: number;
  signups_by_day: { day: string; count: number }[];
  recent_players: { username: string; display_name: string; created_at: string }[];
  top_players: { username: string; display_name: string; matches: number }[];
};

function Stat({ value, label, hint }: { value: number; label: string; hint?: string }) {
  return (
    <div className="rounded-3xl bg-card p-4">
      <p className="font-score text-3xl font-bold">{value}</p>
      <p className="mt-1 text-xs font-semibold">{label}</p>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function AdminPage() {
  const { user, loading: authLoading } = useAuthSession();
  const { isAdmin, loading } = useIsAdmin();
  const { data, error } = useQuery({
    queryKey: ["admin-metrics"],
    enabled: isAdmin,
    refetchInterval: 60000,
    queryFn: async () => {
      const { data: m, error: e } = await supabase.rpc("admin_metrics");
      if (e) throw e;
      return m as unknown as Metrics;
    },
  });

  if (authLoading || loading) return <AppShell title="Administración">{null}</AppShell>;
  if (!user || !isAdmin) {
    return (
      <AppShell title="Administración">
        <p className="text-muted-foreground">Esta sección es solo para el equipo de Bandeja.</p>
        <Link to="/feed" className="mt-4 inline-block font-semibold text-primary">
          Volver al inicio
        </Link>
      </AppShell>
    );
  }
  if (error) {
    return (
      <AppShell title="Administración">
        <p className="text-destructive">No se han podido cargar las métricas.</p>
      </AppShell>
    );
  }
  if (!data) return <AppShell title="Administración">{null}</AppShell>;

  const peak = Math.max(1, ...data.signups_by_day.map((d) => d.count));
  return (
    <AppShell title="Administración">
      <div className="space-y-8">
        <section>
          <h2 className="mb-3 text-xl font-bold">Jugadores</h2>
          <div className="grid grid-cols-2 gap-2.5">
            <Stat value={data.players} label="Con cuenta" hint={`+${data.players_7d} esta semana`} />
            <Stat value={data.active_players_7d} label="Activos esta semana" hint="Han jugado un partido" />
            <Stat value={data.waitlist} label="Lista de espera" hint={`+${data.waitlist_7d} esta semana`} />
            <Stat value={data.watches} label="Relojes conectados" hint={`${data.workouts} entrenos`} />
          </div>
        </section>

        <section>
          <h2 className="mb-3 text-xl font-bold">Partidos</h2>
          <div className="grid grid-cols-2 gap-2.5">
            <Stat value={data.matches} label="Anotados" hint={`+${data.matches_7d} esta semana`} />
            <Stat value={data.matches_confirmed} label="Confirmados" hint={`${data.matches_pending} pendientes`} />
          </div>
        </section>

        <section>
          <h2 className="mb-3 text-xl font-bold">Comunidad</h2>
          <div className="grid grid-cols-2 gap-2.5">
            <Stat value={data.messages} label="Mensajes" />
            <Stat value={data.challenges} label="Retos" />
            <Stat value={data.groups} label="Grupos" />
            <Stat value={data.stories_active} label="Historias activas" />
          </div>
        </section>

        <section>
          <h2 className="mb-3 text-xl font-bold">Altas en 14 días</h2>
          <div className="flex h-28 items-end gap-1" role="img" aria-label="Altas por día en los últimos 14 días">
            {data.signups_by_day.map((d) => (
              <div key={d.day} className="flex h-full flex-1 flex-col justify-end" title={`${d.day}: ${d.count}`}>
                <div
                  className={`rounded-t-md ${d.count ? "bg-primary" : "bg-secondary"}`}
                  style={{ height: `${Math.max(4, (d.count / peak) * 100)}%` }}
                />
              </div>
            ))}
          </div>
        </section>

        <section>
          <h2 className="mb-3 text-xl font-bold">Últimas altas</h2>
          <ul className="divide-y divide-border">
            {data.recent_players.map((p) => (
              <li key={p.username} className="flex items-center justify-between gap-3 py-3">
                <Link to="/u/$username" params={{ username: p.username }} className="min-w-0 truncate font-semibold">
                  {p.display_name} <span className="font-normal text-muted-foreground">@{p.username}</span>
                </Link>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {new Date(p.created_at).toLocaleDateString("es-ES", { day: "numeric", month: "short" })}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h2 className="mb-3 text-xl font-bold">Más activos</h2>
          <ul className="divide-y divide-border">
            {data.top_players.map((p) => (
              <li key={p.username} className="flex items-center justify-between gap-3 py-3">
                <Link to="/u/$username" params={{ username: p.username }} className="min-w-0 truncate font-semibold">
                  {p.display_name}
                </Link>
                <span className="shrink-0 text-xs text-muted-foreground">{p.matches} partidos</span>
              </li>
            ))}
          </ul>
        </section>

        <p className="text-xs text-muted-foreground">
          Sin contar los {data.demo_players} jugadores demo y sus {data.demo_matches} partidos.
        </p>
      </div>
    </AppShell>
  );
}
