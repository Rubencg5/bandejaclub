import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";

export const Route = createFileRoute("/privacidad")({
  head: () => ({
    meta: [
      { title: "Política de privacidad — Bandeja" },
      { name: "description", content: "Cómo trata Bandeja tus datos personales y los entrenamientos importados desde Strava." },
      { property: "og:title", content: "Política de privacidad — Bandeja" },
      { property: "og:description", content: "Privacidad, uso de datos de Strava y borrado de cuenta en Bandeja." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PrivacidadPage,
});

function PrivacidadPage() {
  return (
    <AppShell>
      <article className="space-y-6 pb-8">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">Legal</p>
          <h1 className="headline text-4xl sm:text-5xl">Política de privacidad</h1>
          <p className="mt-2 text-xs text-muted-foreground">Última actualización: diciembre de 2026</p>
        </div>

        <section className="space-y-2 rounded-3xl bg-card p-5 text-sm leading-relaxed text-foreground">
          <h2 className="font-display text-lg font-bold">1. Qué datos guardamos</h2>
          <p>
            En Bandeja guardamos únicamente los datos necesarios para ofrecerte la plataforma: tu correo
            electrónico, nombre de usuario, foto de perfil opcional, los partidos que registras, tus
            palas, grupos, retos, mensajes directos y las historias que decides publicar durante 24 horas.
          </p>
        </section>

        <section className="space-y-2 rounded-3xl bg-card p-5 text-sm leading-relaxed text-foreground">
          <h2 className="font-display text-lg font-bold">2. Datos importados desde Strava</h2>
          <p>
            Si conectas tu cuenta de Strava, Bandeja solicita únicamente los permisos de lectura necesarios
            para importar tus actividades registradas específicamente como <strong>Pádel</strong>.
            Importamos fecha y hora, duración, calorías, frecuencia cardiaca media y máxima, distancia y
            velocidad media y máxima.
          </p>
          <p>
            Estos datos se utilizan exclusivamente para mostrar tus métricas de reloj junto a tus partidos
            en Bandeja, en tus tarjetas para historias y en las estadísticas de los grupos a los que
            perteneces. Nunca vendemos tus datos ni los cedemos a terceros, ni los usamos para entrenar
            modelos de inteligencia artificial.
          </p>
          <p>
            <strong>Borrado al desconectar:</strong> si desconectas Strava desde tus ajustes, Bandeja
            elimina de forma inmediata tus tokens de acceso y todos los entrenamientos importados desde
            Strava.
          </p>
        </section>

        <section className="space-y-2 rounded-3xl bg-card p-5 text-sm leading-relaxed text-foreground">
          <h2 className="font-display text-lg font-bold">3. Control y borrado de tu cuenta</h2>
          <p>
            Puedes eliminar tu cuenta y todos tus datos asociados en cualquier momento desde los ajustes
            de tu perfil. El borrado elimina tu perfil, partidos, entrenamientos, mensajes, historias y
            archivos privados almacenados.
          </p>
        </section>

        <div className="flex gap-4 text-sm font-medium text-primary">
          <Link to="/condiciones" className="hover:underline">Ver condiciones de uso</Link>
          <Link to="/feed" className="hover:underline">Volver al feed</Link>
        </div>
      </article>
    </AppShell>
  );
}