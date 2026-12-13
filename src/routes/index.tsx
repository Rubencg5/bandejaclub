import { createFileRoute } from "@tanstack/react-router";
import { Landing } from "@/components/Landing";

const TITLE = "Bandeja · Juega. Anota. Vacila.";
const DESCRIPTION =
  "Bandeja es la app para anotar tus partidos de pádel, subir en el ranking de tus colegas y mejorar con un entrenador de voz.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: IndexPage,
});

function IndexPage() {
  return <Landing />;
}
