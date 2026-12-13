/**
 * Nivel calculado (tipo ELO). La base de datos aplica esta misma fórmula al
 * confirmarse un partido (función rating_delta); aquí se usa para previsualizar.
 */
export const PROVISIONAL_MATCHES = 10;

export function ratingDelta(
  own: number,
  rival: number,
  won: boolean,
  gamesFor: number,
  gamesAgainst: number,
  ratedMatches: number,
): number {
  const k = ratedMatches < PROVISIONAL_MATCHES ? 0.3 : 0.15;
  const margin =
    1 + Math.min(0.5, Math.abs(gamesFor - gamesAgainst) / Math.max(gamesFor + gamesAgainst, 1));
  const expected = 1 / (1 + 10 ** (rival - own));
  return Math.round(k * margin * ((won ? 1 : 0) - expected) * 100) / 100;
}

export function formatLevel(value: number | string | null | undefined): string {
  return Number(value ?? 0).toFixed(2);
}

export function formatDelta(delta: number): string {
  return `${delta > 0 ? "+" : delta < 0 ? "−" : ""}${Math.abs(delta).toFixed(2)}`;
}
