import { describe, expect, it } from "vitest";
import { filterAndSortClubs, formatClubWithMunicipality, type ClubOption } from "@/lib/clubs";
import { computeRacketStats } from "@/lib/rackets";
import {
  classifyStravaError,
  deduplicateWorkouts,
  findMatchWithinWindow,
  isPadelActivity,
  metersPerSecondToKmh,
  metersToKilometers,
} from "@/lib/workouts";

describe("Filtro de solo pádel (Strava)", () => {
  it("acepta únicamente actividades de tipo Padel", () => {
    expect(isPadelActivity("Padel", "Workout")).toBe(true);
    expect(isPadelActivity("padel", null)).toBe(true);
    expect(isPadelActivity(null, "Padel")).toBe(true);
    expect(isPadelActivity("Tennis", "Tennis")).toBe(false);
    expect(isPadelActivity("Run", "Run")).toBe(false);
    expect(isPadelActivity("Pickleball", "Workout")).toBe(false);
  });
});

describe("Conversión de métricas de Strava", () => {
  it("convierte metros y metros por segundo a km y km/h con un decimal", () => {
    expect(metersToKilometers(1250)).toBe(1.3);
    expect(metersPerSecondToKmh(2.5)).toBe(9);
    expect(metersPerSecondToKmh(5.5556)).toBe(20);
  });
});

describe("Errores de conexión con Strava", () => {
  it("distingue el límite de un atleta de un permiso insuficiente", () => {
    expect(classifyStravaError(403, "Limit of 1 athletes exceeded")).toBe("athlete_limit");
    expect(classifyStravaError(403, "Authorization Error")).toBe("permission");
  });
});

describe("Deduplicación y ventana de partidos para relojes", () => {
  it("evita duplicados por origen e id externo", () => {
    const existing = [{ source: "strava" as const, external_id: "101" }];
    const incoming = [
      { source: "strava" as const, external_id: "101" },
      { source: "strava" as const, external_id: "102" },
      { source: "strava" as const, external_id: "102" },
    ];
    const result = deduplicateWorkouts(existing, incoming);
    expect(result).toHaveLength(1);
    expect(result[0]?.external_id).toBe("102");
  });

  it("empareja un partido dentro de ±2 horas", () => {
    const matches = [
      { id: "m1", played_at: "2026-12-03T18:00:00.000Z" },
      { id: "m2", played_at: "2026-12-03T10:00:00.000Z" },
    ];
    expect(findMatchWithinWindow(matches, "2026-12-03T19:15:00.000Z", 2)?.id).toBe("m1");
    expect(findMatchWithinWindow(matches, "2026-12-03T22:30:00.000Z", 2)).toBeNull();
  });
});

describe("Estadísticas por pala", () => {
  it("cuenta solo partidos confirmados y avisa con menos de 5 partidos", () => {
    const makeMatch = (
      id: string,
      status: "confirmed" | "pending",
      winner: "A" | "B",
      racketId: string,
      racketLabel: string,
    ) => ({
      played_at: `2026-12-0${id}T18:00:00.000Z`,
      sets: winner === "A" ? [{ a: 6, b: 3 }, { a: 6, b: 4 }] : [{ a: 4, b: 6 }, { a: 3, b: 6 }],
      winner_team: winner,
      confirmation_status: status,
      user_racket_id: racketId,
      racket_label: racketLabel,
      match_players: [
        { id: "p1", match_id: id, user_id: "u1", guest_name: null, team: "A" as const, side: "drive" as const },
      ],
    });

    const stats = computeRacketStats(
      [
        makeMatch("1", "confirmed", "A", "r1", "Bullpadel Vertex 04"),
        makeMatch("2", "confirmed", "A", "r1", "Bullpadel Vertex 04"),
        makeMatch("3", "pending", "B", "r1", "Bullpadel Vertex 04"),
      ],
      "u1",
    );
    expect(stats).toHaveLength(1);
    expect(stats[0]?.matches).toBe(2);
    expect(stats[0]?.winRate).toBe(100);
    expect(stats[0]?.streak).toBe(2);
    expect(stats[0]?.lowSample).toBe(true);
  });
});

describe("Búsqueda de clubes de Valencia", () => {
  const sample: ClubOption[] = [
    { id: "c1", name: "7Padel", municipality: "València", city: "València", status: "approved" },
    { id: "c2", name: "Picanya Padel", municipality: "Picanya", city: "Picanya", status: "approved" },
    { id: "c3", name: "Pádel Camp Turia", municipality: "La Pobla de Vallbona", city: "La Pobla de Vallbona", status: "approved" },
  ];

  it("busca por nombre y municipio ignorando tildes y prioriza recientes", () => {
    const byMuni = filterAndSortClubs(sample, "pobla");
    expect(byMuni.map((c) => c.id)).toEqual(["c3"]);

    const ordered = filterAndSortClubs(sample, "", ["c2"]);
    expect(ordered[0]?.id).toBe("c2");
  });

  it("formatea club con municipio sin duplicarlo", () => {
    expect(formatClubWithMunicipality("7Padel", "València")).toBe("7Padel (València)");
    expect(formatClubWithMunicipality("Picanya Padel", "Picanya")).toBe("Picanya Padel");
  });
});