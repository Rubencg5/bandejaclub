import { useCallback, useEffect, useRef, useState } from "react";
import {
  COACH_AGENT_ID,
  coachContext,
  coachLimitSeconds,
  type CoachMode,
  type CoachPlayer,
} from "@/lib/voice-coach";

export const COACH_IDLE = "Pulsa y habla. Necesita permiso para usar el micrófono.";

export type CoachState = "off" | "loading" | "on";
type CoachSession = {
  endSession: () => Promise<void>;
  sendContextualUpdate: (text: string) => void;
};

export function useVoiceCoach(mode: CoachMode, player?: CoachPlayer | null) {
  const [state, setState] = useState<CoachState>("off");
  const [status, setStatus] = useState(COACH_IDLE);
  /** La prueba ya se ha usado (al menos se inició una conversación). */
  const [tried, setTried] = useState(false);
  const session = useRef<CoachSession | null>(null);
  const starting = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const timedOut = useRef(false);
  const context = coachContext(mode, player);
  const contextRef = useRef(context);
  contextRef.current = context;

  const clearTimer = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  useEffect(
    () => () => {
      clearTimer();
      void session.current?.endSession();
      session.current = null;
    },
    [],
  );

  const toggle = useCallback(async () => {
    if (session.current) {
      await session.current.endSession();
      return;
    }
    if (starting.current) return;
    starting.current = true;
    timedOut.current = false;
    setState("loading");
    setStatus("Conectando con tu entrenador…");
    try {
      await navigator.mediaDevices.getUserMedia({ audio: true });
      // SDK solo de navegador: se carga al pulsar, nunca durante SSR.
      const { Conversation } = await import("@elevenlabs/client");
      const conv = await Conversation.startSession({
        agentId: COACH_AGENT_ID,
        // WebSocket: el camino WebRTC del SDK falla al remuestrear el micro y corta la sesión.
        connectionType: "websocket",
        onConnect: () => {
          setState("on");
          setTried(true);
          setStatus("Te escucho. Cuéntame qué quieres mejorar.");
        },
        onDisconnect: (details) => {
          clearTimer();
          session.current = null;
          setState("off");
          setStatus(
            details.reason === "error"
              ? "Se ha cortado la conexión. Pulsa para volver a intentarlo."
              : timedOut.current
              ? "Fin de la prueba. Crea tu cuenta para seguir hablando con tu entrenador."
              : mode === "demo"
                ? "Conversación terminada. Con tu cuenta tienes el entrenador completo."
                : "Conversación terminada. Pulsa para volver a hablar.",
          );
        },
        onModeChange: ({ mode: m }) => {
          setState("on");
          setStatus(m === "speaking" ? "Tu entrenador está hablando…" : "Te escucho…");
        },
        onError: (message) => {
          console.error("Entrenador de voz:", message);
          setState(session.current ? "on" : "off");
          setStatus("Ha habido un problema con la conexión. Prueba otra vez.");
        },
      });
      session.current = conv;
      try {
        conv.sendContextualUpdate(contextRef.current);
      } catch (err) {
        console.error("Entrenador de voz (contexto):", err);
      }
      const limit = coachLimitSeconds(mode);
      if (limit !== null) {
        timer.current = setTimeout(() => {
          timedOut.current = true;
          void session.current?.endSession();
        }, limit * 1000);
      }
    } catch (err) {
      console.error(err);
      session.current = null;
      const name = err instanceof Error ? err.name : "";
      setState("off");
      setStatus(
        name === "NotAllowedError" || name === "SecurityError"
          ? "Necesito permiso para usar el micrófono. Actívalo en tu navegador y vuelve a pulsar."
          : "No he podido conectar con el entrenador. Prueba otra vez en un momento.",
      );
    } finally {
      starting.current = false;
    }
  }, [mode]);

  return { state, status, tried, toggle };
}
