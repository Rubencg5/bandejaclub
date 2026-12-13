import { Button } from "@/components/ui/button";
import { Link } from "@tanstack/react-router";
import { CheckCircle2, MapPin, MessageCircle, Share2 } from "lucide-react";
import { useState } from "react";
import { PadelBall } from "@/components/PadelBall";
import { FeedComments } from "@/components/FeedComments";
import { ChallengeButton } from "@/components/ChallengeButton";
import { playerDisplayName, type MatchWithDetails } from "@/lib/padel";
import { PlayerAvatar } from "@/components/PlayerAvatar";

export function MatchCard({
  match,
  onLike,
  onOpenStory,
}: {
  match: MatchWithDetails;
  onLike?: (match: MatchWithDetails) => void;
  onOpenStory?: (match: MatchWithDetails) => void;
}) {
  const [showComments, setShowComments] = useState(false);
  const teamA = match.match_players.filter((p) => p.team === "A");
  const teamB = match.match_players.filter((p) => p.team === "B");
  const dateLabel = new Date(match.played_at).toLocaleDateString("es-ES", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <article className="border-b border-border py-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-3">
          {match.creator ? (
            <Link
              to="/u/$username"
              params={{ username: match.creator.username }}
              className="shrink-0"
              aria-label={`Perfil de ${match.creator.display_name}`}
            >
              <PlayerAvatar
                name={match.creator.display_name}
                path={match.creator.avatar_url}
                className="h-10 w-10 text-sm"
              />
            </Link>
          ) : (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary font-score text-sm font-bold text-foreground">
              BP
            </div>
          )}
          <div className="min-w-0">
            {match.creator ? (
              <Link
                to="/u/$username"
                params={{ username: match.creator.username }}
                className="block truncate text-sm font-semibold text-foreground hover:text-primary"
              >
                {match.creator.display_name}
              </Link>
            ) : (
              <span className="text-sm font-semibold text-foreground">Jugador</span>
            )}
            <p className="text-xs text-muted-foreground">
              {dateLabel} · {match.duration_minutes} min
            </p>
          </div>
        </div>

        {match.confirmation_status === "confirmed" && (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-background px-2.5 py-1 text-[11px] font-semibold text-primary">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Confirmado
          </span>
        )}
      </div>

      <Link
        to="/partido/$id"
        params={{ id: match.id }}
        className="mt-5 block py-2 transition-colors hover:text-primary"
      >
        {match.club_name && (
          <p className="mb-2 flex items-center gap-1 text-xs font-semibold text-primary">
            <MapPin className="h-3.5 w-3.5" />
            <span className="truncate">{match.club_name}</span>
          </p>
        )}
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <p className="truncate font-display text-base font-bold tracking-[-0.02em] text-foreground">
              {teamA.map(playerDisplayName).join(" / ") || "Equipo A"}
            </p>
            <p className="truncate text-sm text-muted-foreground">
              vs {teamB.map(playerDisplayName).join(" / ") || "Equipo B"}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {match.sets.map((s, idx) => (
              <div key={idx} className="flex w-8 flex-col items-center gap-1 py-1.5">
                <span
                  className={`font-score text-xl font-bold leading-none ${
                    s.a >= s.b ? "text-foreground" : "text-muted-foreground"
                  }`}
                >
                  {s.a}
                </span>
                <span
                  className={`font-score text-xl font-bold leading-none ${
                    s.b > s.a ? "text-foreground" : "text-muted-foreground"
                  }`}
                >
                  {s.b}
                </span>
              </div>
            ))}
          </div>
        </div>
      </Link>

      {match.note && <p className="mt-3 text-sm text-foreground">{match.note}</p>}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            type="button"
            onClick={() => onLike?.(match)}
            aria-pressed={match.liked_by_me ?? false}
            aria-label="Dar like"
            className={`h-9 gap-1.5 px-3 text-xs font-semibold hover:bg-background ${
              match.liked_by_me ? "text-foreground" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <PadelBall active={match.liked_by_me ?? false} className="h-5 w-5" />
            <span>{match.likes_count ?? 0}</span>
          </Button>
          <Button
            variant="ghost"
            aria-label="Comentar publicación"
            aria-expanded={showComments}
            onClick={() => setShowComments((v) => !v)}
            className="h-9 gap-1.5 px-3 text-xs font-semibold text-muted-foreground hover:bg-background hover:text-foreground"
          >
            <MessageCircle className="h-4 w-4" />
            <span>{match.comments_count ?? 0}</span>
          </Button>
        </div>

        <div className="flex items-center gap-2">
          <ChallengeButton opponentId={match.creator_id} />
          {onOpenStory && (
            <Button type="button" size="sm" variant="ghost" onClick={() => onOpenStory(match)}>
              <Share2 className="h-3.5 w-3.5" />
              Historia
            </Button>
          )}
        </div>
      </div>
      {showComments && <FeedComments matchId={match.id} />}
    </article>
  );
}
