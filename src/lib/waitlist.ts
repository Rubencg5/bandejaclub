import { z } from "zod";

export const WAITLIST_LEVELS = [
  "Iniciación",
  "Básico",
  "Intermedio",
  "Intermedio-alto",
  "Avanzado",
] as const;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional()
    .transform((v) => v ?? null);

/** Valida y normaliza una inscripción en la lista de espera (email en minúsculas). */
export const waitlistSchema = z.object({
  nombre: z.string().trim().min(1, "Dinos cómo te llamas.").max(80, "El nombre es demasiado largo."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(160, "El email es demasiado largo.")
    .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Revisa el email, parece que falta algo."),
  nivel: optionalText(40).refine(
    (v) => v === null || (WAITLIST_LEVELS as readonly string[]).includes(v),
    "Elige un nivel de la lista.",
  ),
  ciudad: optionalText(80),
});

export type WaitlistEntry = z.infer<typeof waitlistSchema>;
