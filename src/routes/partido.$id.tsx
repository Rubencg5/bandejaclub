import { MATCH_COLUMNS, WORKOUT_COLUMNS } from "@/lib/match-select";
import { Button } from "@/components/ui/button";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  Clock,
  Copy,
  Flag,
  MapPin,
  Pencil,
  Share2,
  Trash2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { MoreDetails } from "@/components/MoreDetails";
import { useServerFn } from "@tanstack/react-start";
import { getStravaStatus, linkWorkoutToMatch } from "@/lib/strava.functions";
import { metersPerSecondToKmh, metersToKilometers } from "@/lib/workouts";
import { AppShell } from "@/components/AppShell";
import { StoryCardModal } from "@/components/StoryCardModal";
import { PadelBall } from "@/components/PadelBall";
import { supabase } from "@/integrations/supabase/client";
import { useAuthSession } from "@/lib/auth-context";
import { gamesWonPercentage, parseSets, playerDisplayName } from "@/lib/padel";
import type { StoryCardData } from "@/lib/story-card";

const matchSearchSchema = z.object({
  story: z.coerce.string().optional(),
  invite: z.coerce.string().optional(),
});

export const Route = createFileRoute("/partido/$id")({
  validateSearch: matchSearchSchema,
  head: () => ({
    meta: [
      { title: "Partido — Bandeja" },
      {
        name: "description",
        content: "Detalle del partido, tarjeta para historias y comentarios en Bandeja.",
      },
      { property: "og:title", content: "Partido — Bandeja" },
      { property: "og:description", content: "Detalle del partido en Bandeja." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: MatchDetailPage,
});

function MatchDetailPage() {
  const { id } = Route.useParams();
  const { story, invite } = Route.useSearch();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuthSession();
  const [showStory, setShowStory] = useState(story === "1");
  const [showLinkWorkout, setShowLinkWorkout] = useState(false);
  const [linkingWorkout, setLinkingWorkout] = useState(false);
  const getStravaFn = useServerFn(getStravaStatus);
  const linkWorkoutFn = useServerFn(linkWorkoutToMatch);
  const { data: stravaStatus } = useQuery({
    queryKey: ["strava-status-link", user?.id],
    enabled: Boolean(user && showLinkWorkout),
    queryFn: () => getStravaFn(),
  });
  const [commentBody, setCommentBody] = useState("");
  const [signedPhotoUrl, setSignedPhotoUrl] = useState<string | null>(null);

  const { data: match, isLoading } = useQuery({
    queryKey: ["match", id, user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("matches")
        .select(
          `
          ${MATCH_COLUMNS},
          workout:workouts(${WORKOUT_COLUMNS}),
          creator:profiles!matches_creator_id_fkey(id, username, display_name, level),
          match_players(id, match_id, user_id, guest_name, team, side, profile:profiles(id, username, display_name, level)),
          likes(user_id),
          comments(id, body, created_at, user_id, author:profiles(username, display_name))
        `,
        )
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  useEffect(() => {
    if (!match?.photo_url) {
      setSignedPhotoUrl(null);
      return;
    }
    supabase.storage
      .from("match-photos")
      .createSignedUrl(match.photo_url, 3600)
      .then(({ data }) => setSignedPhotoUrl(data?.signedUrl ?? null));
  }, [match?.photo_url]);

  const { data: inviteInfo } = useQuery({
    queryKey: ["invite-preview", invite],
    enabled: !!invite,
    queryFn: async () => {
      if (!invite) return null;
      const { data, error } = await supabase.rpc("invite_preview", { _token: invite });
      if (error) throw error;
      return z
        .object({
          id: z.string(),
          club_name: z.string().nullable(),
          slots: z
            .array(
              z.object({ id: z.string(), guest_name: z.string().nullable(), team: z.string() }),
            )
            .nullable(),
        })
        .parse(data);
    },
  });
  const sets = parseSets(match?.sets);
  const players = match?.match_players ?? [];
  const isCreator = !!user && match?.creator_id === user.id;
  const isRival = !!user && players.some((p) => p.user_id === user.id && p.team === "B");
  const likedByMe = !!user && (match?.likes ?? []).some((l) => l.user_id === user.id);
  const guestSlots = players.filter((p) => !p.user_id);

  const confirmMutation = useMutation({
    mutationFn: async (status: "confirmed" | "rejected") => {
      if (!user || !match) return;
      const { error } = await supabase.rpc("confirm_match", { _id: match.id, _status: status });
      if (error) throw error;
    },
    onSuccess: (_, status) => {
      toast.success(status === "confirmed" ? "Resultado confirmado" : "Resultado rechazado");
      queryClient.invalidateQueries({ queryKey: ["match", id, user?.id] });
    },
  });

  const claimMutation = useMutation({
    mutationFn: async (slotId: string) => {
      if (!invite) return;
      const { data, error } = await supabase.rpc("claim_match_slot", {
        _token: invite,
        _slot_id: slotId,
      });
      if (error) throw error;
      if (!data) throw new Error("No se pudo reclamar el hueco");
    },
    onSuccess: () => {
      toast.success("¡Partido añadido a tu perfil!");
      queryClient.invalidateQueries({ queryKey: ["match", id, user?.id] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Error al reclamar"),
  });

  const commentMutation = useMutation({
    mutationFn: async () => {
      if (!user || !match || !commentBody.trim()) return;
      const { error } = await supabase
        .from("comments")
        .insert({ match_id: match.id, user_id: user.id, body: commentBody.trim() });
      if (error) throw error;
    },
    onSuccess: () => {
      setCommentBody("");
      queryClient.invalidateQueries({ queryKey: ["match", id, user?.id] });
    },
  });

  const handleDelete = async () => {
    if (!match || !isCreator) return;
    if (!window.confirm("¿Borrar este partido? No podrás recuperarlo.")) return;
    const { error } = await supabase.from("matches").delete().eq("id", match.id);
    if (error) {
      toast.error("No se pudo borrar");
      return;
    }
    toast.success("Partido borrado");
    queryClient.removeQueries({ queryKey: ["match", match.id] });
    await queryClient.invalidateQueries({ queryKey: ["feed"] });
    await queryClient.invalidateQueries({ queryKey: ["profile-matches"] });
    navigate({ to: "/feed", replace: true });
  };

  const handleCopyInvite = async () => {
    if (!match || !isCreator) return;
    try {
      const { data: token, error } = await supabase.rpc("get_match_invite", { _id: match.id });
      if (error || !token) throw error ?? new Error("Invitation indisponible");
      await navigator.clipboard.writeText(
        `${window.location.origin}/partido/${match.id}?invite=${token}`,
      );
      toast.success("Enlace de invitación copiado");
    } catch {
      toast.error("No se pudo copiar la invitación");
    }
  };

  const handleReportComment = async (commentId: string) => {
    if (!user) return;
    await supabase.from("reports").insert({
      reporter_id: user.id,
      target_comment_id: commentId,
      reason: "Contenido inapropiado",
    });
    toast.success("Comentario denunciado");
  };

  const storyData = useMemo<StoryCardData | null>(
    () =>
      match
        ? {
            sets,
            winnerTeam: (match.winner_team as "A" | "B" | "draw") ?? "A",
            teamA: players
              .filter((p) => p.team === "A")
              .map((p) => p.profile?.display_name ?? p.guest_name ?? "Invitado"),
            teamB: players
              .filter((p) => p.team === "B")
              .map((p) => p.profile?.display_name ?? p.guest_name ?? "Invitado"),
            clubName: match.club_name ?? "Partido de pádel",
            playedAt: match.played_at,
            durationMinutes: match.duration_minutes,
            highlightLabel: "Juegos ganados · Equipo A",
            highlightValue: `${gamesWonPercentage(sets)}%`,
            avgHr: match.workout?.avg_hr ?? null,
            maxHr: match.workout?.max_hr ?? null,
            calories: match.workout?.calories ?? null,
            distanceMeters: match.workout?.distance_meters ?? null,
            avgSpeedMps: match.workout?.avg_speed_mps ?? null,
            maxSpeedMps: match.workout?.max_speed_mps ?? null,
            hrStream: Array.isArray(match.workout?.hr_stream)
              ? (match.workout.hr_stream as number[])
              : null,
            racketLabel: (match as { racket_label?: string | null }).racket_label ?? null,
            note: match.note ?? null,
          }
        : null,
    [match],
  );

  if (isLoading) {
    return (
      <AppShell title="Partido">
        <div className="h-64 animate-pulse rounded-3xl bg-card" />
      </AppShell>
    );
  }

  if (!match && inviteInfo?.id === id) {
    return (
      <AppShell title="¿Jugaste este partido?">
        <p className="-mt-3 text-sm text-muted-foreground">{inviteInfo.club_name}</p>
        {user ? (
          (inviteInfo.slots ?? []).map((slot) => (
            <Button
              key={slot.id}
              className="mt-3 w-full"
              onClick={() => claimMutation.mutate(slot.id)}
            >
              Soy {slot.guest_name} (Equipo {slot.team})
            </Button>
          ))
        ) : (
          <Link
            to="/login"
            search={{ redirect: `/partido/${id}?invite=${invite}` }}
            className="mt-6 flex h-12 items-center justify-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
          >
            Entrar o crear cuenta para reclamarlo
          </Link>
        )}
      </AppShell>
    );
  }
  if (!match) {
    return (
      <AppShell title="Partido">
        <div className="rounded-3xl bg-card p-8 text-center">
          <p className="headline text-3xl">Partido no encontrado</p>
          <Link to="/feed" className="mt-3 inline-block text-sm font-bold text-primary">
            Volver al feed
          </Link>
        </div>
      </AppShell>
    );
  }

  const teamA = players.filter((p) => p.team === "A");
  const teamB = players.filter((p) => p.team === "B");

  return (
    <AppShell title="Partido">
      <div className="space-y-4">
        {/* Score card */}
        <section>
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">
              {new Date(match.played_at).toLocaleString("es-ES", {
                day: "numeric",
                month: "short",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                match.confirmation_status === "confirmed"
                  ? "bg-primary-soft text-primary"
                  : match.confirmation_status === "rejected"
                    ? "bg-destructive-soft text-destructive"
                    : "bg-card text-muted-foreground"
              }`}
            >
              {match.confirmation_status === "confirmed"
                ? "Confirmado"
                : match.confirmation_status === "rejected"
                  ? "Rechazado"
                  : "Pendiente"}
            </span>
          </div>

          <div className="mt-4 rounded-3xl bg-ink p-5 text-ink-foreground">
            <div className="flex divide-x divide-ink-line">
              {sets.map((s, idx) => (
                <div key={idx} className="flex-1 px-3 text-center first:pl-0 last:pr-0">
                  <p className="text-xs font-medium text-ink-muted">Set {idx + 1}</p>
                  <p className="font-score mt-1 text-5xl font-bold">
                    {s.a}-{s.b}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
            <div className="py-3">
              <p className="mb-1 text-xs font-semibold text-primary">Equipo A</p>
              {teamA.map((p) => (
                <p key={p.id} className="font-semibold">
                  {playerDisplayName({
                    ...p,
                    team: "A",
                    side: (p.side as "drive" | "reves" | null) ?? null,
                    profile: p.profile
                      ? { ...p.profile, avatar_url: null, level: Number(p.profile.level) }
                      : null,
                  })}
                </p>
              ))}
            </div>
            <div className="py-3">
              <p className="mb-1 text-xs font-semibold text-muted-foreground">Equipo B</p>
              {teamB.map((p) => (
                <p key={p.id} className="font-semibold">
                  {playerDisplayName({
                    ...p,
                    team: "B",
                    side: (p.side as "drive" | "reves" | null) ?? null,
                    profile: p.profile
                      ? { ...p.profile, avatar_url: null, level: Number(p.profile.level) }
                      : null,
                  })}
                </p>
              ))}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            {match.club_name && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-primary" />
                {match.club_name}
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" />
              {match.duration_minutes} min
            </span>
            {(match as { racket_label?: string | null }).racket_label && (
              <span className="rounded-full bg-card px-3 py-1 font-medium text-foreground">
                {(match as { racket_label?: string | null }).racket_label}
              </span>
            )}
          </div>
          <MoreDetails label="Detalles del partido">
            {(() => {
              const w = match.workout;
              return (
                <div className="mt-3 space-y-2 rounded-2xl bg-card px-4 py-3 text-xs text-foreground">
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
                    <span>Pulso medio: {w?.avg_hr ? `${w.avg_hr} bpm` : "Sin datos"}</span>
                    <span>Pulso máx: {w?.max_hr ? `${w.max_hr} bpm` : "Sin datos"}</span>
                    <span>Calorías: {w?.calories ? `${w.calories} kcal` : "Sin datos"}</span>
                    <span>
                      Distancia:{" "}
                      {w?.distance_meters ? `${metersToKilometers(w.distance_meters)} km` : "Sin datos"}
                    </span>
                    <span>
                      Vel. media:{" "}
                      {w?.avg_speed_mps ? `${metersPerSecondToKmh(w.avg_speed_mps)} km/h` : "Sin datos"}
                    </span>
                    <span>
                      Vel. máx:{" "}
                      {w?.max_speed_mps ? `${metersPerSecondToKmh(w.max_speed_mps)} km/h` : "Sin datos"}
                    </span>
                  </div>
                  {isCreator && (
                    <div className="pt-1">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setShowLinkWorkout((v) => !v)}
                      >
                        Vincular con un entreno de Strava
                      </Button>
                      {showLinkWorkout && (
                        <div className="mt-2 space-y-1.5">
                          {stravaStatus?.workouts?.length ? (
                            stravaStatus.workouts.map((item) => (
                              <button
                                key={item.id}
                                type="button"
                                disabled={linkingWorkout}
                                onClick={async () => {
                                  setLinkingWorkout(true);
                                  try {
                                    await linkWorkoutFn({ data: { matchId: match.id, workoutId: item.id } });
                                    toast.success("Entreno de Strava vinculado");
                                    setShowLinkWorkout(false);
                                    await queryClient.invalidateQueries({ queryKey: ["match", id] });
                                  } catch {
                                    toast.error("No se pudo vincular el entreno");
                                  } finally {
                                    setLinkingWorkout(false);
                                  }
                                }}
                                className="flex w-full items-center justify-between rounded-xl bg-background px-3 py-2 text-left text-xs hover:bg-secondary"
                              >
                                <span>
                                  {new Date(item.started_at).toLocaleString("es-ES", {
                                    day: "numeric",
                                    month: "short",
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })}
                                  {" · "}
                                  {item.duration_minutes} min
                                </span>
                                <span className="font-semibold text-primary">Vincular</span>
                              </button>
                            ))
                          ) : (
                            <p className="text-muted-foreground">
                              No hay entrenos de Strava importados todavía.
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {match.note && <p className="mt-3 text-sm text-foreground">{match.note}</p>}
            {signedPhotoUrl && (
              <img
                src={signedPhotoUrl}
                alt="Foto del partido"
                className="mt-3 max-h-64 w-full rounded-3xl object-cover"
              />
            )}
          </MoreDetails>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              type="button"
              onClick={() => setShowStory(true)}
              className="h-12 basis-full sm:basis-0 sm:flex-1"
            >
              <Share2 className="h-4 w-4" />
              Tarjeta historia
            </Button>
            {isCreator && guestSlots.length > 0 && (
              <Button variant="secondary" type="button" onClick={handleCopyInvite} className="h-12">
                <Copy className="h-4 w-4" />
                Invitar
              </Button>
            )}
            {isCreator && (
              <>
                <Link
                  to="/registrar"
                  search={{ editar: match.id }}
                  aria-label="Editar partido"
                  title="Editar partido"
                  className="flex h-12 w-12 items-center justify-center rounded-full bg-card text-foreground hover:bg-secondary"
                >
                  <Pencil className="h-4 w-4" />
                </Link>
                <Button
                  variant="ghost"
                  type="button"
                  onClick={handleDelete}
                  aria-label="Borrar partido"
                  title="Borrar partido"
                  className="h-12 w-12 bg-destructive-soft text-destructive hover:bg-destructive hover:text-destructive-foreground"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </>
            )}
          </div>
        </section>

        {/* Rival confirmation */}
        {isRival && match.confirmation_status === "pending" && (
          <section className="border-t border-border py-5">
            <p className="text-base font-bold">¿Confirmas este resultado?</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Button type="button" onClick={() => confirmMutation.mutate("confirmed")}>
                <CheckCircle2 className="h-4 w-4" />
                Confirmar
              </Button>
              <Button
                variant="outline"
                type="button"
                onClick={() => confirmMutation.mutate("rejected")}
              >
                <XCircle className="h-4 w-4" />
                Rechazar
              </Button>
            </div>
          </section>
        )}

        {/* Claim invite slot */}
        {invite && guestSlots.length > 0 && (
          <section className="border-t border-border py-5">
            <p className="text-base font-bold">¿Jugaste este partido?</p>
            {!user ? (
              <Link
                to="/login"
                search={{ redirect: `/partido/${match.id}?invite=${invite}` }}
                className="mt-3 inline-flex h-11 items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
              >
                Crea tu cuenta para reclamarlo
              </Link>
            ) : (
              <div className="mt-2 flex flex-wrap gap-2">
                {guestSlots.map((slot) => (
                  <Button key={slot.id} type="button" onClick={() => claimMutation.mutate(slot.id)}>
                    Soy {slot.guest_name ?? "invitado"} (Equipo {slot.team})
                  </Button>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Comments */}
        <section className="space-y-3 border-t border-border py-5">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold">Comentarios ({match.comments?.length ?? 0})</h2>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground">
              <PadelBall active={likedByMe} className="h-5 w-5" />
              {match.likes?.length ?? 0}
            </span>
          </div>

          <div className="space-y-2.5">
            {(match.comments ?? []).map((c) => (
              <div
                key={c.id}
                className="flex items-start justify-between gap-2 border-b border-border py-3.5"
              >
                <div>
                  <p className="text-xs font-semibold text-foreground">
                    {c.author?.display_name ?? "Jugador"}
                  </p>
                  <p className="mt-0.5 text-sm text-foreground">{c.body}</p>
                </div>
                {user && c.user_id !== user.id && (
                  <Button
                    variant="ghost"
                    type="button"
                    onClick={() => handleReportComment(c.id)}
                    aria-label="Denunciar comentario"
                    className="h-8 w-8 text-muted-foreground hover:bg-card hover:text-destructive"
                  >
                    <Flag className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            ))}
          </div>

          {user ? (
            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                commentMutation.mutate();
              }}
              className="flex gap-2"
            >
              <input
                value={commentBody}
                onChange={(e) => setCommentBody(e.target.value)}
                placeholder="Escribe un comentario..."
                aria-label="Comentario"
                className="field min-w-0 flex-1 bg-background"
              />
              <Button
                type="submit"
                disabled={!commentBody.trim() || commentMutation.isPending}
                className="h-12"
              >
                Enviar
              </Button>
            </form>
          ) : (
            <Link to="/login" className="block text-center text-xs font-semibold text-primary">
              Inicia sesión para comentar
            </Link>
          )}
        </section>
      </div>

      {showStory && storyData && (
        <StoryCardModal data={storyData} onClose={() => setShowStory(false)} />
      )}
    </AppShell>
  );
}
