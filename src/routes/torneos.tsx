import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Coins, ShieldCheck, Trophy, X } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { MoreDetails } from "@/components/MoreDetails";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { useAuthSession } from "@/lib/auth-context";
import { betBlockReason, formatOdds, odds, projectedPayout, type Team } from "@/lib/betting";

export const Route = createFileRoute("/torneos")({
  validateSearch: (search: Record<string, unknown>): { id?: string } =>
    typeof search["id"] === "string" ? { id: search["id"] } : {},
  head: () => ({
    meta: [
      { title: "Torneos y apuestas — Bandeja" },
      {
        name: "description",
        content: "Torneos de pádel certificados por el anfitrión y apuestas con tokens de juego.",
      },
      { property: "og:title", content: "Torneos y apuestas — Bandeja" },
      { property: "og:description", content: "Apuesta tokens de juego en partidos de torneo." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TorneosPage,
});

type PlayerInfo = { username: string; display_name: string; avatar_url: string | null };

const when = (iso: string) =>
  new Date(iso).toLocaleString("es-ES", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

function TorneosPage() {
  const { id } = Route.useSearch();
  const { user, loading } = useAuthSession();

  const { data: balance } = useQuery({
    queryKey: ["token-balance", user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const { data } = await supabase
        .from("token_wallets")
        .select("balance")
        .eq("user_id", user!.id)
        .maybeSingle();
      return data?.balance ?? 0;
    },
  });

  if (!loading && !user) {
    return (
      <AppShell title="Torneos">
        <p className="text-sm text-muted-foreground">Entra con tu cuenta para ver los torneos.</p>
        <Button asChild className="mt-4 rounded-full">
          <Link to="/login">Entrar</Link>
        </Button>
      </AppShell>
    );
  }

  return (
    <AppShell {...(id ? {} : { title: "Torneos" })}>
      <div className="mb-6 flex items-center justify-between gap-3 rounded-3xl bg-ink px-5 py-4 text-ink-foreground">
        <div className="min-w-0">
          <p className="text-xs text-ink-muted">Tus tokens de juego</p>
          <p className="font-score text-3xl font-bold" data-testid="token-balance">
            {balance ?? "…"}
          </p>
        </div>
        <Coins className="h-7 w-7 shrink-0 text-highlight" />
      </div>
      {user && (id ? <TournamentDetail id={id} userId={user.id} /> : <TournamentList userId={user.id} />)}
    </AppShell>
  );
}

function TournamentList({ userId }: { userId: string }) {
  const navigate = useNavigate();
  const cache = useQueryClient();
  const [tab, setTab] = useState<"torneos" | "ranking">("torneos");
  const [name, setName] = useState("");
  const [club, setClub] = useState("");
  const [date, setDate] = useState("");
  const [saving, setSaving] = useState(false);

  const { data: tournaments = [], isLoading } = useQuery({
    queryKey: ["tournaments"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tournaments")
        .select("id, name, club_name, starts_at, status, host_id, profiles(display_name)")
        .order("starts_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: ranking = [] } = useQuery({
    queryKey: ["betting-ranking"],
    enabled: tab === "ranking",
    queryFn: async () => {
      const { data, error } = await supabase.rpc("betting_ranking");
      if (error) throw error;
      return data ?? [];
    },
  });

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 3 || !date) {
      toast.error("Pon un nombre y una fecha");
      return;
    }
    setSaving(true);
    const { data, error } = await supabase
      .from("tournaments")
      .insert({
        name: name.trim(),
        club_name: club.trim() || null,
        starts_at: new Date(date).toISOString(),
        host_id: userId,
      })
      .select("id")
      .single();
    setSaving(false);
    if (error) {
      toast.error("No se pudo crear el torneo");
      return;
    }
    toast.success("Torneo creado: eres el anfitrión");
    await cache.invalidateQueries({ queryKey: ["tournaments"] });
    navigate({ to: "/torneos", search: { id: data.id } });
  };

  const pill = (active: boolean) =>
    `rounded-full px-4 py-2 text-sm font-semibold ${active ? "bg-primary text-primary-foreground" : "bg-secondary text-foreground"}`;

  return (
    <>
      <div className="mb-5 flex gap-2">
        <button type="button" className={pill(tab === "torneos")} onClick={() => setTab("torneos")}>
          Torneos
        </button>
        <button type="button" className={pill(tab === "ranking")} onClick={() => setTab("ranking")}>
          Ranking
        </button>
      </div>

      {tab === "torneos" ? (
        <>
          {!isLoading && tournaments.length === 0 && (
            <p className="mb-4 text-sm text-muted-foreground">
              Aún no hay torneos. Crea el primero y serás su anfitrión.
            </p>
          )}
          <ul className="space-y-2">
            {tournaments.map((t) => {
              const host = t.profiles as unknown as { display_name: string } | null;
              return (
                <li key={t.id}>
                  <Link
                    to="/torneos"
                    search={{ id: t.id }}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-2xl bg-secondary px-4 py-3"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{t.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {when(t.starts_at)}
                        {t.club_name ? ` · ${t.club_name}` : ""} · Anfitrión:{" "}
                        {t.host_id === userId ? "tú" : (host?.display_name ?? "jugador")}
                      </span>
                    </span>
                    <Trophy className="h-5 w-5 shrink-0 text-primary" />
                  </Link>
                </li>
              );
            })}
          </ul>
          <div className="mt-6">
            <MoreDetails label="Crear torneo">
              <form onSubmit={create} className="space-y-3">
                <Input
                  aria-label="Nombre del torneo"
                  placeholder="Nombre del torneo"
                  value={name}
                  maxLength={80}
                  onChange={(e) => setName(e.target.value)}
                />
                <Input
                  aria-label="Club"
                  placeholder="Club (opcional)"
                  value={club}
                  maxLength={80}
                  onChange={(e) => setClub(e.target.value)}
                />
                <Input
                  aria-label="Fecha del torneo"
                  type="datetime-local"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  Como anfitrión certificas los resultados, así que no juegas ni apuestas en tu torneo.
                </p>
                <Button type="submit" disabled={saving} className="w-full rounded-full">
                  Crear torneo
                </Button>
              </form>
            </MoreDetails>
          </div>
        </>
      ) : ranking.length === 0 ? (
        <p className="text-sm text-muted-foreground">Todavía nadie ha apostado.</p>
      ) : (
        <ol className="space-y-2">
          {ranking.map((r, i) => (
            <li
              key={r.user_id}
              className="grid grid-cols-[auto_auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl bg-secondary px-4 py-3"
            >
              <span className="font-score w-5 text-sm font-bold text-muted-foreground">{i + 1}</span>
              <PlayerAvatar name={r.display_name} path={r.avatar_url} className="h-9 w-9 text-xs" />
              <Link to="/u/$username" params={{ username: r.username }} className="min-w-0">
                <span className="block truncate text-sm font-semibold">{r.display_name}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {r.wins} de {r.bets_count} acertadas · {r.profit >= 0 ? "+" : "−"}
                  {Math.abs(r.profit)}
                </span>
              </Link>
              <span className="font-score text-lg font-bold">{r.balance}</span>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

function TournamentDetail({ id, userId }: { id: string; userId: string }) {
  const cache = useQueryClient();
  const [username, setUsername] = useState("");
  const [round, setRound] = useState("");
  const [slots, setSlots] = useState<[string, string, string, string]>(["", "", "", ""]);
  const [matchDate, setMatchDate] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["tournament", id, userId],
    refetchInterval: 15000,
    queryFn: async () => {
      const [t, players, matches, pools] = await Promise.all([
        supabase
          .from("tournaments")
          .select("id, name, club_name, starts_at, status, host_id, profiles(display_name)")
          .eq("id", id)
          .maybeSingle(),
        supabase
          .from("tournament_players")
          .select("user_id, profiles(username, display_name, avatar_url)")
          .eq("tournament_id", id),
        supabase
          .from("tournament_matches")
          .select("id, round_label, a1, a2, b1, b2, scheduled_at, status, winner_team, score")
          .eq("tournament_id", id)
          .order("scheduled_at"),
        supabase.rpc("tournament_pools", { _tournament_id: id }),
      ]);
      if (t.error) throw t.error;
      const matchIds = (matches.data ?? []).map((m) => m.id);
      const bets = matchIds.length
        ? await supabase
            .from("bets")
            .select("match_id, team, amount, status, payout")
            .eq("user_id", userId)
            .in("match_id", matchIds)
        : { data: [] };
      return {
        tournament: t.data,
        players: (players.data ?? []).map((p) => ({
          user_id: p.user_id,
          ...(p.profiles as unknown as PlayerInfo),
        })),
        matches: matches.data ?? [],
        pools: pools.data ?? [],
        bets: bets.data ?? [],
      };
    },
  });

  const refresh = async () => {
    await Promise.all([
      cache.invalidateQueries({ queryKey: ["tournament", id] }),
      cache.invalidateQueries({ queryKey: ["token-balance"] }),
      cache.invalidateQueries({ queryKey: ["betting-ranking"] }),
    ]);
  };

  if (isLoading) return <p className="text-sm text-muted-foreground">Cargando…</p>;
  const t = data?.tournament;
  if (!data || !t) {
    return (
      <p className="text-sm text-muted-foreground">
        No encontramos ese torneo.{" "}
        <Link to="/torneos" search={{}} className="text-primary">
          Ver torneos
        </Link>
      </p>
    );
  }

  const isHost = t.host_id === userId;
  const host = t.profiles as unknown as { display_name: string } | null;
  const nameOf = (uid: string) =>
    uid === userId ? "Tú" : (data.players.find((p) => p.user_id === uid)?.display_name ?? "Jugador");

  const addPlayer = async (e: React.FormEvent) => {
    e.preventDefault();
    const handle = username.trim().replace(/^@/, "").toLowerCase();
    if (!handle) return;
    const { data: found } = await supabase
      .from("profiles")
      .select("id")
      .eq("username", handle)
      .maybeSingle();
    if (!found) {
      toast.error("No hay ningún jugador con ese usuario");
      return;
    }
    const { error } = await supabase
      .from("tournament_players")
      .insert({ tournament_id: id, user_id: found.id });
    if (error) {
      toast.error(found.id === userId ? "El anfitrión no juega en su torneo" : "No se pudo añadir");
      return;
    }
    setUsername("");
    toast.success("Jugador inscrito");
    await refresh();
  };

  const removePlayer = async (uid: string) => {
    const { error } = await supabase
      .from("tournament_players")
      .delete()
      .eq("tournament_id", id)
      .eq("user_id", uid);
    if (error) toast.error(error.message || "No se pudo quitar");
    await refresh();
  };

  const addMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (slots.some((s) => !s) || !matchDate) {
      toast.error("Elige los cuatro jugadores y la hora");
      return;
    }
    const { error } = await supabase.rpc("create_tournament_match", {
      _tournament_id: id,
      _a1: slots[0],
      _a2: slots[1],
      _b1: slots[2],
      _b2: slots[3],
      _scheduled_at: new Date(matchDate).toISOString(),
      _round: round,
    });
    if (error) {
      toast.error(error.message || "No se pudo crear el partido");
      return;
    }
    setSlots(["", "", "", ""]);
    setRound("");
    setMatchDate("");
    toast.success("Partido creado: ya se puede apostar");
    await refresh();
  };

  const slotLabels = ["Pareja A · jugador 1", "Pareja A · jugador 2", "Pareja B · jugador 1", "Pareja B · jugador 2"];

  return (
    <>
      <Link to="/torneos" search={{}} className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground">
        <ArrowLeft className="h-4 w-4" /> Torneos
      </Link>
      <h1 className="headline text-3xl">{t.name}</h1>
      <p className="mb-6 mt-1 text-sm text-muted-foreground">
        {when(t.starts_at)}
        {t.club_name ? ` · ${t.club_name}` : ""} · Anfitrión: {isHost ? "tú" : (host?.display_name ?? "jugador")}
      </p>

      {data.matches.length === 0 ? (
        <p className="mb-6 text-sm text-muted-foreground">
          {isHost
            ? "Inscribe a cuatro jugadores y crea el primer partido."
            : "El anfitrión aún no ha creado partidos."}
        </p>
      ) : (
        <ul className="mb-6 space-y-4">
          {data.matches.map((m) => {
            const pool = data.pools.find((p) => p.match_id === m.id);
            return (
              <MatchCard
                key={m.id}
                match={m}
                poolA={Number(pool?.pool_a ?? 0)}
                poolB={Number(pool?.pool_b ?? 0)}
                betsA={Number(pool?.bets_a ?? 0)}
                betsB={Number(pool?.bets_b ?? 0)}
                myBet={data.bets.find((b) => b.match_id === m.id) ?? null}
                isHost={isHost}
                userId={userId}
                nameOf={nameOf}
                onChange={refresh}
              />
            );
          })}
        </ul>
      )}

      <MoreDetails label={`Jugadores inscritos (${data.players.length})`}>
        <ul className="space-y-2">
          {data.players.map((p) => (
            <li key={p.user_id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
              <PlayerAvatar name={p.display_name} path={p.avatar_url} className="h-9 w-9 text-xs" />
              <Link to="/u/$username" params={{ username: p.username }} className="min-w-0 truncate text-sm font-semibold">
                {p.display_name}
              </Link>
              {isHost && (
                <button
                  type="button"
                  aria-label={`Quitar a ${p.display_name}`}
                  onClick={() => void removePlayer(p.user_id)}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
        {isHost && (
          <form onSubmit={addPlayer} className="flex gap-2">
            <Input
              aria-label="Usuario del jugador"
              placeholder="Usuario del jugador"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
            <Button type="submit" className="shrink-0 rounded-full">
              Inscribir
            </Button>
          </form>
        )}
      </MoreDetails>

      {isHost && t.status === "open" && (
        <MoreDetails label="Añadir partido">
          <form onSubmit={addMatch} className="space-y-3">
            {slotLabels.map((label, i) => (
              <select
                key={label}
                aria-label={label}
                value={slots[i]}
                onChange={(e) => {
                  const next: [string, string, string, string] = [...slots];
                  next[i] = e.target.value;
                  setSlots(next);
                }}
                className="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm"
              >
                <option value="">{label}</option>
                {data.players.map((p) => (
                  <option key={p.user_id} value={p.user_id}>
                    {p.display_name}
                  </option>
                ))}
              </select>
            ))}
            <Input
              aria-label="Ronda"
              placeholder="Ronda (opcional): semifinal, final…"
              value={round}
              maxLength={40}
              onChange={(e) => setRound(e.target.value)}
            />
            <Input
              aria-label="Hora del partido"
              type="datetime-local"
              value={matchDate}
              onChange={(e) => setMatchDate(e.target.value)}
            />
            <Button type="submit" className="w-full rounded-full">
              Crear partido
            </Button>
          </form>
        </MoreDetails>
      )}
    </>
  );
}

function MatchCard({
  match: m,
  poolA,
  poolB,
  betsA,
  betsB,
  myBet,
  isHost,
  userId,
  nameOf,
  onChange,
}: {
  match: {
    id: string;
    round_label: string | null;
    a1: string;
    a2: string;
    b1: string;
    b2: string;
    scheduled_at: string;
    status: string;
    winner_team: string | null;
    score: string | null;
  };
  poolA: number;
  poolB: number;
  betsA: number;
  betsB: number;
  myBet: { team: string; amount: number; status: string; payout: number } | null;
  isHost: boolean;
  userId: string;
  nameOf: (uid: string) => string;
  onChange: () => Promise<void>;
}) {
  const [team, setTeam] = useState<Team>("A");
  const [amount, setAmount] = useState("50");
  const [score, setScore] = useState("");
  const [busy, setBusy] = useState(false);

  const myTeam: Team | null =
    userId === m.a1 || userId === m.a2 ? "A" : userId === m.b1 || userId === m.b2 ? "B" : null;
  const started = Date.now() >= new Date(m.scheduled_at).getTime();
  const blocked = betBlockReason({
    isHost,
    isPlayer: myTeam !== null,
    hasBet: myBet !== null,
    status: m.status,
    scheduledAt: m.scheduled_at,
    now: Date.now(),
  });
  const stake = Math.max(0, Math.floor(Number(amount) || 0));
  const sidePool = team === "A" ? poolA : poolB;
  const otherPool = team === "A" ? poolB : poolA;

  const run = async (action: () => PromiseLike<{ error: { message: string } | null }>, ok: string) => {
    setBusy(true);
    const { error } = await action();
    setBusy(false);
    if (error) toast.error(error.message || "No se pudo completar");
    else toast.success(ok);
    await onChange();
  };

  const row = (side: Team, a: string, b: string, pool: number, count: number, other: number) => (
    <div
      className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-2xl px-3 py-2 ${
        m.winner_team === side ? "bg-highlight text-highlight-foreground" : "bg-background"
      }`}
    >
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold">
          {nameOf(a)} y {nameOf(b)}
        </span>
        <span className="block text-xs opacity-70">
          {pool} tokens · {count} {count === 1 ? "apuesta" : "apuestas"}
        </span>
      </span>
      <span className="font-score text-lg font-bold">{formatOdds(odds(pool, other))}</span>
    </div>
  );

  return (
    <li className="space-y-2 rounded-3xl bg-secondary p-3" data-testid="tournament-match">
      <p className="px-1 text-xs font-semibold text-muted-foreground">
        {m.round_label ? `${m.round_label} · ` : ""}
        {when(m.scheduled_at)}
        {m.status === "cancelled" ? " · Anulado" : ""}
      </p>
      {row("A", m.a1, m.a2, poolA, betsA, poolB)}
      {row("B", m.b1, m.b2, poolB, betsB, poolA)}

      {m.status === "finished" && (
        <p className="flex items-center gap-1.5 px-1 text-xs font-semibold">
          <ShieldCheck className="h-4 w-4 text-primary" />
          Resultado certificado por el anfitrión{m.score ? ` · ${m.score}` : ""}
        </p>
      )}

      {myTeam && (
        <div className="rounded-2xl bg-ink px-4 py-3 text-ink-foreground" data-testid="player-pools">
          <p className="text-xs text-ink-muted">Juegas este partido</p>
          <div className="mt-1 grid grid-cols-2 gap-3 text-sm">
            <p>
              <span className="font-score block text-xl font-bold text-highlight">
                {myTeam === "A" ? poolA : poolB}
              </span>
              tokens a tu favor · cuota {formatOdds(myTeam === "A" ? odds(poolA, poolB) : odds(poolB, poolA))}
            </p>
            <p>
              <span className="font-score block text-xl font-bold">{myTeam === "A" ? poolB : poolA}</span>
              tokens en tu contra · cuota {formatOdds(myTeam === "A" ? odds(poolB, poolA) : odds(poolA, poolB))}
            </p>
          </div>
        </div>
      )}

      {myBet && (
        <p className="px-1 text-sm">
          Apostaste <strong>{myBet.amount}</strong> a la pareja {myBet.team}
          {myBet.status === "won" && ` · Ganaste ${myBet.payout} tokens`}
          {myBet.status === "lost" && " · Perdida"}
          {myBet.status === "refunded" && " · Devuelta"}
        </p>
      )}

      {blocked === null ? (
        <div className="space-y-2 pt-1">
          <div className="grid grid-cols-2 gap-2">
            {(["A", "B"] as const).map((side) => (
              <button
                key={side}
                type="button"
                aria-pressed={team === side}
                onClick={() => setTeam(side)}
                className={`rounded-full px-3 py-2 text-sm font-semibold ${
                  team === side ? "bg-primary text-primary-foreground" : "bg-background text-foreground"
                }`}
              >
                Gana pareja {side}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <Input
              aria-label="Tokens a apostar"
              type="number"
              inputMode="numeric"
              min={1}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="bg-background"
            />
            <Button
              type="button"
              disabled={busy || stake < 1}
              className="shrink-0 rounded-full"
              onClick={() =>
                void run(
                  () => supabase.rpc("place_bet", { _match_id: m.id, _team: team, _amount: stake }),
                  "Apuesta hecha",
                )
              }
            >
              Apostar
            </Button>
          </div>
          {stake > 0 && (
            <p className="px-1 text-xs text-muted-foreground">
              Si acierta cobrarías unos {projectedPayout(stake, sidePool, otherPool)} tokens (cambia según
              apueste más gente).
            </p>
          )}
        </div>
      ) : (
        m.status === "scheduled" && !myTeam && !myBet && (
          <p className="px-1 text-xs text-muted-foreground">{blocked}</p>
        )
      )}

      {isHost && m.status === "scheduled" && (
        <div className="space-y-2 border-t border-border pt-3">
          {started ? (
            <>
              <Input
                aria-label="Marcador"
                placeholder="Marcador (opcional): 6-4 6-3"
                value={score}
                maxLength={40}
                onChange={(e) => setScore(e.target.value)}
                className="bg-background"
              />
              <div className="grid grid-cols-2 gap-2">
                {(["A", "B"] as const).map((side) => (
                  <Button
                    key={side}
                    type="button"
                    disabled={busy}
                    className="rounded-full"
                    onClick={() => {
                      if (!window.confirm(`¿Certificar que ganó la pareja ${side}? No se puede deshacer.`)) return;
                      void run(
                        () =>
                          supabase.rpc("certify_tournament_match", {
                            _match_id: m.id,
                            _winner: side,
                            _score: score,
                          }),
                        "Resultado certificado y apuestas repartidas",
                      );
                    }}
                  >
                    Ganó pareja {side}
                  </Button>
                ))}
              </div>
            </>
          ) : (
            <p className="px-1 text-xs text-muted-foreground">
              Podrás certificar el resultado a partir de la hora del partido.
            </p>
          )}
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            className="w-full rounded-full"
            onClick={() => {
              if (!window.confirm("¿Anular el partido y devolver las apuestas?")) return;
              void run(
                () => supabase.rpc("cancel_tournament_match", { _match_id: m.id }),
                "Partido anulado y apuestas devueltas",
              );
            }}
          >
            Anular partido
          </Button>
        </div>
      )}
    </li>
  );
}
