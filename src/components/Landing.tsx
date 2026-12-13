import { useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronDown, Mic, Square } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { supabase } from "@/integrations/supabase/client";
import { useVoiceCoach } from "@/hooks/use-voice-coach";
import { useAuthSession } from "@/lib/auth-context";
import { DEMO_SECONDS } from "@/lib/voice-coach";
import { WAITLIST_LEVELS, waitlistSchema } from "@/lib/waitlist";
const feedShot = { url: "/landing/landing-feed.png" };
const matchShot = { url: "/landing/landing-partido.png" };
const rankingShot = { url: "/landing/landing-perfil.png" };

type Coach = ReturnType<typeof useVoiceCoach>;

const pill =
  "inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-transform hover:-translate-y-px focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-highlight disabled:cursor-wait disabled:opacity-60";
const pillBig = `${pill} px-6 py-4 text-[17px]`;
const headline = "font-display font-extrabold tracking-[-0.04em] leading-[0.95]";
const field =
  "w-full rounded-2xl border-2 border-transparent bg-background px-4 py-3.5 text-base text-foreground outline-hidden focus:border-primary";

function CoachButton({
  coach,
  className,
  signedIn,
  onOpen,
}: {
  coach: Coach;
  className: string;
  signedIn: boolean;
  onOpen?: () => void;
}) {
  if (signedIn) {
    return (
      <Link to="/entrenador" className={`${pillBig} ${className}`}>
        <Mic className="h-5 w-5" aria-hidden /> Abrir mi entrenador
      </Link>
    );
  }
  return (
    <button
      type="button"
      onClick={() => {
        onOpen?.();
        void coach.toggle();
      }}
      disabled={coach.state === "loading"}
      aria-pressed={coach.state === "on"}
      className={`${pillBig} ${className}`}
    >
      {coach.state === "on" ? (
        <>
          <Square className="h-4 w-4 fill-current" aria-hidden /> Terminar conversación
        </>
      ) : (
        <>
          <Mic className="h-5 w-5" aria-hidden />
          {coach.state === "loading" ? "Conectando…" : "Habla con el entrenador"}
        </>
      )}
    </button>
  );
}

/** Entrenador flotante: abierto en pantallas anchas, recogido en una píldora en el móvil. */
function FloatingCoach({
  coach,
  signedIn,
  open,
  setOpen,
}: {
  coach: Coach;
  signedIn: boolean;
  open: boolean | null;
  setOpen: (open: boolean) => void;
}) {
  const corner = "fixed right-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 sm:right-5 sm:bottom-5";
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Abrir el entrenador de voz"
        className={`${corner} ${pill} h-14 bg-highlight px-5 text-base text-highlight-foreground shadow-[0_18px_40px_-12px_rgb(14_18_32/0.55)] ${
          open === null ? "md:hidden" : open ? "hidden" : ""
        }`}
      >
        <Mic className="h-5 w-5" aria-hidden />
        {coach.state === "on" ? "En conversación" : "Entrenador"}
      </button>
      <aside
        aria-label="Entrenador de voz"
        className={`${corner} w-[22rem] max-w-[calc(100vw-1.5rem)] rounded-[28px] bg-ink p-5 text-ink-foreground shadow-[0_30px_70px_-20px_rgb(14_18_32/0.6)] ${
          open === null ? "hidden md:block" : open ? "" : "hidden"
        }`}
      >
        <div className="flex items-center justify-between gap-3">
          <p className="flex items-center gap-2.5 font-display text-lg font-extrabold tracking-[-0.02em]">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-highlight text-highlight-foreground">
              <Mic className="h-[18px] w-[18px]" aria-hidden />
            </span>
            Entrenador de voz
          </p>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Minimizar el entrenador"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-ink-line"
          >
            <ChevronDown className="h-5 w-5" aria-hidden />
          </button>
        </div>
        {signedIn ? (
          <>
            <p className="mt-3 text-sm leading-normal text-ink-muted">
              Ya tienes cuenta: tu entrenador completo te espera dentro de la app.
            </p>
            <CoachButton coach={coach} signedIn className="mt-4 w-full bg-highlight text-highlight-foreground" />
          </>
        ) : (
          <>
            <p role="status" aria-live="polite" className="mt-3 min-h-[2.6em] text-sm leading-normal text-ink-muted">
              {coach.status}
            </p>
            <CoachButton
              coach={coach}
              signedIn={false}
              className="mt-3 w-full bg-highlight text-highlight-foreground"
            />
            {coach.state !== "off" || coach.tried ? (
              <div className="mt-4 grid gap-2 border-t border-ink-line pt-4">
                <p className="text-sm font-semibold">¿Te ha gustado? Sigue con el entrenador completo.</p>
                <Link
                  to="/login"
                  search={{ mode: "signup" }}
                  className={`${pill} bg-primary px-5 py-3 text-[15px] text-primary-foreground`}
                >
                  Crear mi cuenta gratis
                </Link>
                <a href="#unete" className={`${pill} bg-ink-line px-5 py-3 text-[15px] text-ink-foreground`}>
                  Apuntarme a la lista
                </a>
              </div>
            ) : (
              <p className="mt-3 text-xs text-ink-muted">
                Prueba de {DEMO_SECONDS} segundos. El completo es para jugadores con cuenta.
              </p>
            )}
          </>
        )}
      </aside>
    </>
  );
}

function WaitlistForm() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const raw = Object.fromEntries(new FormData(form));
    if (raw["web"]) return; // trampa anti-bots
    const parsed = waitlistSchema.safeParse(raw);
    if (!parsed.success) {
      setMsg({ text: parsed.error.issues[0]?.message ?? "Revisa los datos.", ok: false });
      return;
    }
    setBusy(true);
    setMsg({ text: "Apuntándote…", ok: true });
    const { error } = await supabase.from("lista_espera").insert(parsed.data);
    setBusy(false);
    if (error?.code === "23505") {
      setMsg({ text: "Ya estabas en la lista. ¡Nos vemos en la pista!", ok: true });
    } else if (error) {
      setMsg({ text: "No hemos podido apuntarte. Prueba otra vez.", ok: false });
    } else {
      form.reset();
      setMsg({ text: "¡Dentro! Te avisaremos antes que a tus colegas.", ok: true });
    }
  };

  return (
    <form onSubmit={onSubmit} noValidate className="relative grid gap-3.5 rounded-[28px] bg-card p-7">
      <label className="grid gap-1.5 text-sm font-semibold">
        Nombre
        <input name="nombre" autoComplete="given-name" required maxLength={80} className={field} />
      </label>
      <label className="grid gap-1.5 text-sm font-semibold">
        Email
        <input name="email" type="email" autoComplete="email" required maxLength={160} className={field} />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1.5 text-sm font-semibold">
          Nivel
          <select name="nivel" defaultValue="" className={field}>
            <option value="">Elige</option>
            {WAITLIST_LEVELS.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm font-semibold">
          Ciudad
          <input name="ciudad" autoComplete="address-level2" maxLength={80} className={field} />
        </label>
      </div>
      <input
        name="web"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden
        className="absolute -left-[9999px] h-px w-px opacity-0"
      />
      <button type="submit" disabled={busy} className={`${pillBig} bg-primary text-primary-foreground`}>
        Apuntarme
      </button>
      <p
        role="status"
        aria-live="polite"
        className={`min-h-[1.4em] font-semibold ${msg?.ok === false ? "text-destructive" : "text-primary"}`}
      >
        {msg?.text}
      </p>
      <p className="text-sm text-muted-foreground">
        ¿Prefieres empezar ya?{" "}
        <Link to="/login" search={{ mode: "signup" }} className="font-semibold text-primary underline-offset-4 hover:underline">
          Crear cuenta
        </Link>{" "}
        ·{" "}
        <Link to="/login" className="font-semibold text-foreground underline-offset-4 hover:underline">
          Ya tengo cuenta
        </Link>
      </p>
    </form>
  );
}

export function Landing() {
  const coach = useVoiceCoach("demo");
  const { user } = useAuthSession();
  const signedIn = !!user;
  const [coachOpen, setCoachOpen] = useState<boolean | null>(null);
  const openCoach = () => setCoachOpen(true);
  const section = "mx-auto max-w-[1240px] px-5 sm:px-8 lg:px-16";

  return (
    <div className="min-h-screen scroll-smooth bg-background text-foreground">
      <header className="sticky top-0 z-10 flex items-center justify-between gap-3 bg-background/90 px-5 py-3 backdrop-blur-md sm:px-8 lg:px-16">
        <a href="#top" className="flex items-center gap-2" aria-label="Bandeja, inicio">
          <BrandLogo />
        </a>
        <nav className="flex items-center gap-4 text-[15px] font-medium sm:gap-6">
          <a href="#app" className="hidden md:inline">
            La app
          </a>
          <a href="#entrenador" className="hidden md:inline">
            Entrenador
          </a>
          {signedIn ? (
            <Link to="/feed" className={`${pill} bg-primary px-4 py-2.5 text-[15px] text-primary-foreground`}>
              Entrar a la app
            </Link>
          ) : (
            <>
              <Link to="/login" className="whitespace-nowrap">
                Ya tengo cuenta
              </Link>
              <a href="#unete" className={`${pill} bg-ink px-4 py-2.5 text-[15px] text-ink-foreground`}>
                Únete
              </a>
            </>
          )}
        </nav>
      </header>

      <main id="top">
        <section className={`${section} grid items-center gap-10 py-10 md:grid-cols-[1.1fr_.9fr] md:py-20`}>
          <div className="min-w-0">
            <p className="mb-4 text-[15px] font-semibold text-muted-foreground">
              La app de los que juegan al pádel con los colegas
            </p>
            <h1 className={`${headline} text-[clamp(64px,10vw,136px)]`}>
              Juega.
              <br />
              Anota.
              <br />
              <span className="text-primary">Vacila.</span>
            </h1>
            <p className="mt-6 max-w-[34em] text-[19px] leading-normal text-muted-foreground">
              ¿Nunca has querido vacilar de que eres el mejor de tus colegas? Anota cada partido, sube en el
              ranking y mejora con tu entrenador de pádel por voz.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              {signedIn ? (
                <Link to="/feed" className={`${pillBig} bg-primary text-primary-foreground`}>
                  Entrar a la app
                </Link>
              ) : (
                <a href="#unete" className={`${pillBig} bg-primary text-primary-foreground`}>
                  Quiero entrar
                </a>
              )}
              <CoachButton coach={coach} signedIn={signedIn} onOpen={openCoach} className="bg-card text-foreground" />
            </div>
            {!signedIn && (
              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-[15px] font-semibold">
                <Link to="/login" search={{ mode: "signup" }} className="text-primary underline-offset-4 hover:underline">
                  Crear cuenta
                </Link>
                <Link to="/login" className="underline-offset-4 hover:underline">
                  Ya tengo cuenta
                </Link>
              </div>
            )}
          </div>
          <div className="relative justify-self-center">
            <div className="w-[min(340px,78vw)] rounded-[44px] bg-ink p-3 shadow-[0_40px_80px_-30px_rgb(14_18_32/0.45)]">
              <img
                src={feedShot.url}
                alt="Pantalla de inicio de Bandeja con el botón para anotar partido"
                width={500}
                height={1082}
                fetchPriority="high"
                className="h-auto w-full rounded-[34px]"
              />
            </div>
            <div className="absolute bottom-36 -left-2.5 rounded-full bg-background px-4 py-3 font-bold shadow-[0_14px_30px_-12px_rgb(14_18_32/0.3)] md:-left-9">
              Racha de 5 victorias
            </div>
          </div>
        </section>

        <section id="app" className={`${section} scroll-mt-20 py-16`}>
          <h2 className={`${headline} mb-10 text-[clamp(36px,5vw,60px)]`}>
            Aquí no vale decir que ganaste.
            <br />
            Queda apuntado.
          </h2>
          <div className="grid gap-5 md:grid-cols-3">
            <article className="flex flex-col rounded-[28px] bg-card p-5">
              <img
                src={matchShot.url}
                alt="Detalle de un partido anotado en Bandeja"
                loading="lazy"
                width={500}
                height={1082}
                className="mb-4 h-[300px] w-full rounded-[20px] object-cover object-top"
              />
              <h3 className="font-display text-[26px] font-extrabold tracking-[-0.03em]">Anota</h3>
              <p className="mt-1.5 leading-normal text-muted-foreground">
                Marcador, pareja, club y foto en segundos. Tus rivales confirman el resultado.
              </p>
            </article>
            <article className="flex flex-col rounded-[28px] bg-card p-5">
              <img
                src={rankingShot.url}
                alt="Perfil de un jugador con su nivel y sus estadísticas en Bandeja"
                loading="lazy"
                width={500}
                height={1082}
                className="mb-4 h-[300px] w-full rounded-[20px] object-cover object-top"
              />
              <h3 className="font-display text-[26px] font-extrabold tracking-[-0.03em]">Sube al número 1</h3>
              <p className="mt-1.5 leading-normal text-muted-foreground">
                El ranking de tu grupo y de tu club. Victorias, % y rachas a la vista de todos.
              </p>
            </article>
            <article className="flex flex-col rounded-[28px] bg-ink p-5 text-ink-foreground">
              <div className="mb-4 flex h-[300px] items-center justify-between px-1.5">
                {[
                  ["15", "Victorias", false],
                  ["83%", "% victorias", true],
                  ["5", "Racha", false],
                ].map(([value, label, hi]) => (
                  <div key={String(label)} className="flex flex-col gap-1">
                    <b className={`font-display text-[52px] font-extrabold tracking-[-0.04em] ${hi ? "text-highlight" : ""}`}>
                      {value}
                    </b>
                    <span className="text-[13px] text-ink-muted">{label}</span>
                  </div>
                ))}
              </div>
              <h3 className="font-display text-[26px] font-extrabold tracking-[-0.03em]">Conecta tu reloj</h3>
              <p className="mt-1.5 leading-normal text-ink-muted">
                Distancia, velocidad y esfuerzo de cada partido directos desde tu reloj.
              </p>
            </article>
          </div>
        </section>

        <section id="entrenador" className="scroll-mt-20 px-3 py-6 sm:px-6 lg:px-10">
          <div className="mx-auto max-w-[1240px] rounded-[40px] bg-ink p-9 text-ink-foreground sm:p-14 lg:p-20">
            <p className="mb-4 text-[15px] font-semibold text-highlight">Nuevo · Entrenador de voz</p>
            <h2 className={`${headline} text-[clamp(40px,6vw,76px)]`}>
              Tu entrenador de pádel,
              <br />
              <span className="text-highlight">en el bolsillo.</span>
            </h2>
            <p className="mt-6 max-w-[34em] text-[19px] leading-normal text-ink-muted">
              Cuéntale qué te falla y te dice qué corregir y qué ejercicio hacer en tu próxima sesión. Técnica,
              táctica, físico y cabeza.
            </p>
            <ul className="mt-7 mb-8 flex flex-wrap gap-2.5">
              {[
                "Mi bandeja se me va siempre a la red",
                "¿Cómo salgo bien de la pared de fondo?",
                "Juego de revés, ¿cómo ataco con mi pareja?",
                "Dame un plan de 4 semanas para nivel intermedio",
              ].map((q) => (
                <li key={q} className="rounded-full bg-ink-line px-4 py-2.5 text-[15px]">
                  “{q}”
                </li>
              ))}
            </ul>
            <CoachButton
              coach={coach}
              signedIn={signedIn}
              onOpen={openCoach}
              className="bg-highlight text-highlight-foreground"
            />
            {!signedIn && (
              <p className="mt-3.5 text-sm text-ink-muted">
                Prueba de {DEMO_SECONDS} segundos. El entrenador completo, con planes y sin límite, es para
                jugadores con cuenta.
              </p>
            )}
          </div>
        </section>

        <section id="unete" className={`${section} grid scroll-mt-20 items-start gap-10 py-20 md:grid-cols-2`}>
          <div>
            <h2 className={`${headline} text-[clamp(40px,5vw,64px)]`}>Entra antes que tus colegas.</h2>
            <p className="mt-6 max-w-[34em] text-[19px] leading-normal text-muted-foreground">
              Apúntate a la lista y te avisamos cuando abramos Bandeja en tu ciudad.
            </p>
          </div>
          <WaitlistForm />
        </section>
      </main>

      <footer className="flex flex-wrap items-center gap-x-7 gap-y-3 border-t border-border px-5 pt-8 pb-28 font-medium sm:px-8 md:pr-[25rem] lg:pl-16">
        <span className="font-display text-xl font-extrabold">bandeja</span>
        <span>Juega. Anota. Vacila.</span>
        <span className="text-sm font-normal text-muted-foreground">
          El entrenador de voz da consejos generales: si tienes dolor, consulta a un profesional.
        </span>
      </footer>

      <FloatingCoach coach={coach} signedIn={signedIn} open={coachOpen} setOpen={setCoachOpen} />
    </div>
  );
}
