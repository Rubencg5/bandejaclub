import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";

export const Route = createFileRoute("/condiciones")({
  head: () => ({
    meta: [
      { title: "Condiciones de uso — Bandeja" },
      { name: "description", content: "Condiciones de uso de Bandeja, comunidad social de pádel." },
      { property: "og:title", content: "Condiciones de uso — Bandeja" },
      { property: "og:description", content: "Normas de uso y convivencia en Bandeja." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CondicionesPage,
});

function CondicionesPage() {
  return (
    <AppShell>
      <article className="space-y-6 pb-8">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">Legal</p>
          <h1 className="headline text-4xl sm:text-5xl">Condiciones de uso</h1>
          <p className="mt-2 text-xs text-muted-foreground">Última actualización: diciembre de 2026</p>
        </div>

        <section className="space-y-2 rounded-3xl bg-card p-5 text-sm leading-relaxed text-foreground">
          <h2 className="font-display text-lg font-bold">1. Uso de la plataforma</h2>
          <p>
            Bandeja es una plataforma para registrar partidos de pádel, compartir tarjetas de resultados,
            organizar retos y seguir estadísticas con tu grupo. Al crear una cuenta te comprometes a
            introducir información veraz y a respetar al resto de jugadores.
          </p>
        </section>

        <section className="space-y-2 rounded-3xl bg-card p-5 text-sm leading-relaxed text-foreground">
          <h2 className="font-display text-lg font-bold">2. Conexión con Strava</h2>
          <p>
            La integración con Strava es opcional. Al conectarla autorizas a Bandeja a leer tus
            actividades de pádel para mostrarlas en tu perfil y partidos. Puedes revocar el acceso y
            borrar los entrenamientos importados en cualquier momento desde los ajustes de tu perfil.
          </p>
        </section>

        <section className="space-y-2 rounded-3xl bg-card p-5 text-sm leading-relaxed text-foreground">
          <h2 className="font-display text-lg font-bold">3. Convivencia y seguridad</h2>
          <p>
            No está permitido el acoso, la suplantación ni el envío de contenido ofensivo en comentarios,
            retos o mensajes directos. Puedes bloquear a cualquier usuario o denunciar mensajes y
            contenidos desde la propia aplicación.
          </p>
        </section>

        <div className="flex gap-4 text-sm font-medium text-primary">
          <Link to="/privacidad" className="hover:underline">Ver política de privacidad</Link>
          <Link to="/feed" className="hover:underline">Volver al feed</Link>
        </div>
      </article>
    </AppShell>
  );
}