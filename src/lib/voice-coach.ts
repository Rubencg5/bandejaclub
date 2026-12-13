// Reglas del entrenador de voz: la landing ofrece una prueba corta que lleva al
// registro; el entrenador completo es solo para quien tiene cuenta.

/** ID público del agente de voz «Coach Bandeja Club» de ElevenLabs (no es secreto). */
export const COACH_AGENT_ID: string =
  (import.meta.env["VITE_ELEVENLABS_AGENT_ID"] as string | undefined) ||
  "agent_8201m9qkjpjbf68sz18kwy8znq8f";

/** Duración máxima de la prueba en la landing. */
export const DEMO_SECONDS = 60;

export type CoachMode = "demo" | "full";

export interface CoachPlayer {
  name: string;
  level: number;
  side: "drive" | "reves";
  club: string | null;
}

/** Sin cuenta solo hay prueba; con cuenta, entrenador completo. */
export function coachModeFor(signedIn: boolean): CoachMode {
  return signedIn ? "full" : "demo";
}

/** Segundos de conversación permitidos; null = sin límite. */
export function coachLimitSeconds(mode: CoachMode): number | null {
  return mode === "demo" ? DEMO_SECONDS : null;
}

/** Contexto que recibe el agente al conectar. */
export function coachContext(mode: CoachMode, player?: CoachPlayer | null): string {
  if (mode === "demo") {
    return [
      "CONTEXTO: hablas con un visitante de la web de Bandeja que todavía NO tiene cuenta.",
      `Esto es una prueba de ${DEMO_SECONDS} segundos.`,
      "Da un único consejo breve y útil (2 o 3 frases) sobre lo que pregunte.",
      "Después, en cada respuesta, invítale a crear su cuenta gratis en Bandeja o a apuntarse a la lista de espera con los botones que tiene en pantalla.",
      "Explícale que el entrenador completo (planes de entrenamiento, seguimiento de sus partidos y sesiones sin límite) solo está disponible una vez registrado.",
      "No des planes largos ni análisis detallados en esta prueba: remite al registro.",
    ].join(" ");
  }
  const lines = [
    "CONTEXTO: hablas con un jugador registrado en Bandeja. Tiene acceso al entrenador completo: puedes dar planes de varias semanas, análisis técnico y táctico detallado y seguimiento, sin remitirle al registro.",
  ];
  if (player) {
    lines.push(
      `Se llama ${player.name}, nivel ${player.level.toFixed(1)}, juega en el lado de ${
        player.side === "reves" ? "revés" : "drive"
      }${player.club ? ` y su club habitual es ${player.club}` : ""}.`,
    );
  }
  return lines.join(" ");
}
