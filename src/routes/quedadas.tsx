import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { es } from "date-fns/locale";
import { CalendarDays, ChevronLeft, MapPin, MessageCircle, Send, Swords } from "lucide-react";
import { toast } from "sonner";
import { MoreDetails } from "@/components/MoreDetails";
import { CompactList } from "@/components/CompactList";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { supabase } from "@/integrations/supabase/client";
import { useAuthSession } from "@/lib/auth-context";
import { calendarEligible } from "@/lib/social";

export const Route = createFileRoute("/quedadas")({
  validateSearch: z.object({
    reto: z.string().uuid().optional(),
    vista: z.enum(["retos", "calendario"]).optional(),
  }),
  head: () => ({
    meta: [
      { title: "Retos, chat y calendario — Bandeja" },
      {
        name: "description",
        content:
          "Organiza tus próximos partidos de pádel, habla con tus rivales y consulta tus reservas en Bandeja.",
      },
      { property: "og:title", content: "Tus próximas quedadas — Bandeja" },
      {
        property: "og:description",
        content:
          "Retos entre jugadores, conversaciones privadas y calendario de partidos de pádel.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: QuedadasPage,
});
const challengeSelect =
  "id,challenger_id,opponent_id,status,club_id,scheduled_at,duration_minutes,booking_confirmed,created_at,challenger:profiles!challenges_challenger_id_fkey(display_name,avatar_url),opponent:profiles!challenges_opponent_id_fkey(display_name,avatar_url),club:clubs(name,municipality)" as const;
function useChallenges() {
  const { user } = useAuthSession();
  return useQuery({
    queryKey: ["challenges", user?.id],
    enabled: !!user,
    refetchInterval: 10000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("challenges")
        .select(challengeSelect)
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data ?? [];
    },
  });
}
type Challenge = NonNullable<ReturnType<typeof useChallenges>["data"]>[number];
const statusLabels: Record<string, string> = {
  pending: "Pendiente",
  accepted: "Aceptado",
  declined: "Rechazado",
  cancelled: "Cancelado",
};
function QuedadasPage() {
  const { user, loading } = useAuthSession();
  const { reto, vista } = Route.useSearch();
  const navigate = useNavigate();
  const { data: challenges = [], isLoading, isError } = useChallenges();
  const [day, setDay] = useState<Date>();
  const current = challenges.find((c) => c.id === reto);
  const booked = challenges
    .filter(calendarEligible)
    .sort((a, b) => (a.scheduled_at ?? "").localeCompare(b.scheduled_at ?? ""));
  const listed = day
    ? booked.filter(
        (c) => c.scheduled_at && new Date(c.scheduled_at).toDateString() === day.toDateString(),
      )
    : booked;
  if (loading)
    return (
      <AppShell>
        <p className="text-sm text-muted-foreground">Cargando…</p>
      </AppShell>
    );
  if (!user)
    return (
      <AppShell title="Quedadas">
        <Button asChild size="lg">
          <Link to="/login">Inicia sesión para ver tus quedadas</Link>
        </Button>
      </AppShell>
    );
  return (
    <AppShell>
      <div className="mb-6">
        <h1 className="headline text-3xl">Retos</h1>
        {booked.length > 0 && (
          <p className="mt-3 text-sm text-muted-foreground">
            {booked.length} {booked.length === 1 ? "partido reservado" : "partidos reservados"}
          </p>
        )}
      </div>
      <div className="mb-5 flex gap-2">
        <Button
          className="h-10"
          variant={vista !== "calendario" ? "default" : "secondary"}
          onClick={() => void navigate({ to: "/quedadas", search: { vista: "retos" } })}
        >
          <Swords />
          Retos y chat
        </Button>
        <Button
          className="h-10"
          variant={vista === "calendario" ? "default" : "secondary"}
          onClick={() => void navigate({ to: "/quedadas", search: { vista: "calendario" } })}
        >
          <CalendarDays />
          Calendario
        </Button>
      </div>
      {isLoading && <p className="text-sm text-muted-foreground">Cargando quedadas…</p>}
      {isError && <p className="text-sm text-destructive">No se pudieron cargar las quedadas.</p>}
      {reto && !isLoading && !current && (
        <p className="text-sm text-muted-foreground">Este reto no está disponible.</p>
      )}
      {current && vista !== "calendario" ? (
        <ChallengeThread key={current.id} challenge={current} userId={user.id} />
      ) : vista === "calendario" ? (
        <>
          <Calendar
            mode="single"
            locale={es}
            selected={day}
            onSelect={setDay}
            modifiers={{
              booked: booked.flatMap((c) => (c.scheduled_at ? [new Date(c.scheduled_at)] : [])),
            }}
            modifiersClassNames={{
              booked: "bg-highlight font-bold text-highlight-foreground rounded-full",
            }}
            className="mx-auto mb-6 p-4"
          />
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xl font-bold">
              {day
                ? day.toLocaleDateString("es-ES", { day: "numeric", month: "long" })
                : "Partidos reservados"}
            </h2>
            {day && (
              <Button variant="ghost" size="sm" onClick={() => setDay(undefined)}>
                Ver todos
              </Button>
            )}
          </div>
          {listed.length === 0 && (
            <p className="text-sm text-muted-foreground">
              No tienes partidos reservados{day ? " este día" : " todavía"}.
            </p>
          )}
          <CompactList>
            {listed.map((c) => (
              <ChallengeRow key={c.id} challenge={c} userId={user.id} calendar />
            ))}
          </CompactList>
        </>
      ) : (
        <>
          {challenges.length === 0 && (
            <div className="py-12 text-center">
              <Swords className="mx-auto mb-3 h-8 w-8 text-foreground" />
              <h2 className="headline text-3xl">¿Quién se apunta?</h2>
              <Button asChild className="mt-5">
                <Link to="/feed">Buscar rival en el feed</Link>
              </Button>
            </div>
          )}
          <CompactList>
            {challenges.map((c) => (
              <ChallengeRow key={c.id} challenge={c} userId={user.id} />
            ))}
          </CompactList>
        </>
      )}
    </AppShell>
  );
}
function ChallengeRow({
  challenge: c,
  userId,
  calendar = false,
}: {
  challenge: Challenge;
  userId: string;
  calendar?: boolean;
}) {
  const other = c.challenger_id === userId ? c.opponent : c.challenger;
  return (
    <Link
      to="/quedadas"
      search={{ reto: c.id, vista: "retos" }}
      className="mb-3 flex items-center gap-3 rounded-3xl bg-card p-4 transition-colors hover:bg-secondary"
    >
      <PlayerAvatar
        name={other?.display_name ?? "Jugador"}
        path={other?.avatar_url ?? null}
        className="h-11 w-11 shrink-0"
      />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{other?.display_name ?? "Jugador"}</p>
        <p className="text-xs text-muted-foreground">
          {calendar && c.scheduled_at
            ? new Date(c.scheduled_at).toLocaleString("es-ES", {
                day: "numeric",
                month: "short",
                hour: "2-digit",
                minute: "2-digit",
              })
            : `${c.challenger_id === userId ? "Reto enviado" : "Te ha retado"} · ${statusLabels[c.status]}`}
        </p>
        {c.club && (
          <p className="mt-1 flex items-center gap-1 text-xs font-medium text-primary">
            <MapPin className="h-3 w-3" />
            {c.club.name}
          </p>
        )}
      </div>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ink text-ink-foreground">
        <MessageCircle className="h-[18px] w-[18px]" />
      </span>
    </Link>
  );
}
function localDate(value: string | null) {
  if (!value) return "";
  const d = new Date(value);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function ChallengeThread({ challenge: c, userId }: { challenge: Challenge; userId: string }) {
  const cache = useQueryClient();
  const [body, setBody] = useState("");
  const [club, setClub] = useState(c.club_id ?? "");
  const [date, setDate] = useState(localDate(c.scheduled_at));
  const [duration, setDuration] = useState(c.duration_minutes);
  const [booked, setBooked] = useState(c.booking_confirmed);
  useEffect(() => {
    setClub(c.club_id ?? "");
    setDate(localDate(c.scheduled_at));
    setDuration(c.duration_minutes);
    setBooked(c.booking_confirmed);
  }, [c.club_id, c.scheduled_at, c.duration_minutes, c.booking_confirmed]);
  const other = c.challenger_id === userId ? c.opponent : c.challenger;
  const { data: clubs = [] } = useQuery({
    queryKey: ["schedule-clubs"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("clubs")
        .select("id,name,municipality")
        .eq("status", "approved")
        .order("name")
        .limit(200);
      if (error) throw error;
      return data ?? [];
    },
  });
  const { data: messages = [], isError } = useQuery({
    queryKey: ["challenge-messages", c.id, userId],
    refetchInterval: 5000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("challenge_messages")
        .select("id,sender_id,body,created_at")
        .eq("challenge_id", c.id)
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return (data ?? []).reverse();
    },
  });
  useEffect(() => {
    const log = document.getElementById("challenge-log");
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages.length]);
  const fail = (e: unknown) => toast.error(e instanceof Error ? e.message : "No se pudo guardar");
  const respond = useMutation({
    mutationFn: async (status: string) => {
      const { error } = await supabase.rpc("respond_challenge", { _id: c.id, _status: status });
      if (error) throw error;
    },
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: ["challenges"] });
    },
    onError: fail,
  });
  const send = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("challenge_messages")
        .insert({ challenge_id: c.id, sender_id: userId, body: body.trim() });
      if (error) throw error;
    },
    onSuccess: () => {
      setBody("");
      void cache.invalidateQueries({ queryKey: ["challenge-messages", c.id] });
    },
    onError: fail,
  });
  const schedule = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("schedule_challenge", {
        _id: c.id,
        _club_id: club,
        _scheduled_at: new Date(date).toISOString(),
        _duration: duration,
        _booked: booked,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(
        booked ? "Partido añadido al calendario de ambos" : "Propuesta de fecha guardada",
      );
      void cache.invalidateQueries({ queryKey: ["challenges"] });
    },
    onError: fail,
  });
  return (
    <>
      <Button asChild variant="ghost" size="sm" className="-ml-2 mb-3 text-muted-foreground">
        <Link to="/quedadas">
          <ChevronLeft />
          Volver a los retos
        </Link>
      </Button>
      <div className="mb-5 flex items-center gap-3">
        <PlayerAvatar
          name={other?.display_name ?? "Jugador"}
          path={other?.avatar_url ?? null}
          className="h-14 w-14"
        />
        <div>
          <h2 className="headline text-3xl">{other?.display_name}</h2>
          <p className="mt-1 text-xs text-muted-foreground">{statusLabels[c.status]}</p>
        </div>
      </div>
      {c.status === "pending" && c.opponent_id === userId && (
        <div className="mb-4 flex gap-2">
          <Button disabled={respond.isPending} onClick={() => respond.mutate("accepted")}>
            Aceptar reto
          </Button>
          <Button
            variant="outline"
            disabled={respond.isPending}
            onClick={() => respond.mutate("declined")}
          >
            Rechazar
          </Button>
        </div>
      )}
      <section className="border-y border-border py-5">
        <div
          id="challenge-log"
          role="log"
          aria-label="Mensajes del reto"
          className="mb-3 flex max-h-72 min-h-32 flex-col gap-2 overflow-y-auto"
        >
          {messages.length === 0 && (
            <p className="text-sm text-muted-foreground">Todavía no hay mensajes.</p>
          )}
          {isError && (
            <p className="text-sm text-destructive">No se pudieron cargar los mensajes.</p>
          )}
          {messages.map((m) => (
            <div
              key={m.id}
              className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm ${m.sender_id === userId ? "self-end rounded-br-md bg-primary text-primary-foreground" : "self-start rounded-bl-md bg-background text-foreground"}`}
            >
              <p className="whitespace-pre-wrap break-words">{m.body}</p>
              <p className="mt-1 text-right text-[10px] opacity-75">
                {new Date(m.created_at).toLocaleTimeString("es-ES", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </p>
            </div>
          ))}
        </div>
        <form
          className="flex gap-2"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            send.mutate();
          }}
        >
          <Input
            aria-label="Mensaje"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={2000}
            placeholder="¿Cuándo te viene bien jugar?"
            className="min-w-0 bg-background"
          />
          <Button aria-label="Enviar mensaje" size="icon" disabled={!body.trim() || send.isPending}>
            <Send />
          </Button>
        </form>
      </section>
      {c.status === "accepted" && (
        <MoreDetails label="Organizar próximo partido">
          <form
            className="space-y-3"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              schedule.mutate();
            }}
          >
            <h3 className="text-xl font-bold">Próximo partido</h3>
            {c.scheduled_at && (
              <p className="text-xs font-medium text-primary">
                {c.club?.name} · {new Date(c.scheduled_at).toLocaleString("es-ES")} ·{" "}
                {c.booking_confirmed ? "Reserva confirmada" : "Pendiente de reservar"}
              </p>
            )}
            <label className="eyebrow block">
              Club
              <select
                aria-label="Club del partido"
                value={club}
                onChange={(e) => setClub(e.target.value)}
                required
                className="field mt-1.5 bg-background"
              >
                <option value="">Selecciona el club</option>
                {clubs.map((cl) => (
                  <option key={cl.id} value={cl.id}>
                    {cl.name}
                    {cl.municipality ? ` · ${cl.municipality}` : ""}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-[1fr_90px] gap-3">
              <label className="eyebrow min-w-0">
                Fecha y hora
                <Input
                  aria-label="Fecha y hora"
                  type="datetime-local"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                  className="mt-1.5 min-w-0 bg-background"
                />
              </label>
              <label className="eyebrow">
                Minutos
                <Input
                  aria-label="Duración en minutos"
                  type="number"
                  min={15}
                  max={300}
                  value={duration}
                  onChange={(e) => setDuration(Number(e.target.value))}
                  required
                  className="mt-1.5 bg-background"
                />
              </label>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="h-4 w-4 accent-primary"
                checked={booked}
                onChange={(e) => setBooked(e.target.checked)}
              />
              Ya he reservado la pista en el club
            </label>
            <Button type="submit" disabled={!club || !date || schedule.isPending}>
              <CalendarDays />
              {schedule.isPending ? "Guardando…" : "Guardar quedada"}
            </Button>
          </form>
        </MoreDetails>
      )}
      {["accepted", "pending"].includes(c.status) && (
        <Button
          variant="ghost"
          className="mt-5 text-destructive"
          disabled={respond.isPending}
          onClick={() => {
            if (window.confirm("¿Cancelar este reto?")) respond.mutate("cancelled");
          }}
        >
          Cancelar reto
        </Button>
      )}
    </>
  );
}
