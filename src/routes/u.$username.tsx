import { MATCH_COLUMNS } from "@/lib/match-select";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { Button } from "@/components/ui/button";
import { useMemo, useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bar, BarChart, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Ban, Flag, LogOut, Pencil, UserMinus, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { MatchCard } from "@/components/MatchCard";
import { supabase } from "@/integrations/supabase/client";
import { useAuthSession } from "@/lib/auth-context";
import { computePlayerStats, parseSets, type MatchWithDetails } from "@/lib/padel";
import { UserRacketsSection } from "@/components/UserRacketsSection";
import { StravaSettingsCard } from "@/components/StravaSettingsCard";
import { computeRacketStats } from "@/lib/rackets";
import { ProfileConnections } from "@/components/ProfileConnections";
import { formatDelta, formatLevel, ratingDelta } from "@/lib/rating";
import { LevelQuiz } from "@/components/LevelQuiz";

export const Route = createFileRoute("/u/$username")({
  head: () => ({
    meta: [
      { title: "Perfil — Bandeja" },
      {
        name: "description",
        content: "Estadísticas de pádel, rachas, compañeros y partidos en Bandeja.",
      },
      { property: "og:title", content: "Perfil — Bandeja" },
      { property: "og:description", content: "Estadísticas de pádel y partidos en Bandeja." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ProfilePage,
});

function ProfilePage() {
  const { username } = Route.useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, profile: me, refreshProfile, signOut } = useAuthSession();
  const [tab, setTab] = useState<"stats" | "matches">("matches");
  const [statsView, setStatsView] = useState("resumen");
  const [visibleMatches, setVisibleMatches] = useState(3);
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [editClub, setEditClub] = useState("");
  const [quizOpen, setQuizOpen] = useState(false);
  const [editSide, setEditSide] = useState<"drive" | "reves">("drive");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [connections, setConnections] = useState<"followers" | "following" | null>(null);

  const { data: profileData, isLoading } = useQuery({
    queryKey: ["profile", username],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("username", username)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const isOwn = !!user && profileData?.id === user.id;
  const { data: levelHistory = [] } = useQuery({
    queryKey: ["level-history", profileData?.id],
    enabled: !!user && !!profileData,
    queryFn: async () => {
      if (!profileData) return [];
      const { data } = await supabase
        .from("level_history")
        .select("id, level_after, delta, created_at")
        .eq("user_id", profileData.id)
        .order("created_at", { ascending: false })
        .limit(40);
      return (data ?? [])
        .map((h) => ({ id: h.id, level: Number(h.level_after), delta: Number(h.delta), at: h.created_at }))
        .reverse();
    },
  });
  const lastChange = levelHistory.at(-1);
  const levelLocked = (profileData?.rated_matches ?? 0) > 0;
  const { data: isBlocked = false } = useQuery({
    queryKey: ["blocked", user?.id, profileData?.id],
    enabled: !!user && !!profileData,
    queryFn: async () => {
      if (!user || !profileData) return false;
      const { data } = await supabase
        .from("blocks")
        .select("blocked_id")
        .eq("blocker_id", user.id)
        .eq("blocked_id", profileData.id)
        .maybeSingle();
      return !!data;
    },
  });

  const { data: socialCounts } = useQuery({
    queryKey: ["profile-social", profileData?.id, user?.id],
    enabled: !!profileData?.id,
    queryFn: async () => {
      if (!profileData) return { followers: 0, following: 0, isFollowing: false };
      const [followersRes, followingRes, isFollowingRes] = await Promise.all([
        supabase
          .from("follows")
          .select("follower_id", { count: "exact", head: true })
          .eq("following_id", profileData.id),
        supabase
          .from("follows")
          .select("following_id", { count: "exact", head: true })
          .eq("follower_id", profileData.id),
        user
          ? supabase
              .from("follows")
              .select("follower_id")
              .eq("follower_id", user.id)
              .eq("following_id", profileData.id)
              .maybeSingle()
          : Promise.resolve({ data: null }),
      ]);
      return {
        followers: followersRes.count ?? 0,
        following: followingRes.count ?? 0,
        isFollowing: !!isFollowingRes.data,
      };
    },
  });

  const { data: matches = [] } = useQuery({
    queryKey: ["profile-matches", profileData?.id, user?.id],
    enabled: !!profileData?.id,
    queryFn: async (): Promise<MatchWithDetails[]> => {
      if (!profileData) return [];
      const matchIds: string[] = [];
      for (let offset = 0; ; offset += 500) {
        const { data: mpRows, error } = await supabase
          .from("match_players")
          .select("match_id")
          .eq("user_id", profileData.id)
          .order("id")
          .range(offset, offset + 499);
        if (error) throw error;
        matchIds.push(...(mpRows ?? []).map((r) => r.match_id));
        if ((mpRows?.length ?? 0) < 500) break;
      }
      if (matchIds.length === 0) return [];

      const pages = await Promise.all(
        Array.from({ length: Math.ceil(matchIds.length / 200) }, (_, i) =>
          supabase
            .from("matches")
            .select(
              `
          ${MATCH_COLUMNS},
          creator:profiles!matches_creator_id_fkey(id, username, display_name, avatar_url, level),
          match_players(id, match_id, user_id, guest_name, team, side, profile:profiles(id, username, display_name, avatar_url, level)),
          likes(user_id),
          comments(id)
        `,
            )
            .in("id", matchIds.slice(i * 200, (i + 1) * 200))
            .order("played_at", { ascending: false })
            .limit(200),
        ),
      );
      const failed = pages.find((p) => p.error);
      if (failed?.error) throw failed.error;
      const data = pages.flatMap((p) => p.data ?? []);

      return (data ?? []).map((row) => ({
        ...row,
        sets: parseSets(row.sets),
        winner_team: (row.winner_team as "A" | "B" | "draw" | null) ?? null,
        visibility: row.visibility as "public" | "followers" | "private",
        confirmation_status: row.confirmation_status as "pending" | "confirmed" | "rejected",
        creator: row.creator ? { ...row.creator, level: Number(row.creator.level) } : null,
        match_players: (row.match_players ?? []).map((mp) => ({
          ...mp,
          team: mp.team as "A" | "B",
          side: (mp.side as "drive" | "reves" | null) ?? null,
          profile: mp.profile ? { ...mp.profile, level: Number(mp.profile.level) } : null,
        })),
        likes_count: Array.isArray(row.likes) ? row.likes.length : 0,
        liked_by_me:
          user && Array.isArray(row.likes) ? row.likes.some((l) => l.user_id === user.id) : false,
        comments_count: Array.isArray(row.comments) ? row.comments.length : 0,
      }));
    },
  });

  const stats = useMemo(
    () => (profileData ? computePlayerStats(profileData.id, matches) : null),
    [profileData, matches],
  );

  const followMutation = useMutation({
    mutationFn: async () => {
      if (!user || !profileData) return;
      if (socialCounts?.isFollowing) {
        await supabase
          .from("follows")
          .delete()
          .eq("follower_id", user.id)
          .eq("following_id", profileData.id);
      } else {
        await supabase
          .from("follows")
          .insert({ follower_id: user.id, following_id: profileData.id });
      }
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["profile-social", profileData?.id] }),
  });

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    let avatarPath: string | null = null;
    if (avatarFile) {
      if (avatarFile.size > 5 * 1024 * 1024) {
        toast.error("La foto debe pesar menos de 5 MB");
        return;
      }
      avatarPath = `${user.id}/${crypto.randomUUID()}`;
      const { error } = await supabase.storage.from("avatars").upload(avatarPath, avatarFile);
      if (error) {
        toast.error(error.message);
        return;
      }
    }
    const { error } = await supabase
      .from("profiles")
      .update({
        display_name: editName.trim() || profileData?.display_name || "Jugador",
        home_club: editClub.trim() || null,
        preferred_side: editSide,
        ...(avatarPath ? { avatar_url: avatarPath } : {}),
      })
      .eq("id", user.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    await refreshProfile();
    queryClient.invalidateQueries({ queryKey: ["profile", username] });
    setEditing(false);
    toast.success("Perfil actualizado");
  };

  const handleBlock = async () => {
    if (!user || !profileData) return;
    const result = isBlocked
      ? await supabase
          .from("blocks")
          .delete()
          .eq("blocker_id", user.id)
          .eq("blocked_id", profileData.id)
      : await supabase.from("blocks").insert({ blocker_id: user.id, blocked_id: profileData.id });
    if (result.error) {
      toast.error("No se pudo actualizar el bloqueo");
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["blocked"] });
    await queryClient.invalidateQueries({ queryKey: ["feed"] });
    toast.success(isBlocked ? "Usuario desbloqueado" : "Usuario bloqueado");
  };

  const handleReport = async () => {
    if (!user || !profileData) return;
    const { error } = await supabase.from("reports").insert({
      reporter_id: user.id,
      target_user_id: profileData.id,
      reason: "Perfil inapropiado",
    });
    if (error) {
      toast.error("No se pudo enviar la denuncia");
      return;
    }
    toast.success("Usuario denunciado");
  };

  if (isLoading) {
    return (
      <AppShell>
        <div className="h-44 animate-pulse rounded-3xl bg-card" />
      </AppShell>
    );
  }

  if (!profileData) {
    return (
      <AppShell title="Perfil">
        <div className="rounded-3xl bg-card p-8 text-center">
          <p className="headline text-3xl">Jugador no encontrado</p>
          <Link to="/buscar" className="mt-3 inline-block text-sm font-semibold text-primary">
            Buscar jugadores
          </Link>
        </div>
      </AppShell>
    );
  }

  const bestPartner = stats?.partners.slice().sort((a, b) => b.winRate - a.winRate)[0];

  return (
    <AppShell>
      {connections && (
        <ProfileConnections
          profileId={profileData.id}
          kind={connections}
          onClose={() => setConnections(null)}
        />
      )}
      <div className="space-y-8">
        {/* Header */}
        <section>
          <div className="flex items-start justify-between gap-3">
            <PlayerAvatar
              name={profileData.display_name}
              path={profileData.avatar_url}
              className="h-20 w-20 text-2xl"
            />

            {isOwn ? (
              <div className="flex gap-1.5">
                <Button
                  variant="ghost"
                  type="button"
                  onClick={() => {
                    setEditName(profileData.display_name);
                    setEditClub(profileData.home_club ?? "");
                    setEditSide(profileData.preferred_side === "reves" ? "reves" : "drive");
                    setEditing(true);
                  }}
                  aria-label="Editar perfil"
                  className="h-10 w-10 bg-card text-foreground hover:bg-secondary"
                >
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  type="button"
                  onClick={async () => {
                    await signOut();
                    navigate({ to: "/", replace: true });
                  }}
                  aria-label="Cerrar sesión"
                  className="h-10 w-10 bg-card text-muted-foreground hover:bg-destructive-soft hover:text-destructive"
                >
                  <LogOut className="h-4 w-4" />
                </Button>
              </div>
            ) : (
              user && (
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="ghost"
                    type="button"
                    onClick={() => followMutation.mutate()}
                    className={`h-10 gap-1.5 px-4 text-xs font-semibold ${
                      socialCounts?.isFollowing
                        ? "bg-card text-foreground hover:bg-secondary hover:text-foreground"
                        : "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground"
                    }`}
                  >
                    {socialCounts?.isFollowing ? (
                      <>
                        <UserMinus className="h-3.5 w-3.5" />
                        Siguiendo
                      </>
                    ) : (
                      <>
                        <UserPlus className="h-3.5 w-3.5" />
                        Seguir
                      </>
                    )}
                  </Button>
                  {!isBlocked && (
                    <Link
                      to="/mensajes"
                      search={{ con: profileData.id, c: undefined }}
                      className="inline-flex h-10 items-center justify-center rounded-full bg-card px-4 text-xs font-semibold text-foreground hover:bg-secondary"
                    >
                      Mensaje
                    </Link>
                  )}
                  <Button
                    variant="ghost"
                    type="button"
                    onClick={handleBlock}
                    aria-label={isBlocked ? "Desbloquear" : "Bloquear"}
                    title={isBlocked ? "Desbloquear usuario" : "Bloquear usuario"}
                    className="h-10 w-10 bg-card text-muted-foreground hover:bg-destructive-soft hover:text-destructive"
                  >
                    <Ban className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    type="button"
                    onClick={handleReport}
                    aria-label="Denunciar"
                    className="h-10 w-10 bg-card text-muted-foreground hover:bg-destructive-soft hover:text-destructive"
                  >
                    <Flag className="h-3.5 w-3.5" />
                  </Button>
                </div>
              )
            )}
          </div>

          <h1 className="headline mt-4 break-words text-[2.5rem]">{profileData.display_name}</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            @{profileData.username} · {profileData.preferred_side === "reves" ? "Revés" : "Drive"}
            {profileData.is_demo && (
              <span className="ml-2 rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold text-foreground">
                Jugador demo
              </span>
            )}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1">
            <p className="inline-flex items-baseline gap-2 rounded-full bg-ink px-4 py-2 text-ink-foreground">
              <span className="text-xs font-semibold text-ink-muted">Nivel</span>
              <span className="font-score text-2xl font-bold">{formatLevel(profileData.rating)}</span>
              {lastChange && lastChange.delta !== 0 && (
                <span className="text-xs font-bold text-highlight">{formatDelta(lastChange.delta)}</span>
              )}
            </p>
            <p className="text-xs text-muted-foreground">
              {levelLocked
                ? `Calculado con ${profileData.rated_matches} ${profileData.rated_matches === 1 ? "partido confirmado" : "partidos confirmados"}`
                : "Nivel inicial · cambia con tu primer partido confirmado"}
            </p>
            {isOwn && !levelLocked && (
              <Button variant="outline" size="sm" onClick={() => setQuizOpen(true)} className="rounded-full">
                {profileData.level_assessed_at ? "Repetir cuestionario de nivel" : "Calcular mi nivel"}
              </Button>
            )}
            {quizOpen && <LevelQuiz onClose={() => setQuizOpen(false)} />}
          </div>
          {!isOwn && me && !profileData.is_demo && (
            <p className="mt-2 text-xs text-muted-foreground">
              Si le ganas subes{" "}
              <b className="text-foreground">
                {formatDelta(ratingDelta(me.rating, Number(profileData.rating), true, 12, 8, 10))}
              </b>
              ; si pierdes,{" "}
              <b className="text-foreground">
                {formatDelta(ratingDelta(me.rating, Number(profileData.rating), false, 8, 12, 10))}
              </b>
              .
            </p>
          )}
          {profileData.home_club && (
            <p className="mt-3 inline-flex rounded-full bg-card px-3 py-1 text-xs font-semibold text-foreground">
              {profileData.home_club}
            </p>
          )}

          <div className="mt-6 border-y border-border py-5 text-foreground">
            <div className="grid grid-cols-3 divide-x divide-border">
              <div className="pr-3">
                <p className="font-score text-4xl font-bold">{stats?.totalMatches ?? 0}</p>
                <p className="mt-1 text-xs text-muted-foreground">Partidos</p>
              </div>
              <Button
                variant="ghost"
                onClick={() => setConnections("followers")}
                aria-label={`Ver ${socialCounts?.followers ?? 0} seguidores`}
                className="h-auto min-w-0 flex-col items-start gap-1 rounded-none px-3 py-0 text-foreground hover:bg-secondary hover:text-foreground"
              >
                <span className="font-score text-4xl font-bold">
                  {socialCounts?.followers ?? 0}
                </span>
                <span className="text-xs text-muted-foreground">Seguidores</span>
              </Button>
              <Button
                variant="ghost"
                onClick={() => setConnections("following")}
                aria-label={`Ver ${socialCounts?.following ?? 0} seguidos`}
                className="h-auto min-w-0 flex-col items-start gap-1 rounded-none pl-3 pr-0 py-0 text-foreground hover:bg-secondary hover:text-foreground"
              >
                <span className="font-score text-4xl font-bold">
                  {socialCounts?.following ?? 0}
                </span>
                <span className="text-xs text-muted-foreground">Siguiendo</span>
              </Button>
            </div>
          </div>
        </section>

        {/* Edit modal */}
        {editing && (
          <form onSubmit={handleSaveProfile} className="space-y-3 rounded-3xl bg-card p-5">
            <h2 className="text-xl font-bold">Editar perfil</h2>
            <label className="eyebrow block">
              Foto de perfil
              <input
                type="file"
                accept="image/*"
                className="mt-2 block w-full text-sm text-foreground file:mr-3 file:rounded-full file:border-0 file:bg-ink file:px-4 file:py-2 file:text-xs file:font-semibold file:text-ink-foreground"
                onChange={(e) => setAvatarFile(e.target.files?.[0] ?? null)}
              />
            </label>
            <input
              value={editName}
              aria-label="Nombre visible"
              onChange={(e) => setEditName(e.target.value)}
              placeholder="Nombre visible"
              className="field bg-background"
            />
            <input
              value={editClub}
              aria-label="Club habitual"
              onChange={(e) => setEditClub(e.target.value)}
              placeholder="Club habitual"
              className="field bg-background"
            />
            <select
              value={editSide}
              aria-label="Lado preferido"
              onChange={(e) => setEditSide(e.target.value as "drive" | "reves")}
              className="field bg-background"
            >
              <option value="drive">Drive</option>
              <option value="reves">Revés</option>
            </select>
            <div className="flex gap-2">
              <Button type="submit" className="flex-1">
                Guardar
              </Button>
              <Button variant="outline" type="button" onClick={() => setEditing(false)}>
                Cancelar
              </Button>
            </div>
          </form>
        )}

        {/* Tabs */}
        <div className="flex gap-2" role="tablist" aria-label="Secciones del perfil">
          <Button
            variant="ghost"
            type="button"
            role="tab"
            aria-selected={tab === "stats"}
            onClick={() => setTab("stats")}
            className={`h-10 px-5 text-sm font-semibold ${
              tab === "stats"
                ? "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground"
                : "bg-card text-foreground hover:bg-secondary hover:text-foreground"
            }`}
          >
            Estadísticas
          </Button>
          <Button
            variant="ghost"
            type="button"
            role="tab"
            aria-selected={tab === "matches"}
            onClick={() => setTab("matches")}
            className={`h-10 px-5 text-sm font-semibold ${
              tab === "matches"
                ? "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground"
                : "bg-card text-foreground hover:bg-secondary hover:text-foreground"
            }`}
          >
            Partidos ({matches.length})
          </Button>
        </div>

        {tab === "stats" && stats ? (
          <div className="space-y-3">
            <select
              aria-label="Detalle de estadísticas"
              className="field"
              value={statsView}
              onChange={(e) => setStatsView(e.target.value)}
            >
              <option value="resumen">Resumen</option>
              <option value="lado">Por lado</option>
              <option value="companeros">Compañeros</option>
              <option value="horarios">Por horario</option>
              <option value="clubes">Por club</option>
              <option value="actividad">Actividad mensual</option>
              <option value="palas">Palas</option>
              {isOwn && <option value="strava">Strava y cuenta</option>}
            </select>
            {statsView === "resumen" && (
              <>
                <section className="rounded-3xl bg-card p-4">
                  <div className="flex items-baseline justify-between gap-3">
                    <h2 className="text-base font-bold">Evolución del nivel</h2>
                    <p className="font-score text-xl font-bold">{formatLevel(profileData.rating)}</p>
                  </div>
                  {levelHistory.length > 1 ? (
                    <div className="mt-3 h-32" role="img" aria-label="Gráfica de evolución del nivel">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={levelHistory} margin={{ top: 6, right: 6, bottom: 0, left: 6 }}>
                          <YAxis hide domain={["dataMin - 0.1", "dataMax + 0.1"]} />
                          <Tooltip
                            formatter={(v) => [Number(v).toFixed(2), "Nivel"]}
                            labelFormatter={(_, items) =>
                              items[0]
                                ? new Date(String(items[0].payload.at)).toLocaleDateString("es-ES", {
                                    day: "numeric",
                                    month: "short",
                                  })
                                : ""
                            }
                          />
                          <Line
                            type="monotone"
                            dataKey="level"
                            stroke="var(--primary)"
                            strokeWidth={2.5}
                            dot={false}
                            isAnimationActive={false}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <p className="mt-2 text-sm text-muted-foreground">
                      {user
                        ? "El nivel se mueve con cada partido que confirman los rivales."
                        : "Entra con tu cuenta para ver la evolución."}
                    </p>
                  )}
                </section>
                {/* KPIs */}
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="p-4 text-foreground">
                    <p className="font-score text-3xl font-bold text-highlight">{stats.winRate}%</p>
                    <p className="mt-1 text-xs text-muted-foreground">Victorias</p>
                  </div>
                  <div className="border-l border-border p-4 text-foreground">
                    <p className="font-score text-3xl font-bold">
                      {stats.currentStreak.count > 0
                        ? `${stats.currentStreak.count}${stats.currentStreak.type}`
                        : "—"}
                    </p>
                    <p className="mt-1 text-xs">Racha actual</p>
                  </div>
                  <div className="p-4">
                    <p className="font-score text-3xl font-bold">{stats.setsWinRate}%</p>
                    <p className="mt-1 text-xs text-muted-foreground">Sets ganados</p>
                  </div>
                </div>
              </>
            )}
            {statsView === "lado" && (
              <>
                {/* Side performance */}
                <section className="pt-4">
                  <h2 className="text-xl font-bold">Por lado</h2>
                  <div className="mt-3 grid grid-cols-2 gap-2.5">
                    {(
                      [
                        ["Drive", stats.bySide.drive],
                        ["Revés", stats.bySide.reves],
                      ] as const
                    ).map(([label, side]) => (
                      <div key={label} className="p-4">
                        <p className="text-xs text-muted-foreground">{label}</p>
                        <p className="font-score mt-1 text-3xl font-bold">{side.winRate}%</p>
                        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-secondary">
                          <div
                            className="h-full rounded-full bg-primary"
                            style={{ width: `${side.winRate}%` }}
                          />
                        </div>
                        <p className="mt-2 text-xs text-muted-foreground">
                          {side.matches} partidos
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              </>
            )}
            {statsView === "companeros" && (
              <>
                {/* Partners */}
                {stats.partners.length > 0 && (
                  <section className="pt-4">
                    <div className="flex items-baseline justify-between gap-2">
                      <h2 className="text-xl font-bold">Compañeros</h2>
                      {bestPartner && (
                        <span className="text-xs font-semibold text-primary">
                          Mejor: {bestPartner.name} ({bestPartner.winRate}%)
                        </span>
                      )}
                    </div>
                    <div className="mt-3 overflow-hidden rounded-3xl bg-card">
                      {stats.partners.map((p) => (
                        <div
                          key={p.name}
                          className="flex items-center justify-between border-b border-background px-4 py-3 text-sm last:border-0"
                        >
                          <span className="font-semibold">{p.name}</span>
                          <span className="text-xs text-muted-foreground">
                            {p.matches} PJ ·{" "}
                            <strong className="font-score text-sm text-foreground">
                              {p.winRate}%
                            </strong>
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </>
            )}
            {statsView === "horarios" && (
              <>
                {/* Time slots */}
                <section className="pt-4">
                  <h2 className="text-xl font-bold">Por franja horaria</h2>
                  <div className="mt-3 grid grid-cols-3 gap-2.5">
                    {stats.byTimeSlot.map((s) => (
                      <div key={s.slot} className="rounded-3xl bg-card p-3.5">
                        <p className="text-xs text-muted-foreground">{s.slot}</p>
                        <p className="font-score mt-1 text-2xl font-bold">{s.winRate}%</p>
                        <p className="text-[11px] text-muted-foreground">{s.matches} PJ</p>
                      </div>
                    ))}
                  </div>
                </section>
              </>
            )}
            {statsView === "clubes" && (
              <>
                {/* By club */}
                {stats.byClub.length > 0 && (
                  <section className="pt-4">
                    <h2 className="text-xl font-bold">Por club</h2>
                    <div className="mt-3 overflow-hidden rounded-3xl bg-card">
                      {stats.byClub.map((c) => (
                        <div
                          key={c.club}
                          className="flex items-center justify-between gap-3 border-b border-background px-4 py-3 text-sm last:border-0"
                        >
                          <span className="truncate font-semibold">{c.club}</span>
                          <span className="shrink-0 text-xs text-muted-foreground">
                            {c.matches} PJ ·{" "}
                            <strong className="font-score text-sm text-foreground">
                              {c.winRate}%
                            </strong>
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </>
            )}
            {statsView === "actividad" && (
              <>
                {/* Monthly chart */}
                {stats.monthlyActivity.length > 0 && (
                  <section className="pt-4">
                    <h2 className="mb-3 text-xl font-bold">Actividad mensual</h2>
                    <div className="h-44 w-full rounded-3xl bg-card px-3 pb-2 pt-4 text-muted-foreground">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={stats.monthlyActivity}>
                          <XAxis
                            dataKey="month"
                            stroke="currentColor"
                            fontSize={11}
                            tickLine={false}
                            axisLine={false}
                          />
                          <Tooltip
                            cursor={{ fill: "var(--secondary)", radius: 8 }}
                            contentStyle={{
                              backgroundColor: "var(--background)",
                              border: "1px solid var(--border)",
                              borderRadius: 16,
                              color: "var(--foreground)",
                              fontSize: 12,
                            }}
                          />
                          <Bar
                            dataKey="matches"
                            name="Partidos"
                            fill="var(--primary)"
                            radius={[8, 8, 8, 8]}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </section>
                )}
              </>
            )}
            {statsView === "palas" && (
              <div className="space-y-8">
                <UserRacketsSection
                  userId={profileData.id}
                  isOwnProfile={isOwn}
                  racketStats={computeRacketStats(matches, profileData.id)}
                />
              </div>
            )}
            {statsView === "strava" && isOwn && <StravaSettingsCard />}
          </div>
        ) : (
          <div className="space-y-3">
            {matches.length === 0 ? (
              <p className="rounded-3xl bg-card p-8 text-center text-sm text-muted-foreground">
                Todavía no hay partidos registrados.
              </p>
            ) : (
              matches.slice(0, visibleMatches).map((m) => <MatchCard key={m.id} match={m} />)
            )}
            {matches.length > visibleMatches && (
              <Button
                variant="ghost"
                className="w-full"
                onClick={() => setVisibleMatches((n) => n + 3)}
              >
                Ver más
              </Button>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
