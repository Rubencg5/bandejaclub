/**
 * Apuestas con tokens de juego (sin dinero real) sobre partidos de torneo.
 * Reparto tipo bote: lo apostado se reparte entre quienes aciertan, en
 * proporción a su apuesta. La base de datos aplica esta misma cuenta al
 * certificar el resultado (certify_tournament_match); aquí solo se previsualiza.
 */
export const STARTING_TOKENS = 1000;

export type Team = "A" | "B";

/** Cuota de una pareja: por cada token apostado, cuántos vuelven si gana. */
export function odds(sidePool: number, otherPool: number): number | null {
  if (sidePool <= 0) return null;
  return (sidePool + otherPool) / sidePool;
}

/** Lo que cobra una apuesta ganadora; si nadie acertó, se devuelve lo apostado. */
export function payout(amount: number, totalPool: number, winningPool: number): number {
  if (winningPool <= 0) return amount;
  return Math.floor((amount * totalPool) / winningPool);
}

/** Cobro estimado si apuestas ahora `amount` a una pareja y gana. */
export function projectedPayout(amount: number, sidePool: number, otherPool: number): number {
  return payout(amount, sidePool + otherPool + amount, sidePool + amount);
}

export function formatOdds(value: number | null): string {
  return value === null ? "—" : `x${value.toFixed(2)}`;
}

/** Por qué alguien no puede apostar en un partido; null si puede. */
export function betBlockReason(input: {
  isHost: boolean;
  isPlayer: boolean;
  hasBet: boolean;
  status: string;
  scheduledAt: string;
  now: number;
}): string | null {
  if (input.status !== "scheduled" || input.now >= new Date(input.scheduledAt).getTime())
    return "Apuestas cerradas";
  if (input.isHost) return "El anfitrión no apuesta en su torneo";
  if (input.isPlayer) return "No puedes apostar en un partido que juegas";
  if (input.hasBet) return "Ya has apostado en este partido";
  return null;
}
