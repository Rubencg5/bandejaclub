import { describe, expect, it } from "vitest";
import { waitlistSchema } from "@/lib/waitlist";

describe("lista de espera", () => {
  it("normaliza el email a minúsculas y deja vacíos los campos opcionales", () => {
    const r = waitlistSchema.parse({ nombre: " Álex ", email: " Alex@Mail.COM ", nivel: "", ciudad: "" });
    expect(r).toEqual({ nombre: "Álex", email: "alex@mail.com", nivel: null, ciudad: null });
  });

  it("rechaza inscripciones sin nombre o con email inválido", () => {
    expect(waitlistSchema.safeParse({ nombre: "", email: "a@b.es" }).success).toBe(false);
    expect(waitlistSchema.safeParse({ nombre: "Álex", email: "alex@mail" }).success).toBe(false);
  });

  it("solo acepta niveles de la lista", () => {
    expect(waitlistSchema.safeParse({ nombre: "Á", email: "a@b.es", nivel: "Pro" }).success).toBe(false);
    expect(waitlistSchema.parse({ nombre: "Á", email: "a@b.es", nivel: "Avanzado" }).nivel).toBe("Avanzado");
  });
});
