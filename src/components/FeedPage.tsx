import { MATCH_COLUMNS, WORKOUT_COLUMNS } from "@/lib/match-select";
import { Button } from "@/components/ui/button";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { MatchCard } from "@/components/MatchCard";
import { StoryCardModal } from "@/components/StoryCardModal";
import { StoriesBar } from "@/components/StoriesBar";
import { LevelQuiz } from "@/components/LevelQuiz";
import { canTakeLevelQuiz } from "@/lib/level-quiz";
import { MoreDetails } from "@/components/MoreDetails";
import { supabase } from "@/integrations/supabase/client";
import { useAuthSession } from "@/lib/auth-context";
import {
  gamesWonPercentage,
  parseSets,
  playerDisplayName,
  type MatchWithDetails,
} from "@/lib/padel";
import type { StoryCardData } from "@/lib/story-card";
import { followingMatchFilter } from "@/lib/match-sharing";

export function FeedPage() {
  const { user } = useAuthSession();
  const navigate = useNavigate();
  useEffect(() => {
    if (!user) return;
    const pending = sessionStorage.getItem("bandeja:return");
    if (pending?.startsWith("/") && !pending.startsWith("//") && !pending.includes("\\")) {
      sessionStorage.removeItem("bandeja:return");
      void navigate({ to: pending });
    }
  }, [user, navigate]);
  const { loading, profile } = useAuthSession();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"following" | "explore">(user ? "following" : "explore");
  const [visibleMatches, setVisibleMatches] = useState(3);
  const [storyData, setStoryData] = useState<StoryCardData | null>(null);
  const [quizOpen, setQuizOpen] = useState(false);
  const { data: pendingWorkouts = [] } = useQuery({
    queryKey: ["unlinked-workouts", user?.id],
    enabled: !!user,
    queryFn: async () => {
      if (!user) return [];
      const { data, error } = await supabase
        .from("workouts")
        .select("id,started_at,duration_minutes,matches(id)")
        .eq("user_id", user.id)
        .order("started_at", { ascending: false })
        .limit(10);
      if (error) throw error;
      return (data ?? []).filter((w) => w.matches.length === 0);
    },
  });

  const { data: matches = [], isLoading } = useQuery({
    queryKey: ["feed", tab, user?.id],
    enabled: !loading,
    queryFn: async (): Promise<MatchWithDetails[]> => {
      let followingIds: string[] = [];
      const participantMatchIds: string[] = [];
      if (user && tab === "following") {
        const { data: fRows } = await supabase
          .from("follows")
          .select("following_id")
          .eq("follower_id", user.id);
        followingIds = [user.id, ...(fRows?.map((r) => r.following_id) ?? [])];
        for (let offset = 0; ; offset += 500) {
          const { data: playerRows, error } = await supabase
            .from("match_players")
            .select("match_id")
            .eq("user_id", user.id)
            .order("id")
            .range(offset, offset + 499);
          if (error) throw error;
          participantMatchIds.push(...(playerRows ?? []).map((p) => p.match_id));
          if ((playerRows?.length ?? 0) < 500) break;
        }
      }
      if (!user && tab === "following") return [];

      let q = supabase
        .from("matches")
        .select(
          `
          ${MATCH_COLUMNS},
          workout:workouts(${WORKOUT_COLUMNS}),
          creator:profiles!matches_creator_id_fkey(id, username, display_name, avatar_url, level),
          match_players(id, match_id, user_id, guest_name, team, side, profile:profiles(id, username, display_name, avatar_url, level)),
          likes(user_id),
          comments(id)
        `,
        )
        .order("played_at", { ascending: false })
        .limit(30);

      if (user && tab === "following") {
        q = q.or(followingMatchFilter(followingIds, participantMatchIds));
      }

      const { data, error } = await q;
      if (error) throw error;

      return (data ?? []).map((row) => {
        const likesArr = Array.isArray(row.likes) ? row.likes : [];
        const commentsArr = Array.isArray(row.comments) ? row.comments : [];
        return {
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
          likes_count: likesArr.length,
          liked_by_me: user ? likesArr.some((l) => l.user_id === user.id) : false,
          comments_count: commentsArr.length,
        };
      });
    },
  });

  const likeMutation = useMutation({
    mutationFn: async (match: MatchWithDetails) => {
      if (!user) {
        toast.error("Inicia sesión para dar like");
        return;
      }
      if (match.liked_by_me) {
        const { error } = await supabase
          .from("likes")
          .delete()
          .eq("match_id", match.id)
          .eq("user_id", user.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("likes")
          .insert({ match_id: match.id, user_id: user.id });
        if (error) throw error;
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["feed"] }),
    onError: () => toast.error("No se pudo actualizar el like"),
  });

  const openStory = (m: MatchWithDetails) => {
    const teamA = m.match_players.filter((p) => p.team === "A").map(playerDisplayName);
    const teamB = m.match_players.filter((p) => p.team === "B").map(playerDisplayName);
    setStoryData({
      sets: m.sets,
      winnerTeam: m.winner_team ?? "A",
      teamA,
      teamB,
      clubName: m.club_name ?? "Partido de pádel",
      playedAt: m.played_at,
      durationMinutes: m.duration_minutes,
      highlightLabel: "Juegos ganados · Equipo A",
      highlightValue: `${gamesWonPercentage(m.sets)}%`,
      avgHr: m.workout?.avg_hr ?? null,
      maxHr: m.workout?.max_hr ?? null,
      calories: m.workout?.calories ?? null,
      distanceMeters: m.workout?.distance_meters ?? null,
      avgSpeedMps: m.workout?.avg_speed_mps ?? null,
      maxSpeedMps: m.workout?.max_speed_mps ?? null,
    });
  };

  const firstName = profile?.display_name?.trim().split(/\s+/)[0];
  const tabClass = (active: boolean) =>
    `h-10 rounded-full px-5 text-sm font-semibold ${
      active
        ? "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground"
        : "bg-card text-foreground hover:bg-secondary hover:text-foreground"
    }`;

  return (
    <AppShell>
      <section className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <h1 className="headline text-3xl">{firstName ? `Hola, ${firstName}` : "Inicio"}</h1>
        <Button asChild>
          <Link to="/registrar">
            <Plus className="h-4 w-4" />
            Anotar partido
          </Link>
        </Button>
      </section>
      {profile && !profile.level_assessed_at && canTakeLevelQuiz(profile.rated_matches) && (
        <section
          aria-label="Cuestionario de nivel"
          className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-ink p-5 text-ink-foreground"
        >
          <div className="min-w-0">
            <h2 className="text-lg font-bold">¿Cuál es tu nivel de verdad?</h2>
            <p className="text-sm text-ink-muted">
              Responde 7 preguntas y sal con tu nivel real en vez del 3,5 de partida.
            </p>
          </div>
          <Button
            onClick={() => setQuizOpen(true)}
            className="bg-highlight text-highlight-foreground hover:bg-highlight/90"
          >
            Calcular mi nivel
          </Button>
        </section>
      )}
      {quizOpen && <LevelQuiz onClose={() => setQuizOpen(false)} />}
      <StoriesBar />
      <section aria-label="Publicaciones">
        {pendingWorkouts.length > 0 && (
          <MoreDetails label={`Entrenos de Strava (${pendingWorkouts.length})`}>
            <h2 className="text-lg font-bold">Tus entrenos de Strava</h2>
            {pendingWorkouts.map((w) => (
              <div
                key={w.id}
                className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-3"
              >
                <span className="text-sm text-muted-foreground">
                  {new Date(w.started_at).toLocaleDateString("es-ES", {
                    day: "numeric",
                    month: "short",
                  })}{" "}
                  · {w.duration_minutes} min
                </span>
                <Button
                  asChild
                  size="sm"
                  className="bg-ink-foreground text-ink hover:bg-ink-foreground/90"
                >
                  <Link to="/registrar" search={{ entreno: w.id }}>
                    Completar partido
                  </Link>
                </Button>
              </div>
            ))}
          </MoreDetails>
        )}
        <div className="mb-5 flex gap-2" role="tablist" aria-label="Qué partidos ver">
          <Button
            variant="ghost"
            type="button"
            role="tab"
            aria-selected={tab === "following"}
            onClick={() => {
              setTab("following");
              setVisibleMatches(3);
            }}
            className={tabClass(tab === "following")}
          >
            Siguiendo
          </Button>
          <Button
            variant="ghost"
            type="button"
            role="tab"
            aria-selected={tab === "explore"}
            onClick={() => {
              setTab("explore");
              setVisibleMatches(3);
            }}
            className={tabClass(tab === "explore")}
          >
            Explorar
          </Button>
        </div>

        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-48 animate-pulse rounded-3xl bg-card" />
            ))}
          </div>
        ) : matches.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted-foreground">
            {tab === "following"
              ? "Todavía no hay partidos de tus seguidos."
              : "Todavía no hay partidos públicos."}
          </p>
        ) : (
          <div className="space-y-6">
            {matches.slice(0, visibleMatches).map((m) => (
              <MatchCard
                key={m.id}
                match={m}
                onLike={(item) => likeMutation.mutate(item)}
                onOpenStory={openStory}
              />
            ))}
          </div>
        )}

        {matches.length > visibleMatches && (
          <Button
            variant="ghost"
            className="mt-6 w-full"
            onClick={() => setVisibleMatches((n) => n + 3)}
          >
            Ver más
          </Button>
        )}
      </section>
      {storyData && <StoryCardModal data={storyData} onClose={() => setStoryData(null)} />}
    </AppShell>
  );
}
