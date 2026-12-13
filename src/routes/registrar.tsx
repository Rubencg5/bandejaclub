import { completedSet, MATCH_COLUMNS } from "@/lib/match-select";
import { Button } from "@/components/ui/button";
import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, Minus, Plus, Share2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { MoreDetails } from "@/components/MoreDetails";
import { ClubPicker } from "@/components/ClubPicker";
import { StoryCardModal } from "@/components/StoryCardModal";
import { supabase } from "@/integrations/supabase/client";
import { useAuthSession } from "@/lib/auth-context";
import { formatClubWithMunicipality, type ClubOption } from "@/lib/clubs";
import { formatUserRacketLabel, type UserRacketRow } from "@/lib/rackets";
import { gamesWonPercentage, computeWinnerTeam, parseSets, type PadelSet } from "@/lib/padel";
import type { StoryCardData } from "@/lib/story-card";

const registrarSearchSchema = z.object({
  invitado: z.coerce.string().optional(),
  editar: z.string().optional(),
  entreno: z.string().uuid().optional(),
});

export const Route = createFileRoute("/registrar")({
  validateSearch: registrarSearchSchema,
  head: () => ({
    meta: [
      { title: "Registrar partido — Bandeja" },
      {
        name: "description",
        content:
          "Apunta tu partido de pádel en menos de 30 segundos y genera tu tarjeta para historias.",
      },
      { property: "og:title", content: "Registrar partido — Bandeja" },
      {
        property: "og:description",
        content: "Apunta tu partido de pádel en menos de 30 segundos.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: RegistrarPage,
});

interface PlayerPick {
  user_id: string | null;
  label: string;
}

function toLocalDateTimeInput(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function RegistrarPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { invitado, editar, entreno } = Route.useSearch();
  const { user, profile } = useAuthSession();
  const isGuestMode = invitado === "1" || !user;

  const [sets, setSets] = useState<PadelSet[]>([
    { a: 6, b: 4 },
    { a: 6, b: 3 },
  ]);
  const [partner, setPartner] = useState<PlayerPick>({ user_id: null, label: "" });
  const [rival1, setRival1] = useState<PlayerPick>({ user_id: null, label: "" });
  const [rival2, setRival2] = useState<PlayerPick>({ user_id: null, label: "" });
  const [side, setSide] = useState<"drive" | "reves">("drive");
  const [clubName, setClubName] = useState("");
  const [selectedClubId, setSelectedClubId] = useState<string | null>(null);
  const [clubs, setClubs] = useState<ClubOption[]>([]);
  const [recentClubIds, setRecentClubIds] = useState<string[]>([]);
  const [userRackets, setUserRackets] = useState<UserRacketRow[]>([]);
  const [selectedRacketId, setSelectedRacketId] = useState<string>("");
  const [playedAt, setPlayedAt] = useState("");
  const [duration, setDuration] = useState(90);
  const [visibility, setVisibility] = useState<"public" | "followers" | "private">("public");
  const [note, setNote] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [guestStory, setGuestStory] = useState<StoryCardData | null>(null);
  const [workoutError, setWorkoutError] = useState<string | null>(null);
  const { data: selectedWorkout, isPending: workoutPending } = useQuery({
    queryKey: ["register-workout", entreno, user?.id],
    enabled: !!entreno && !!user,
    queryFn: async () => {
      if (!entreno || !user) return null;
      const { data, error } = await supabase
        .from("workouts")
        .select("id,started_at,duration_minutes,matches(id)")
        .eq("id", entreno)
        .eq("user_id", user.id)
        .maybeSingle();
      if (error || !data) {
        setWorkoutError("No se pudo cargar tu entreno");
        return null;
      }
      if (data.matches[0]) {
        await navigate({ to: "/partido/$id", params: { id: data.matches[0].id } });
        return null;
      }
      return data;
    },
  });
  useEffect(() => {
    if (!selectedWorkout) return;
    setPlayedAt(toLocalDateTimeInput(new Date(selectedWorkout.started_at)));
    setDuration(selectedWorkout.duration_minutes);
  }, [selectedWorkout]);

  useEffect(() => {
    setPlayedAt(toLocalDateTimeInput());
    supabase
      .from("clubs")
      .select("id, name, municipality, city, status")
      .order("name")
      .limit(200)
      .then(({ data }) => {
        if (data) setClubs(data as ClubOption[]);
      });
  }, []);

  useEffect(() => {
    if (!user) return;
    supabase
      .from("matches")
      .select("club_id")
      .eq("creator_id", user.id)
      .not("club_id", "is", null)
      .order("played_at", { ascending: false })
      .limit(15)
      .then(({ data }) => {
        const ids: string[] = [];
        for (const r of data ?? []) {
          if (r.club_id && !ids.includes(r.club_id)) ids.push(r.club_id);
        }
        setRecentClubIds(ids);
      });
    supabase
      .from("user_rackets")
      .select(
        "id, user_id, racket_id, custom_brand, custom_model, custom_shape, nickname, is_current, retired_at, created_at, racket:rackets(id, brand, model, year, shape)",
      )
      .eq("user_id", user.id)
      .is("retired_at", null)
      .order("is_current", { ascending: false })
      .then(({ data }) => {
        const list = (data ?? []) as unknown as UserRacketRow[];
        setUserRackets(list);
        const current = list.find((r) => r.is_current);
        if (current && !selectedRacketId) setSelectedRacketId(current.id);
      });
  }, [user]);

  useEffect(() => {
    if (profile?.preferred_side) setSide(profile.preferred_side);
    try {
      const savedClub = localStorage.getItem("bandeja:last_club");
      if (savedClub && !clubName) setClubName(savedClub);
      else if (profile?.home_club && !clubName) setClubName(profile.home_club);
    } catch {
      // ignore storage errors
    }
  }, [profile]);

  // Load existing match if editing
  useEffect(() => {
    if (!editar || !user) return;
    supabase
      .from("matches")
      .select(
        `${MATCH_COLUMNS}, match_players(id, user_id, guest_name, team, side, profile:profiles(display_name))`,
      )
      .eq("id", editar)
      .eq("creator_id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (!data) return;
        const parsed = parseSets(data.sets);
        if (parsed.length > 0) setSets(parsed);
        setClubName(data.club_name ?? "");
        setPlayedAt(toLocalDateTimeInput(new Date(data.played_at)));
        setDuration(data.duration_minutes);
        setVisibility(data.visibility as "public" | "followers" | "private");
        setNote(data.note ?? "");
        const players = data.match_players ?? [];
        const me = players.find((p) => p.user_id === user.id);
        if (me?.side === "drive" || me?.side === "reves") setSide(me.side);
        const pA = players.find((p) => p.team === "A" && p.user_id !== user.id);
        if (pA)
          setPartner({
            user_id: pA.user_id,
            label: pA.profile?.display_name ?? pA.guest_name ?? "",
          });
        const pBs = players.filter((p) => p.team === "B");
        if (pBs[0])
          setRival1({
            user_id: pBs[0].user_id,
            label: pBs[0].profile?.display_name ?? pBs[0].guest_name ?? "",
          });
        if (pBs[1])
          setRival2({
            user_id: pBs[1].user_id,
            label: pBs[1].profile?.display_name ?? pBs[1].guest_name ?? "",
          });
      });
  }, [editar, user]);

  const { data: knownProfiles = [] } = useQuery({
    queryKey: ["profiles-autocomplete"],
    enabled: !!user,
    queryFn: async () => {
      if (!user) return [];
      const { data } = await supabase
        .from("profiles")
        .select("id, username, display_name")
        .neq("id", user.id)
        .limit(40);
      return data ?? [];
    },
  });

  const { data: habitualGuests = [] } = useQuery({
    queryKey: ["habitual-players", user?.id],
    enabled: !!user,
    queryFn: async () => {
      if (!user) return [];
      const { data, error } = await supabase
        .from("matches")
        .select("match_players(guest_name)")
        .eq("creator_id", user.id)
        .order("played_at", { ascending: false })
        .limit(20);
      if (error) throw error;
      return Array.from(
        new Set(
          (data ?? [])
            .flatMap((m) => m.match_players.map((p) => p.guest_name))
            .filter((name): name is string => !!name),
        ),
      );
    },
  });

  const updateSet = (idx: number, team: "a" | "b", delta: number) => {
    setSets((prev) =>
      prev.map((s, i) =>
        i === idx ? { ...s, [team]: Math.max(0, Math.min(7, s[team] + delta)) } : s,
      ),
    );
  };

  const matchProfileByName = (val: string): PlayerPick => {
    const found = knownProfiles.find(
      (p) =>
        p.display_name.toLowerCase() === val.trim().toLowerCase() ||
        `@${p.username}`.toLowerCase() === val.trim().toLowerCase(),
    );
    return { user_id: found?.id ?? null, label: val };
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (entreno && (!selectedWorkout || workoutPending || workoutError)) {
      toast.error(workoutError ?? "Espera a que cargue el entreno");
      return;
    }
    if (!sets.every((s) => completedSet(s.a, s.b))) {
      toast.error("Cada set debe terminar en 6 juegos (con dos de ventaja) o en 7-5 / 7-6");
      return;
    }
    if (!Number.isFinite(new Date(playedAt).getTime())) {
      toast.error("Introduce fecha y hora válidas");
      return;
    }
    if (new Date(playedAt).getTime() > Date.now() + 5 * 60 * 1000) {
      toast.error("Un partido jugado no puede tener fecha futura. Para quedar, usa Retos.");
      return;
    }
    const winner = computeWinnerTeam(sets);

    if (isGuestMode) {
      setGuestStory({
        sets,
        winnerTeam: winner,
        teamA: ["Tú", partner.label || "Compañero"],
        teamB: [rival1.label || "Rival 1", rival2.label || "Rival 2"],
        clubName: clubName.trim() || "Partido de pádel",
        playedAt: new Date(playedAt).toISOString(),
        durationMinutes: duration,
        highlightLabel: "Juegos ganados · Equipo A",
        highlightValue: `${gamesWonPercentage(sets)}%`,
        side,
      });
      return;
    }

    if (!user) return;
    if (![partner.label, rival1.label, rival2.label].every((n) => n.trim())) {
      toast.error("Añade el compañero y los dos rivales");
      return;
    }
    setBusy(true);
    try {
      let clubId: string | null = selectedClubId;
      const trimmedClub = clubName.trim();
      if (trimmedClub) {
        try {
          localStorage.setItem("bandeja:last_club", trimmedClub);
        } catch {
          // ignore
        }
        if (!clubId) {
          const { data: existingClub } = await supabase
            .from("clubs")
            .select("id")
            .ilike("name", trimmedClub)
            .maybeSingle();
          if (existingClub) {
            clubId = existingClub.id;
          } else {
            const { data: createdClub } = await supabase
              .from("clubs")
              .insert({
                name: trimmedClub,
                status: "pending",
                source: "user",
                proposed_by: user.id,
              })
              .select("id")
              .maybeSingle();
            clubId = createdClub?.id ?? null;
          }
        }
      }

      let photoPath: string | null = null;
      if (photoFile) {
        if (photoFile.size > 8 * 1024 * 1024) throw new Error("La foto debe pesar menos de 8 MB");
        const ext = photoFile.name.split(".").pop() || "jpg";
        const path = `${user.id}/${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from("match-photos")
          .upload(path, photoFile, { upsert: true });
        if (upErr) throw upErr;
        photoPath = path;
      }

      const pickedRacket = userRackets.find((r) => r.id === selectedRacketId) ?? null;
      const details = {
        ...(editar ? { id: editar } : {}),
        club_id: clubId,
        club_name: trimmedClub || null,
        played_at: new Date(playedAt).toISOString(),
        duration_minutes: duration,
        sets: sets.map((s) => ({ a: s.a, b: s.b })),
        visibility,
        note: note.trim() || null,
        user_racket_id: pickedRacket?.id ?? null,
        racket_label: pickedRacket ? formatUserRacketLabel(pickedRacket) : null,
        ...(photoPath ? { photo_url: photoPath } : {}),
      };
      const playerRows = [
        { user_id: user.id, guest_name: null, team: "A", side },
        {
          user_id: partner.user_id,
          guest_name: partner.user_id ? null : partner.label.trim(),
          team: "A",
          side: side === "drive" ? "reves" : "drive",
        },
        {
          user_id: rival1.user_id,
          guest_name: rival1.user_id ? null : rival1.label.trim(),
          team: "B",
          side: null,
        },
        {
          user_id: rival2.user_id,
          guest_name: rival2.user_id ? null : rival2.label.trim(),
          team: "B",
          side: null,
        },
      ];
      const { data: matchId, error } = await supabase.rpc("save_match_with_workout", {
        _details: details,
        _players: playerRows,
        ...(selectedWorkout ? { _workout_id: selectedWorkout.id } : {}),
      });
      if (error) throw error;
      if (!matchId) throw new Error("No se pudo guardar el partido");
      void queryClient.invalidateQueries({ queryKey: ["feed"] });
      void queryClient.invalidateQueries({ queryKey: ["profile-matches"] });
      await supabase
        .from("profiles")
        .update({ home_club: trimmedClub || null })
        .eq("id", user.id);

      toast.success(editar ? "Partido actualizado" : "¡Partido guardado!");
      navigate({
        to: "/partido/$id",
        params: { id: matchId },
        search: editar ? {} : { story: "1" },
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo guardar el partido");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell title={editar ? "Editar partido" : isGuestMode ? "Tarjeta rápida" : "Nuevo partido"}>
      <form onSubmit={handleSubmit} className="space-y-7">
        {entreno && (
          <p className="rounded-2xl bg-card p-4 text-sm">
            {workoutError ??
              (selectedWorkout ? "Entreno de Strava seleccionado." : "Cargando entreno de Strava…")}
          </p>
        )}
        {isGuestMode && (
          <div className="rounded-2xl bg-primary-soft px-4 py-3 text-xs text-foreground">
            Tarjeta sin cuenta · no se guardará el partido.
          </div>
        )}

        {/* Sets */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold">Marcador por sets</h2>
            {sets.length < 3 && (
              <Button
                variant="ghost"
                type="button"
                onClick={() => setSets((p) => [...p, { a: 6, b: 4 }])}
                className="h-9 gap-1 bg-card px-3.5 text-xs font-semibold text-foreground hover:bg-secondary"
              >
                <Plus className="h-3.5 w-3.5" />
                3.º set
              </Button>
            )}
          </div>

          <div className="space-y-2">
            {sets.map((s, idx) => (
              <div
                key={idx}
                className="score-row grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_20px] items-center gap-1 rounded-lg bg-ink px-3 py-3.5 text-ink-foreground"
              >
                <span className="text-xs font-semibold leading-tight text-ink-muted">
                  Set {idx + 1}
                </span>
                <div className="flex items-center justify-center gap-1">
                  <Button
                    variant="ghost"
                    type="button"
                    aria-label={`Restar equipo A set ${idx + 1}`}
                    onClick={() => updateSet(idx, "a", -1)}
                    className="flex h-9 w-9 items-center justify-center bg-ink-line p-0 text-ink-foreground hover:bg-ink-line/80 hover:text-ink-foreground active:scale-95"
                  >
                    <Minus className="h-4 w-4" />
                  </Button>
                  <span className="font-score w-8 text-center text-4xl font-bold text-highlight">
                    {s.a}
                  </span>
                  <Button
                    variant="ghost"
                    type="button"
                    aria-label={`Sumar equipo A set ${idx + 1}`}
                    onClick={() => updateSet(idx, "a", 1)}
                    className="flex h-9 w-9 items-center justify-center bg-ink-line p-0 text-ink-foreground hover:bg-ink-line/80 hover:text-ink-foreground active:scale-95"
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>

                <span className="font-score text-center text-xl font-bold text-ink-muted">-</span>

                <div className="flex items-center justify-center gap-1">
                  <Button
                    variant="ghost"
                    type="button"
                    aria-label={`Restar equipo B set ${idx + 1}`}
                    onClick={() => updateSet(idx, "b", -1)}
                    className="flex h-9 w-9 items-center justify-center bg-ink-line p-0 text-ink-foreground hover:bg-ink-line/80 hover:text-ink-foreground active:scale-95"
                  >
                    <Minus className="h-4 w-4" />
                  </Button>
                  <span className="font-score w-8 text-center text-4xl font-bold text-ink-foreground">
                    {s.b}
                  </span>
                  <Button
                    variant="ghost"
                    type="button"
                    aria-label={`Sumar equipo B set ${idx + 1}`}
                    onClick={() => updateSet(idx, "b", 1)}
                    className="flex h-9 w-9 items-center justify-center bg-ink-line p-0 text-ink-foreground hover:bg-ink-line/80 hover:text-ink-foreground active:scale-95"
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>

                {sets.length > 1 && (
                  <Button
                    variant="ghost"
                    type="button"
                    onClick={() => setSets((p) => p.filter((_, i) => i !== idx))}
                    aria-label="Quitar set"
                    className="h-8 w-5 p-0 text-ink-muted hover:bg-transparent hover:text-ink-foreground"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Players */}
        <section className="space-y-2.5">
          <h2 className="text-xl font-bold">Jugadores</h2>
          <datalist id="bandeja-players">
            {habitualGuests.map((name) => (
              <option key={name} value={name} />
            ))}
            {knownProfiles.map((p) => (
              <option key={p.id} value={`@${p.username}`}>
                {p.display_name}
              </option>
            ))}
          </datalist>
          <input
            list="bandeja-players"
            value={partner.label}
            onChange={(e) => setPartner(matchProfileByName(e.target.value))}
            placeholder="Compañero"
            aria-label="Compañero"
            className="field"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              list="bandeja-players"
              value={rival1.label}
              onChange={(e) => setRival1(matchProfileByName(e.target.value))}
              placeholder="Rival 1"
              aria-label="Rival 1"
              className="field"
            />
            <input
              list="bandeja-players"
              value={rival2.label}
              onChange={(e) => setRival2(matchProfileByName(e.target.value))}
              placeholder="Rival 2"
              aria-label="Rival 2"
              className="field"
            />
          </div>
          <h2 className="pt-5 text-xl font-bold">Club</h2>
          <ClubPicker
            clubs={clubs}
            recentClubIds={recentClubIds}
            selectedClubId={selectedClubId}
            clubName={clubName}
            canPropose={!isGuestMode}
            onSelectClub={(c) => {
              setSelectedClubId(c.id);
              setClubName(formatClubWithMunicipality(c.name, c.municipality ?? c.city));
            }}
            onSelectExternalClub={(c) => {
              setSelectedClubId(null);
              setClubName(formatClubWithMunicipality(c.name, c.municipality));
            }}
            onProposeClub={async (name, municipality) => {
              if (!user) return;
              const { data: created, error } = await supabase
                .from("clubs")
                .insert({
                  name,
                  municipality: municipality || null,
                  city: municipality || null,
                  status: "pending",
                  source: "user",
                  proposed_by: user.id,
                })
                .select("id, name, municipality, city, status")
                .single();
              if (error) {
                toast.error("No se pudo guardar el club propuesto");
                return;
              }
              const nextClub = created as ClubOption;
              setClubs((prev) => [nextClub, ...prev]);
              setSelectedClubId(nextClub.id);
              setClubName(formatClubWithMunicipality(nextClub.name, nextClub.municipality));
              toast.success("Club propuesto guardado (pendiente de revisión)");
            }}
          />
        </section>
        <MoreDetails label="Más detalles">
          {/* Side */}
          <section className="space-y-2">
            <h2 className="text-xl font-bold">Lado jugado</h2>
            <div className="grid grid-cols-2 gap-2">
              {(["drive", "reves"] as const).map((opt) => (
                <Button
                  variant="ghost"
                  key={opt}
                  type="button"
                  onClick={() => setSide(opt)}
                  className={`h-12 text-sm font-semibold ${
                    side === opt
                      ? "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground"
                      : "bg-card text-foreground hover:bg-secondary hover:text-foreground"
                  }`}
                >
                  {opt === "drive" ? "Drive (derecha)" : "Revés (izquierda)"}
                </Button>
              ))}
            </div>
          </section>

          <div className="space-y-3">
            {!isGuestMode && userRackets.length > 0 && (
              <div className="space-y-1">
                <label className="eyebrow">Pala con la que jugaste (opcional)</label>
                <select
                  value={selectedRacketId}
                  onChange={(e) => setSelectedRacketId(e.target.value)}
                  className="field"
                >
                  <option value="">Sin especificar</option>
                  {userRackets.map((ur) => (
                    <option key={ur.id} value={ur.id}>
                      {formatUserRacketLabel(ur)}
                      {ur.is_current ? " · Actual" : ""}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="datetime-local"
                aria-label="Fecha y hora del partido"
                value={playedAt}
                onChange={(e) => setPlayedAt(e.target.value)}
                className="field"
              />
              <div className="flex items-center gap-1 rounded-full bg-card p-1">
                {[60, 90, 120].map((m) => (
                  <Button
                    variant="ghost"
                    key={m}
                    type="button"
                    onClick={() => setDuration(m)}
                    className={`h-10 flex-1 px-0 text-xs font-semibold ${
                      duration === m
                        ? "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground"
                        : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                    }`}
                  >
                    {m}m
                  </Button>
                ))}
              </div>
            </div>
          </div>

          {!isGuestMode && (
            <>
              {/* Visibility */}
              <section className="space-y-2">
                <h2 className="text-xl font-bold">Visibilidad</h2>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ["public", "Público"],
                      ["followers", "Seguidores"],
                      ["private", "Privado"],
                    ] as const
                  ).map(([val, label]) => (
                    <Button
                      variant="ghost"
                      key={val}
                      type="button"
                      onClick={() => setVisibility(val)}
                      className={`h-11 text-xs font-semibold ${
                        visibility === val
                          ? "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground"
                          : "bg-card text-foreground hover:bg-secondary hover:text-foreground"
                      }`}
                    >
                      {label}
                    </Button>
                  ))}
                </div>
              </section>

              {/* Photo & Note */}
              <section className="space-y-2.5">
                <label className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-muted-foreground/40 px-4 py-3 text-xs font-semibold text-muted-foreground hover:border-primary hover:text-foreground">
                  <Camera className="h-4 w-4 text-primary" />
                  {photoFile ? photoFile.name : "Añadir foto del partido (opcional)"}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => setPhotoFile(e.target.files?.[0] ?? null)}
                  />
                </label>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Nota del partido (opcional)..."
                  className="field"
                />
              </section>
            </>
          )}
        </MoreDetails>

        <Button type="submit" size="lg" disabled={busy} className="w-full active:scale-[0.99]">
          <Share2 className="h-5 w-5" />
          {busy
            ? "Guardando..."
            : isGuestMode
              ? "Generar tarjeta para historias"
              : editar
                ? "Guardar cambios"
                : "Guardar y crear historia"}
        </Button>
      </form>

      {guestStory && (
        <StoryCardModal data={guestStory} guestMode onClose={() => setGuestStory(null)} />
      )}
    </AppShell>
  );
}
