import { createFileRoute } from "@tanstack/react-router";
import { FeedPage } from "@/components/FeedPage";
export const Route = createFileRoute("/feed")({
  head: () => ({
    meta: [
      { title: "Feed — Bandeja" },
      { name: "description", content: "Partidos recientes de la gente que sigues en Bandeja." },
      { property: "og:title", content: "Feed — Bandeja" },
      {
        property: "og:description",
        content: "Partidos recientes de la gente que sigues en Bandeja.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: FeedPage,
});
