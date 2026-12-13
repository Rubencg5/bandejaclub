import type { StoryCardData } from "./story-card";

export type StoryTemplateId =
  | "cristal"
  | "baldosas"
  | "ruta"
  | "poster"
  | "numeros"
  | "sets"
  | "pulso"
  | "oscura"
  | "aesthetic"
  | "pista";

export type StoryBgType = "editorial" | "app" | "ai";
export type StoryBackgroundMode = "gradient" | "photo" | "ai" | "transparent";
export type StoryFormat = "story" | "post";
export type StoryLang = "es" | "en";
export type StoryTextTone = "light" | "dark";

export type StoryMetricKey =
  | "sets"
  | "players"
  | "club"
  | "duration"
  | "avgHr"
  | "maxHr"
  | "calories"
  | "distance"
  | "avgSpeed"
  | "maxSpeed"
  | "hrStream"
  | "racket"
  | "note";

export interface StoryTemplateDef {
  id: StoryTemplateId;
  name: string;
  bgType: StoryBgType;
  supportsTransparent: boolean;
  requiredMetrics: StoryMetricKey[];
  optionalMetrics: StoryMetricKey[];
  missingHint: string;
}

export const STORY_TEMPLATES: StoryTemplateDef[] = [
  {
    id: "cristal",
    name: "Cristal",
    bgType: "editorial",
    supportsTransparent: true,
    requiredMetrics: ["sets"],
    optionalMetrics: ["club", "avgHr", "maxHr", "hrStream", "duration"],
    missingHint: "Necesita resultado por sets",
  },
  {
    id: "baldosas",
    name: "Baldosas",
    bgType: "editorial",
    supportsTransparent: true,
    requiredMetrics: ["sets"],
    optionalMetrics: ["duration", "avgHr", "calories", "distance", "avgSpeed", "maxSpeed"],
    missingHint: "Necesita resultado por sets",
  },
  {
    id: "ruta",
    name: "Ruta",
    bgType: "editorial",
    supportsTransparent: false,
    requiredMetrics: ["sets"],
    optionalMetrics: ["distance", "avgHr", "duration", "calories", "avgSpeed", "maxSpeed"],
    missingHint: "Necesita resultado por sets",
  },
  {
    id: "poster",
    name: "Póster",
    bgType: "editorial",
    supportsTransparent: false,
    requiredMetrics: ["sets"],
    optionalMetrics: ["duration", "avgHr", "calories", "distance", "racket", "club", "note"],
    missingHint: "Necesita resultado por sets",
  },
  {
    id: "numeros",
    name: "Solo números",
    bgType: "editorial",
    supportsTransparent: true,
    requiredMetrics: ["sets"],
    optionalMetrics: ["club", "duration", "calories", "avgHr", "distance", "maxSpeed"],
    missingHint: "Necesita resultado por sets",
  },
  {
    id: "sets",
    name: "Sets",
    bgType: "editorial",
    supportsTransparent: true,
    requiredMetrics: ["sets"],
    optionalMetrics: ["players", "club"],
    missingHint: "Necesita resultado por sets",
  },
  {
    id: "pulso",
    name: "Pulso",
    bgType: "editorial",
    supportsTransparent: false,
    requiredMetrics: ["avgHr", "hrStream"],
    optionalMetrics: ["maxHr", "calories", "duration"],
    missingHint: "Necesita curva de pulsaciones de Strava",
  },
  {
    id: "oscura",
    name: "Oscura",
    bgType: "editorial",
    supportsTransparent: false,
    requiredMetrics: ["sets"],
    optionalMetrics: ["club", "duration", "avgHr", "calories"],
    missingHint: "Necesita resultado por sets",
  },
  {
    id: "aesthetic",
    name: "Aesthetic",
    bgType: "ai",
    supportsTransparent: false,
    requiredMetrics: ["sets"],
    optionalMetrics: ["club", "duration", "avgHr", "calories", "distance"],
    missingHint: "Necesita resultado por sets",
  },
  {
    id: "pista",
    name: "Pista",
    bgType: "app",
    supportsTransparent: false,
    requiredMetrics: ["sets"],
    optionalMetrics: ["players", "club"],
    missingHint: "Necesita resultado por sets",
  },
];

export function getExportDimensions(format: StoryFormat): { width: number; height: number } {
  return format === "post" ? { width: 1080, height: 1350 } : { width: 1080, height: 1920 };
}

export function hasMetric(data: StoryCardData, key: StoryMetricKey): boolean {
  switch (key) {
    case "sets":
      return data.sets.length > 0;
    case "players":
      return data.teamA.filter(Boolean).length > 0 || data.teamB.filter(Boolean).length > 0;
    case "club":
      return Boolean(data.clubName?.trim() && data.clubName.trim() !== "Partido de pádel");
    case "duration":
      return data.durationMinutes > 0;
    case "avgHr":
      return Boolean(data.avgHr && data.avgHr > 0);
    case "maxHr":
      return Boolean(data.maxHr && data.maxHr > 0);
    case "calories":
      return Boolean(data.calories && data.calories > 0);
    case "distance":
      return Boolean(data.distanceMeters && data.distanceMeters > 0);
    case "avgSpeed":
      return Boolean(data.avgSpeedMps && data.avgSpeedMps > 0);
    case "maxSpeed":
      return Boolean(data.maxSpeedMps && data.maxSpeedMps > 0);
    case "hrStream":
      return Array.isArray(data.hrStream) && data.hrStream.length >= 2;
    case "racket":
      return Boolean(data.racketLabel?.trim());
    case "note":
      return Boolean(data.note?.trim());
  }
}

export function partitionTemplates(data: StoryCardData): {
  available: StoryTemplateDef[];
  hidden: Array<{ template: StoryTemplateDef; missing: StoryMetricKey[] }>;
} {
  const available: StoryTemplateDef[] = [];
  const hidden: Array<{ template: StoryTemplateDef; missing: StoryMetricKey[] }> = [];
  for (const tpl of STORY_TEMPLATES) {
    const missing = tpl.requiredMetrics.filter((m) => !hasMetric(data, m));
    if (missing.length === 0) available.push(tpl);
    else hidden.push({ template: tpl, missing });
  }
  return { available, hidden };
}

export const STORY_LABELS: Record<
  StoryLang,
  {
    win: string;
    match: string;
    draw: string;
    duration: string;
    hr: string;
    maxHr: string;
    calories: string;
    distance: string;
    avgSpeed: string;
    maxSpeed: string;
    racket: string;
    club: string;
    score: string;
    finalScore: string;
    games: string;
    sets: string;
    notes: string;
    hrAvgSuffix: string;
  }
> = {
  es: {
    win: "Victoria",
    match: "Partido",
    draw: "Empate",
    duration: "Duración",
    hr: "Pulsaciones",
    maxHr: "Máx",
    calories: "Calorías",
    distance: "Distancia",
    avgSpeed: "Vel. media",
    maxSpeed: "Vel. máx",
    racket: "Pala",
    club: "Club",
    score: "Resultado",
    finalScore: "RESULTADO FINAL",
    games: "Juegos",
    sets: "Sets",
    notes: "NOTAS",
    hrAvgSuffix: "bpm media",
  },
  en: {
    win: "Win",
    match: "Match",
    draw: "Draw",
    duration: "Duration",
    hr: "Heart rate",
    maxHr: "Max",
    calories: "Calories",
    distance: "Distance",
    avgSpeed: "Avg speed",
    maxSpeed: "Max speed",
    racket: "Racket",
    club: "Club",
    score: "Score",
    finalScore: "FINAL SCORE",
    games: "Games",
    sets: "Sets",
    notes: "NOTES",
    hrAvgSuffix: "bpm avg",
  },
};