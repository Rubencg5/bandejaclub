export const AI_DAILY_BACKGROUND_LIMIT = 5;

export type AiBackgroundStyleId = "noche" | "atardecer" | "cristal" | "pelota" | "silueta";

export interface AiBackgroundStyleDef {
  id: AiBackgroundStyleId;
  label: string;
  prompt: string;
}

export const AI_BACKGROUND_STYLES: AiBackgroundStyleDef[] = [
  {
    id: "noche",
    label: "Pista de noche",
    prompt:
      "Minimalist architectural night photography of a blue outdoor padel court under crisp stadium floodlights, deep dark sky, subtle reflections on glass walls, clean central negative space for typography",
  },
  {
    id: "atardecer",
    label: "Atardecer en pista",
    prompt:
      "Editorial minimalist sports photography of a blue outdoor padel court at golden hour sunset, warm low sunlight casting long geometric shadows, crisp white court lines, generous central negative space",
  },
  {
    id: "cristal",
    label: "Cristal y red",
    prompt:
      "Abstract architectural close-up of padel court tempered glass panels and taut black net against a cobalt blue court surface, soft depth of field, clean minimalist composition with open negative space",
  },
  {
    id: "pelota",
    label: "Pelota en el aire",
    prompt:
      "Minimalist high-speed studio-like sports photography of a single bright yellow padel ball suspended mid-air with subtle motion trail against a deep cobalt blue court backdrop, plenty of empty negative space",
  },
  {
    id: "silueta",
    label: "Silueta en movimiento",
    prompt:
      "Artistic backlit silhouette of an anonymous padel player swinging in dynamic motion blur against blue court glass and dramatic rim light, completely unidentifiable dark silhouette, generous negative space",
  },
];

export function getAiBackgroundPrompt(style: AiBackgroundStyleId, format: "story" | "post"): string {
  const def = AI_BACKGROUND_STYLES.find((item) => item.id === style) ?? AI_BACKGROUND_STYLES[1]!;
  const aspect = format === "post" ? "4:5 portrait" : "9:16 vertical";
  return `${def.prompt}, no text, no letters, no numbers, no logos, no watermarks, no identifiable faces or people, ${aspect}`;
}

export function hasReachedDailyAiLimit(usedToday: number): boolean {
  return usedToday >= AI_DAILY_BACKGROUND_LIMIT;
}

export function remainingDailyAiGenerations(usedToday: number): number {
  return Math.max(0, AI_DAILY_BACKGROUND_LIMIT - usedToday);
}

export function utcDayStartIso(now = new Date()): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
}