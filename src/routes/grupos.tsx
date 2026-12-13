import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Plus, Trophy, UserMinus, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";
import { MoreDetails } from "@/components/MoreDetails";
import { CompactList } from "@/components/CompactList";
import { AppShell } from "@/components/AppShell";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { useAuthSession } from "@/lib/auth-context";
import {
  canKickGroupMember,
  computeGroupStats,
  sortGroupRanking,
  type GroupMatchInput,
  type GroupMemberProfile,
  type GroupPeriod,
  type GroupRankingTab,
  type GroupWorkoutInput,
} from "@/lib/groups";
import { metersToKilometers } from "@/lib/workouts";

export const Route = createFileRoute("/grupos")({
  validateSearch: (search: Record<string, unknown>) => ({
    id: typeof search["id"] === "string" ? search["id"] : undefined,
    invitacion: typeof search["invitacion"] === "string" ? search["invitacion"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Grupos — Bandeja" },
      {
        name: "description",
        content: "Grupos de pádel, rankings por periodo y estadísticas compartidas en Bandeja.",
      },
      { property: "og:title", content: "Grupos — Bandeja" },
      { property: "og:description", content: "Rankings de tu grupo de pádel en Bandeja." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: GruposPage,
});

const PERIODS: [GroupPeriod, string][] = [
  ["week", "Semana"],
  ["month", "Mes"],
  ["all", "Total"],
];

const TABS: [GroupRankingTab, string][] = [
  ["matches", "Partidos"],
  ["wins", "Victorias"],
  ["winRate", "% Victorias"],
  ["streak", "Racha"],
  ["distance", "Distancia"],
  ["calories", "Calorías"],
  ["minutes", "Minutos"],
];

function GruposPage() {
  const { id: selectedId, invitacion } = Route.useSearch();
  const navigate = useNavigate();
  const cache = useQueryClient();
  const { user, loading: authLoading } = useAuthSession();

  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [creating, setCreating] = useState(false);
  const [inviteUsername, setInviteUsername] = useState("");
  const [addingMember, setAddingMember] = useState(false);
  const [period, setPeriod] = useState<GroupPeriod>("all");
  const [tab, setTab] = useState<GroupRankingTab>("wins");

  useEffect(() => {
    if (!user || !invitacion) return;
    void (async () => {
      const { data: gid, error } = await supabase.rpc("join_group_by_invite", {
        _code: invitacion,
      });
      if (error) {
        toast.error(error.message || "No se pudo unir al grupo");
        return;
      }
      toast.success("Te has unido al grupo");
      await cache.invalidateQueries({ queryKey: ["my-groups", user.id] });
      if (gid) navigate({ to: "/grupos", search: { id: gid, invitacion: undefined } });
    })();
  }, [user, invitacion, cache, navigate]);

  const { data: groups = [], isLoading: loadingGroups } = useQuery({
    queryKey: ["my-groups", user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("groups")
        .select("id, name, description, creator_id, invite_code, created_at")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const activeGroup = useMemo(
    () => groups.find((g) => g.id === selectedId) ?? groups[0] ?? null,
    [groups, selectedId],
  );

  const { data: detail } = useQuery({
    queryKey: ["group-detail", activeGroup?.id],
    enabled: Boolean(activeGroup?.id),
    queryFn: async () => {
      const gid = activeGroup!.id;
      const { data: rawMembers, error: mErr } = await supabase
        .from("group_members")
        .select("user_id, role, profiles(username, display_name, avatar_url)")
        .eq("group_id", gid);
      if (mErr) throw mErr;

      const members: GroupMemberProfile[] = (rawMembers ?? []).map((row) => {
        const p = row.profiles as unknown as {
          username: string;
          display_name: string | null;
          avatar_url: string | null;
        } | null;
        return {
          user_id: row.user_id,
          role: row.role === "creator" ? "creator" : "member",
          username: p?.username ?? "jugador",
          display_name: p?.display_name ?? null,
          avatar_url: p?.avatar_url ?? null,
        };
      });

      const memberIds = members.map((m) => m.user_id);
      if (memberIds.length === 0) {
        return { members, matches: [] as GroupMatchInput[], workouts: [] as GroupWorkoutInput[] };
      }

      const { data: mpRows } = await supabase
        .from("match_players")
        .select("match_id")
        .in("user_id", memberIds)
        .limit(400);
      const matchIds = [...new Set((mpRows ?? []).map((r) => r.match_id))];

      const [matchesRes, workoutsRes] = await Promise.all([
        matchIds.length
          ? supabase
              .from("matches")
              .select(
                "id, played_at, duration_minutes, confirmation_status, winner_team, match_players(user_id, team)",
              )
              .in("id", matchIds)
              .eq("confirmation_status", "confirmed")
              .order("played_at", { ascending: false })
              .limit(300)
          : Promise.resolve({ data: [] }),
        supabase
          .from("workouts")
          .select("user_id, started_at, duration_minutes, calories, distance_meters")
          .in("user_id", memberIds)
          .order("started_at", { ascending: false })
          .limit(300),
      ]);

      const matches: GroupMatchInput[] = (matchesRes.data ?? []).map((m) => ({
        id: m.id,
        played_at: m.played_at,
        duration_minutes: m.duration_minutes,
        confirmed: m.confirmation_status === "confirmed",
        winner_team: (m.winner_team === "A" || m.winner_team === "B" ? m.winner_team : "draw") as
          "A" | "B" | "draw",
        players: (
          (m.match_players as unknown as { user_id: string | null; team: string }[]) ?? []
        ).map((p) => ({
          user_id: p.user_id,
          team: p.team === "B" ? "B" : "A",
        })),
      }));

      const workouts: GroupWorkoutInput[] = (workoutsRes.data ?? []).map((w) => ({
        user_id: w.user_id,
        started_at: w.started_at,
        duration_minutes: w.duration_minutes,
        calories: w.calories,
        distance_meters: w.distance_meters,
      }));

      return { members, matches, workouts };
    },
  });

  const stats = useMemo(() => {
    if (!detail) return null;
    return computeGroupStats(detail.members, detail.matches, detail.workouts, period);
  }, [detail, period]);

  const rankedRows = useMemo(() => (stats ? sortGroupRanking(stats.rows, tab) : []), [stats, tab]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const name = newName.trim();
    if (name.length < 2) {
      toast.error("Pon un nombre de al menos 2 caracteres");
      return;
    }
    setCreating(true);
    try {
      const { data, error } = await supabase
        .from("groups")
        .insert({ name, description: newDesc.trim() || null, creator_id: user.id })
        .select("id")
        .single();
      if (error) {
        toast.error("No se pudo crear el grupo");
        return;
      }
      setNewName("");
      setNewDesc("");
      toast.success("Grupo creado");
      await cache.invalidateQueries({ queryKey: ["my-groups", user.id] });
      navigate({ to: "/grupos", search: { id: data.id, invitacion: undefined } });
    } finally {
      setCreating(false);
    }
  };

  const handleAddByUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroup || !inviteUsername.trim()) return;
    setAddingMember(true);
    try {
      const { error } = await supabase.rpc("add_group_member_by_username", {
        _group_id: activeGroup.id,
        _username: inviteUsername.trim(),
      });
      if (error) {
        toast.error(error.message || "No se pudo añadir al jugador");
        return;
      }
      setInviteUsername("");
      toast.success("Jugador añadido al grupo");
      await cache.invalidateQueries({ queryKey: ["group-detail", activeGroup.id] });
    } finally {
      setAddingMember(false);
    }
  };

  const handleKick = async (targetUserId: string) => {
    if (!activeGroup) return;
    const { error } = await supabase
      .from("group_members")
      .delete()
      .eq("group_id", activeGroup.id)
      .eq("user_id", targetUserId);
    if (error) {
      toast.error("No se pudo expulsar al jugador");
      return;
    }
    toast.success("Jugador expulsado");
    await cache.invalidateQueries({ queryKey: ["group-detail", activeGroup.id] });
  };

  const copyInviteLink = async () => {
    if (!activeGroup) return;
    const url = `${window.location.origin}/grupos?invitacion=${activeGroup.invite_code}`;
    await navigator.clipboard.writeText(url);
    toast.success("Enlace de invitación copiado");
  };

  const formatMetricValue = (row: (typeof rankedRows)[number]) => {
    if (tab === "matches") return `${row.matches}`;
    if (tab === "wins") return `${row.wins}`;
    if (tab === "winRate") return `${row.winRate}%`;
    if (tab === "streak") return `${row.bestStreak}`;
    if (!row.hasWatchData) return "sin datos";
    if (tab === "distance")
      return row.distanceMeters
        ? `${metersToKilometers(row.distanceMeters).toFixed(1)} km`
        : "sin datos";
    if (tab === "calories") return row.calories ? `${row.calories} kcal` : "sin datos";
    return row.workoutMinutes ? `${row.workoutMinutes} min` : "sin datos";
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="headline text-4xl sm:text-5xl">Grupos</h1>
          </div>
        </div>

        {!authLoading && !user && (
          <div className="rounded-3xl bg-card p-6 text-center space-y-3">
            <p className="text-sm text-muted-foreground">
              Inicia sesión para crear grupos y ver sus rankings.
            </p>
            <Link
              to="/login"
              className="inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground"
            >
              Entrar
            </Link>
          </div>
        )}

        {user && (
          <>
            <MoreDetails label="Crear grupo">
              <form onSubmit={handleCreate} className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Plus className="h-4 w-4 text-primary" />
                  Crear grupo nuevo
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Nombre del grupo (ej. Padel Jueves)"
                    maxLength={80}
                  />
                  <Input
                    value={newDesc}
                    onChange={(e) => setNewDesc(e.target.value)}
                    placeholder="Descripción breve (opcional)"
                    maxLength={200}
                  />
                  <Button type="submit" disabled={creating} className="shrink-0">
                    {creating ? "Creando..." : "Crear"}
                  </Button>
                </div>
              </form>
            </MoreDetails>

            {loadingGroups ? (
              <p className="text-sm text-muted-foreground">Cargando grupos...</p>
            ) : groups.length === 0 ? (
              <div className="rounded-3xl bg-card p-6 text-center text-sm text-muted-foreground">
                Todavía no estás en ningún grupo.
              </div>
            ) : (
              <div className="space-y-5">
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {groups.map((g) => (
                    <Button
                      key={g.id}
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        navigate({ to: "/grupos", search: { id: g.id, invitacion: undefined } })
                      }
                      className={`h-9 shrink-0 rounded-full px-4 text-sm font-semibold ${
                        activeGroup?.id === g.id
                          ? "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground"
                          : "bg-card text-foreground hover:bg-secondary"
                      }`}
                    >
                      <Users className="mr-1.5 h-3.5 w-3.5" />
                      {g.name}
                    </Button>
                  ))}
                </div>

                {activeGroup && (
                  <div className="space-y-5">
                    <div className="border-b border-border pb-6 space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h2 className="headline text-3xl text-foreground">{activeGroup.name}</h2>
                          {activeGroup.description && (
                            <p className="mt-1 text-sm text-foreground/75">
                              {activeGroup.description}
                            </p>
                          )}
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => void copyInviteLink()}
                          className="bg-accent text-accent-foreground hover:bg-accent/90"
                        >
                          <Copy className="mr-1.5 h-3.5 w-3.5" />
                          Copiar enlace
                        </Button>
                      </div>

                      <MoreDetails label="Estadísticas del grupo">
                        {stats && (
                          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                            <div className="py-3">
                              <p className="text-xs text-foreground/70">Partidos confirmados</p>
                              <p className="headline mt-1 text-3xl tabular-nums">
                                {stats.totalMatches}
                              </p>
                            </div>
                            <div className="py-3">
                              <p className="text-xs text-foreground/70">Minutos jugados</p>
                              <p className="headline mt-1 text-3xl tabular-nums">
                                {stats.totalMinutes}
                              </p>
                            </div>
                            <div className="col-span-2 py-3 sm:col-span-1">
                              <p className="text-xs text-foreground/70">Pareja con más victorias</p>
                              {stats.topPair ? (
                                <p className="mt-1 text-sm font-bold text-accent">
                                  {stats.topPair.names[0]} & {stats.topPair.names[1]} (
                                  {stats.topPair.wins})
                                </p>
                              ) : (
                                <p className="mt-1 text-sm text-foreground/60">Sin datos aún</p>
                              )}
                            </div>
                          </div>
                        )}
                      </MoreDetails>
                    </div>

                    {activeGroup.creator_id === user.id && (
                      <MoreDetails label="Añadir jugadores">
                        <form onSubmit={handleAddByUsername} className="flex gap-2">
                          <Input
                            value={inviteUsername}
                            onChange={(e) => setInviteUsername(e.target.value)}
                            placeholder="Añadir por @usuario"
                          />
                          <Button type="submit" disabled={addingMember} className="shrink-0">
                            <UserPlus className="mr-1.5 h-4 w-4" />
                            Añadir
                          </Button>
                        </form>
                      </MoreDetails>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex gap-1 rounded-full bg-card p-1">
                        {PERIODS.map(([p, label]) => (
                          <Button
                            key={p}
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => setPeriod(p)}
                            className={`h-8 rounded-full px-3 text-xs font-semibold ${
                              period === p
                                ? "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground"
                                : "text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            {label}
                          </Button>
                        ))}
                      </div>
                      <span className="text-xs text-muted-foreground">
                        Solo partidos confirmados
                      </span>
                    </div>

                    <select
                      aria-label="Ranking del grupo"
                      className="field"
                      value={tab}
                      onChange={(e) => {
                        const choice = TABS.find(([value]) => value === e.target.value);
                        if (choice) setTab(choice[0]);
                      }}
                    >
                      {TABS.map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>

                    <div className="space-y-2">
                      <CompactList>
                        {rankedRows.map((row, idx) => (
                          <div
                            key={row.member.user_id}
                            className="flex items-center justify-between gap-3 border-b border-border py-4"
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <span className="w-6 text-center text-sm font-bold tabular-nums text-muted-foreground">
                                {idx === 0 ? (
                                  <Trophy className="inline h-4 w-4 text-primary" />
                                ) : (
                                  idx + 1
                                )}
                              </span>
                              <PlayerAvatar
                                name={row.member.display_name || row.member.username}
                                path={row.member.avatar_url}
                                className="h-9 w-9"
                              />
                              <div className="min-w-0">
                                <Link
                                  to="/u/$username"
                                  params={{ username: row.member.username }}
                                  className="block truncate text-sm font-semibold hover:text-primary"
                                >
                                  {row.member.display_name || `@${row.member.username}`}
                                </Link>
                                <p className="text-xs text-muted-foreground">
                                  @{row.member.username}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <span
                                className={`rounded-full px-3 py-1 text-sm font-bold tabular-nums ${
                                  formatMetricValue(row) === "sin datos"
                                    ? "bg-muted text-muted-foreground text-xs font-medium"
                                    : idx === 0
                                      ? "bg-accent text-accent-foreground"
                                      : "bg-background text-foreground"
                                }`}
                              >
                                {formatMetricValue(row)}
                              </span>
                              {canKickGroupMember(
                                activeGroup.creator_id,
                                user.id,
                                row.member.user_id,
                              ) && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  aria-label="Expulsar miembro"
                                  onClick={() => void handleKick(row.member.user_id)}
                                  className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive"
                                >
                                  <UserMinus className="h-4 w-4" />
                                </Button>
                              )}
                            </div>
                          </div>
                        ))}
                      </CompactList>
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
