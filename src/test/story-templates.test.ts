import { describe, expect, it, vi } from "vitest";
import { renderStoryTemplateToCanvas, type StoryCardData } from "@/lib/story-card";
import {
  getExportDimensions,
  hasMetric,
  partitionTemplates,
  STORY_TEMPLATES,
} from "@/lib/story-templates";

function makeMockCanvas() {
  const fillRectCalls: Array<{ fillStyle: string; w: number; h: number }> = [];
  const grad = () => ({ addColorStop: vi.fn() });
  const ctx = {
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    globalAlpha: 1,
    font: "",
    textAlign: "left",
    textBaseline: "alphabetic",
    lineJoin: "miter",
    lineCap: "butt",
    save: vi.fn(),
    restore: vi.fn(),
    createLinearGradient: vi.fn(grad),
    createRadialGradient: vi.fn(grad),
    clearRect: vi.fn(),
    fillRect: vi.fn((_x: number, _y: number, w: number, h: number) => {
      fillRectCalls.push({ fillStyle: String(ctx.fillStyle), w, h });
    }),
    strokeRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arc: vi.fn(),
    arcTo: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    fillText: vi.fn(),
    drawImage: vi.fn(),
    measureText: vi.fn(() => ({ width: 120 })),
  };
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ctx,
  } as unknown as HTMLCanvasElement;
  return { canvas, ctx, fillRectCalls };
}

const fullData: StoryCardData = {
  sets: [
    { a: 6, b: 4 },
    { a: 7, b: 5 },
  ],
  winnerTeam: "A",
  teamA: ["Jacobo", "Carlos"],
  teamB: ["Álvaro", "Luis"],
  clubName: "7Padel",
  clubMunicipality: "València",
  playedAt: "2026-12-03T18:00:00.000Z",
  durationMinutes: 84,
  highlightLabel: "Juegos ganados",
  highlightValue: "59%",
  avgHr: 142,
  maxHr: 171,
  calories: 612,
  distanceMeters: 4200,
  avgSpeedMps: 2.5,
  maxSpeedMps: 5.5556,
  hrStream: [118, 134, 151, 146, 162, 171, 155, 139, 148],
  racketLabel: "Bullpadel Vertex",
  note: "Remontamos en el segundo set.",
};

const minimalData: StoryCardData = {
  sets: [{ a: 6, b: 3 }],
  winnerTeam: "A",
  teamA: ["Jacobo"],
  teamB: ["Rival"],
  clubName: "",
  playedAt: "2026-12-03T18:00:00.000Z",
  durationMinutes: 0,
  highlightLabel: "Juegos",
  highlightValue: "67%",
};

describe("Catálogo editorial de plantillas de métricas", () => {
  it("define las 8 plantillas editoriales + Aesthetic + Pista y marca las 4 transparentes", () => {
    expect(STORY_TEMPLATES).toHaveLength(10);
    const transparentIds = STORY_TEMPLATES.filter((t) => t.supportsTransparent).map((t) => t.id);
    expect(transparentIds).toEqual(["cristal", "baldosas", "numeros", "sets"]);
    expect(STORY_TEMPLATES.find((t) => t.id === "aesthetic")?.bgType).toBe("ai");
    expect(STORY_TEMPLATES.find((t) => t.id === "pista")?.optionalMetrics).toEqual([
      "players",
      "club",
    ]);
  });

  it("exporta a 1080x1920 (historia) y 1080x1350 (post)", () => {
    expect(getExportDimensions("story")).toEqual({ width: 1080, height: 1920 });
    expect(getExportDimensions("post")).toEqual({ width: 1080, height: 1350 });
  });

  it("oculta Pulso cuando falta la curva real de pulsaciones o el pulso medio", () => {
    expect(hasMetric(fullData, "hrStream")).toBe(true);
    expect(hasMetric(minimalData, "hrStream")).toBe(false);

    const { available, hidden } = partitionTemplates(minimalData);
    expect(hidden.map((h) => h.template.id)).toContain("pulso");
    expect(available.some((t) => t.id === "cristal")).toBe(true);
  });

  it("renderiza cada plantilla con todas las métricas y omitiendo cada métrica opcional sin fallar", () => {
    for (const tpl of STORY_TEMPLATES) {
      for (const format of ["story", "post"] as const) {
        const { canvas, ctx } = makeMockCanvas();
        const res = renderStoryTemplateToCanvas(canvas, fullData, {
          template: tpl.id,
          format,
          lang: "es",
          backgroundMode: "gradient",
        });
        const expected = getExportDimensions(format);
        expect(res.width).toBe(expected.width);
        expect(res.height).toBe(expected.height);
        expect(ctx.fillText).toHaveBeenCalled();

        // Omit each optional metric one by one
        for (const metric of tpl.optionalMetrics) {
          const { canvas: c2 } = makeMockCanvas();
          const r2 = renderStoryTemplateToCanvas(c2, fullData, {
            template: tpl.id,
            format,
            lang: "es",
            visibleMetrics: { [metric]: false },
          });
          expect(r2.width).toBe(expected.width);
          expect(r2.height).toBe(expected.height);
        }

        // Render with minimal data (all optional metrics absent)
        const { canvas: minCanvas } = makeMockCanvas();
        const rMin = renderStoryTemplateToCanvas(minCanvas, minimalData, {
          template: tpl.id,
          format,
          lang: "en",
        });
        expect(rMin.width).toBe(expected.width);
        expect(rMin.height).toBe(expected.height);
      }
    }
  });

  it("conserva el canal alfa en PNG transparente para Cristal, Baldosas, Solo números y Sets", () => {
    for (const id of ["cristal", "baldosas", "numeros", "sets"] as const) {
      const { canvas, ctx, fillRectCalls } = makeMockCanvas();
      const res = renderStoryTemplateToCanvas(canvas, fullData, {
        template: id,
        format: "story",
        backgroundMode: "transparent",
      });
      expect(res.isTransparent).toBe(true);
      expect(ctx.clearRect).toHaveBeenCalledWith(0, 0, 1080, 1920);
      const fullCanvasFill = fillRectCalls.some((c) => c.w === 1080 && c.h === 1920);
      expect(fullCanvasFill).toBe(false);
    }
  });

  it("mantiene Pista solo con marcador, nombres y club (sin métricas de reloj)", () => {
    const { canvas, ctx } = makeMockCanvas();
    renderStoryTemplateToCanvas(canvas, fullData, { template: "pista", lang: "es" });
    const texts = ctx.fillText.mock.calls.map((c) => String(c[0]));
    expect(texts).toContain("6-4  7-5");
    expect(texts).toContain("7Padel");
    expect(texts.some((t) => t.includes("bpm") || t.includes("kcal"))).toBe(false);
  });
});