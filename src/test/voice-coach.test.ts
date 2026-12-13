import { describe, expect, it } from "vitest";
import { coachContext, coachLimitSeconds, coachModeFor, DEMO_SECONDS } from "@/lib/voice-coach";

describe("entrenador de voz", () => {
  it("sin cuenta solo hay una prueba con límite; con cuenta, entrenador completo sin límite", () => {
    expect(coachModeFor(false)).toBe("demo");
    expect(coachLimitSeconds("demo")).toBe(DEMO_SECONDS);
    expect(coachModeFor(true)).toBe("full");
    expect(coachLimitSeconds("full")).toBeNull();
  });

  it("en la landing el agente remite a crear cuenta o a la lista de espera", () => {
    const ctx = coachContext("demo");
    expect(ctx).toMatch(/crear su cuenta/);
    expect(ctx).toMatch(/lista de espera/);
    expect(ctx).toMatch(/solo está disponible una vez registrado/);
  });

  it("al jugador registrado no se le remite al registro y se le trata por su perfil", () => {
    const ctx = coachContext("full", { name: "Jacobo", level: 3.5, side: "reves", club: null });
    expect(ctx).toMatch(/Jacobo, nivel 3\.5, juega en el lado de revés/);
    expect(ctx).not.toMatch(/lista de espera/);
  });
});
