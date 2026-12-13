import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Search, Trophy, UserMinus, UserPlus } from "lucide-react";
import { CompactList } from "@/components/CompactList";
import { AppShell } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { useAuthSession } from "@/lib/auth-context";

const buscarSearchSchema = z.object({
  tab: z.enum(["jugadores", "ranking", "notificaciones"]).optional(),
});

export const Route = createFileRoute("/buscar")({
  validateSearch: buscarSearchSchema,
  head: () => ({
    meta: [
      { title: "Buscar y Rankings — Bandeja" },
      {
        name: "description",
        content:
          "Busca jugadores de pádel, consulta rankings por club y revisa tus notificaciones.",
      },
      { property: "og:title", content: "Buscar y Rankings — Bandeja" },
      { property: "og:description", content: "Busca jugadores de pádel y rankings por club." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: BuscarPage,
});

function BuscarPage() {
  const { tab: initialTab } = Route.useSearch();
  const { user } = useAuthSession();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"jugadores" | "ranking" | "notificaciones">(
    initialTab ?? "jugadores",
  );
  const [queryText, setQueryText] = useState("");
  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);

  const { data: players = [] } = useQuery({
    queryKey: ["search-players", queryText, user?.id],
    enabled: tab === "jugadores",
    queryFn: async () => {
      let q = supabase
        .from("profiles")
        .select("id, username, display_name, home_club, level, rating, preferred_side")
        .order("display_name")
        .limit(25);
      if (queryText.trim()) {
        const clean = queryText.replace(/[^\p{L}\p{N}_ @-]/gu, "").trim();
        q = q.or(`display_name.ilike.%${clean}%,username.ilike.%${clean}%`);
      }
      const { data } = await q;
      const { data: myFollows } = user
        ? await supabase.from("follows").select("following_id").eq("follower_id", user.id)
        : { data: [] };
      const followSet = new Set((myFollows ?? []).map((f) => f.following_id));
      return (data ?? []).map((p) => ({ ...p, isFollowing: followSet.has(p.id) }));
    },
  });

  const { data: clubRankings = [] } = useQuery({
    queryKey: ["club-rankings"],
    enabled: tab === "ranking",
    queryFn: async () => {
      const { data, error } = await supabase.rpc("club_rankings_with_municipality");
      if (error) throw error;
      const boards = new Map<
        string,
        {
          municipality: string | null;
          leaders: Array<{ username: string; display_name: string; wins: number; matches: number }>;
        }
      >();
      for (const row of data ?? []) {
        const entry = boards.get(row.club) ?? {
          municipality: row.municipality ?? null,
          leaders: [],
        };
        entry.leaders.push({
          username: row.username,
          display_name: row.display_name,
          wins: Number(row.wins),
          matches: Number(row.played),
        });
        boards.set(row.club, entry);
      }
      return Array.from(boards.entries()).map(([club, entry]) => ({
        club,
        municipality: entry.municipality,
        leaders: entry.leaders,
      }));
    },
  });

  const { data: notifications = [] } = useQuery({
    queryKey: ["notifications", user?.id],
    enabled: tab === "notificaciones" && !!user,
    queryFn: async () => {
      if (!user) return [];
      const { data } = await supabase
        .from("notifications")
        .select(
          "id, type, match_id, read, created_at, actor:profiles!notifications_actor_id_fkey(display_name, username)",
        )
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(30);
      return data ?? [];
    },
  });

  const toggleFollow = useMutation({
    mutationFn: async ({ targetId, isFollowing }: { targetId: string; isFollowing: boolean }) => {
      if (!user) return;
      if (isFollowing) {
        const { error } = await supabase
          .from("follows")
          .delete()
          .eq("follower_id", user.id)
          .eq("following_id", targetId);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("follows")
          .insert({ follower_id: user.id, following_id: targetId });
        if (error) throw error;
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["search-players"] }),
    onError: () => toast.error("No se pudo actualizar el seguimiento"),
  });

  // Al abrir las notificaciones se marcan como leídas; las nuevas siguen
  // resaltadas en esta visita para que se distingan.
  const hasUnread = notifications.some((n) => !n.read);
  useEffect(() => {
    if (!user || tab !== "notificaciones" || !hasUnread) return;
    void supabase
      .from("notifications")
      .update({ read: true })
      .eq("user_id", user.id)
      .eq("read", false)
      .then(({ error }) => {
        if (!error) void queryClient.invalidateQueries({ queryKey: ["notifications-unread"] });
      });
  }, [user, tab, hasUnread, queryClient]);

  const notifText = (type: string) => {
    switch (type) {
      case "like":
        return "le dio like a tu partido";
      case "comment":
        return "comentó en tu partido";
      case "follow":
        return "empezó a seguirte";
      case "match_tag":
        return "te añadió a un partido";
      case "story_mention":
        return "te mencionó en su historia";
      case "match_confirmed":
        return "confirmó el resultado de tu partido";
      case "match_rejected":
        return "rechazó el resultado de tu partido";
      case "match_claimed":
        return "se unió a tu partido por invitación";
      case "challenge":
        return "te ha retado a un partido";
      case "chat":
        return "te ha enviado un mensaje";
      case "dm":
        return "te ha enviado un mensaje directo";
      default:
        return "interactuó contigo";
    }
  };

  const pill = (active: boolean) =>
    `h-10 shrink-0 gap-1.5 px-4 text-sm font-semibold ${
      active
        ? "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground"
        : "bg-card text-foreground hover:bg-secondary hover:text-foreground"
    }`;

  return (
    <AppShell title="Explorar">
      <div className="mb-5 flex gap-2 overflow-x-auto" role="tablist" aria-label="Secciones">
        <Button
          variant="ghost"
          type="button"
          role="tab"
          aria-selected={tab === "jugadores"}
          onClick={() => setTab("jugadores")}
          className={pill(tab === "jugadores")}
        >
          <Search className="h-3.5 w-3.5" />
          Jugadores
        </Button>
        <Button
          variant="ghost"
          type="button"
          role="tab"
          aria-selected={tab === "ranking"}
          onClick={() => setTab("ranking")}
          className={pill(tab === "ranking")}
        >
          <Trophy className="h-3.5 w-3.5" />
          Clubes
        </Button>
        <Button
          variant="ghost"
          type="button"
          role="tab"
          aria-selected={tab === "notificaciones"}
          onClick={() => setTab("notificaciones")}
          className={pill(tab === "notificaciones")}
        >
          <Bell className="h-3.5 w-3.5" />
          Avisos
        </Button>
      </div>

      {tab === "jugadores" && (
        <div className="space-y-3">
          <input
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Buscar por nombre o @usuario..."
            aria-label="Buscar jugadores"
            className="field"
          />
          <div className="space-y-2">
            <CompactList>
              {players.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-3 rounded-3xl bg-card p-4"
                >
                  <Link
                    to="/u/$username"
                    params={{ username: p.username }}
                    className="min-w-0 flex-1"
                  >
                    <p className="truncate text-base font-semibold">{p.display_name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      @{p.username} · Nivel {Number(p.rating).toFixed(2)}
                      {p.home_club ? ` · ${p.home_club}` : ""}
                    </p>
                  </Link>
                  {user && user.id !== p.id && (
                    <Button
                      variant="ghost"
                      type="button"
                      onClick={() =>
                        toggleFollow.mutate({ targetId: p.id, isFollowing: p.isFollowing })
                      }
                      className={`h-9 gap-1 px-4 text-xs font-semibold ${
                        p.isFollowing
                          ? "bg-background text-foreground hover:bg-secondary hover:text-foreground"
                          : "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground"
                      }`}
                    >
                      {p.isFollowing ? (
                        <UserMinus className="h-3.5 w-3.5" />
                      ) : (
                        <UserPlus className="h-3.5 w-3.5" />
                      )}
                      {p.isFollowing ? "Siguiendo" : "Seguir"}
                    </Button>
                  )}
                </div>
              ))}
            </CompactList>
          </div>
        </div>
      )}

      {tab === "ranking" && (
        <div className="space-y-3">
          {clubRankings.length === 0 ? (
            <div className="rounded-3xl bg-card p-8 text-center text-sm text-muted-foreground">
              Todavía no hay rankings disponibles.
            </div>
          ) : (
            <CompactList>
              {clubRankings.map((c) => (
                <section key={c.club} className="border-b border-border py-5">
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 className="text-xl font-bold text-foreground">{c.club}</h2>
                    {c.municipality && (
                      <span className="text-xs font-medium text-muted-foreground">
                        {c.municipality}
                      </span>
                    )}
                  </div>
                  <div className="mt-3 space-y-1.5">
                    {c.leaders.map((l, idx) => (
                      <Link
                        key={l.username}
                        to="/u/$username"
                        params={{ username: l.username }}
                        className="flex items-center justify-between gap-3 border-b border-border py-3 text-sm transition-colors hover:bg-secondary"
                      >
                        <span className="flex min-w-0 items-center gap-3 font-semibold">
                          <span
                            className={`font-score flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                              idx === 0
                                ? "bg-highlight text-highlight-foreground"
                                : "bg-card text-foreground"
                            }`}
                          >
                            {idx + 1}
                          </span>
                          <span className="truncate">{l.display_name}</span>
                        </span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          <strong className="font-score text-sm text-foreground">{l.wins}V</strong>{" "}
                          / {l.matches}PJ
                        </span>
                      </Link>
                    ))}
                  </div>
                </section>
              ))}
            </CompactList>
          )}
        </div>
      )}

      {tab === "notificaciones" && (
        <div className="space-y-3">
          {!user ? (
            <div className="rounded-3xl bg-card p-8 text-center">
              <Link to="/login" className="text-sm font-semibold text-primary">
                Inicia sesión para ver tus notificaciones
              </Link>
            </div>
          ) : (
            <>
              {notifications.length === 0 ? (
                <div className="rounded-3xl bg-card p-8 text-center text-sm text-muted-foreground">
                  No tienes notificaciones nuevas.
                </div>
              ) : (
                <CompactList>
                  {notifications.map((n) => (
                    <div
                      key={n.id}
                      className={`flex gap-3 rounded-3xl p-4 text-sm ${
                        n.read ? "bg-card" : "bg-primary-soft"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read ? "bg-transparent" : "bg-primary"}`}
                      />
                      <div className="min-w-0">
                        <p>
                          <strong className="font-semibold">
                            {n.actor?.display_name ?? "Alguien"}
                          </strong>{" "}
                          {notifText(n.type)}
                        </p>
                        {(n.type === "challenge" || n.type === "chat") && (
                          <Link
                            to="/quedadas"
                            className="mt-1.5 inline-block text-xs font-semibold text-primary"
                          >
                            Abrir retos y chat →
                          </Link>
                        )}
                        {n.type === "story_mention" && (
                          <Link to="/feed" className="mt-1.5 inline-block text-xs font-semibold text-primary">
                            Ver y resubir la historia →
                          </Link>
                        )}
                        {n.match_id && (
                          <Link
                            to="/partido/$id"
                            params={{ id: n.match_id }}
                            search={n.type === "match_tag" ? { story: "1" } : {}}
                            className="mt-1.5 inline-block text-xs font-semibold text-primary"
                          >
                            {n.type === "match_tag" ? "Publicar mi historia →" : "Ver partido →"}
                          </Link>
                        )}
                      </div>
                    </div>
                  ))}
                </CompactList>
              )}
            </>
          )}
        </div>
      )}
    </AppShell>
  );
}
