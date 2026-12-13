import type { PadelSet } from "./padel";
import { metersPerSecondToKmh, metersToKilometers } from "./workouts";
import {
  getExportDimensions,
  STORY_LABELS,
  STORY_TEMPLATES,
  type StoryBackgroundMode,
  type StoryFormat,
  type StoryLang,
  type StoryMetricKey,
  type StoryTemplateId,
  type StoryTextTone,
} from "./story-templates";

export interface StoryCardData {
  sets: PadelSet[];
  winnerTeam: "A" | "B" | "draw";
  teamA: string[];
  teamB: string[];
  clubName: string;
  clubMunicipality?: string | null;
  playedAt: string;
  durationMinutes: number;
  highlightLabel: string;
  highlightValue: string;
  side?: "drive" | "reves" | null;
  avgHr?: number | null;
  maxHr?: number | null;
  calories?: number | null;
  distanceMeters?: number | null;
  avgSpeedMps?: number | null;
  maxSpeedMps?: number | null;
  hrStream?: number[] | null;
  racketLabel?: string | null;
  note?: string | null;
}

export interface StoryRenderOptions {
  template?: StoryTemplateId;
  format?: StoryFormat;
  lang?: StoryLang;
  textTone?: StoryTextTone;
  backgroundMode?: StoryBackgroundMode;
  visibleMetrics?: Partial<Record<StoryMetricKey, boolean>>;
  aiBackgroundImage?: HTMLImageElement | null;
  photoBackgroundImage?: HTMLImageElement | null;
}

const FONT = '"Outfit", sans-serif';
const WHITE = "#FFFFFF";
const YELLOW = "#E8E23A";
const COURT_BLUE = "#1F4FD8";

function isVisible(opts: StoryRenderOptions, key: StoryMetricKey): boolean {
  return opts.visibleMetrics?.[key] !== false;
}

function fmtNum(value: number, lang: StoryLang): string {
  return new Intl.NumberFormat(lang === "es" ? "es-ES" : "en-US", {
    maximumFractionDigits: 1,
  }).format(value);
}

function fmtDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return `${h}h ${String(m).padStart(2, "0")}`;
}

function fmtDate(iso: string, lang: StoryLang): string {
  try {
    return new Date(iso).toLocaleDateString(lang === "es" ? "es-ES" : "en-US", {
      weekday: "short",
      day: "numeric",
      month: "short",
    });
  } catch {
    return "";
  }
}

function totalGames(sets: PadelSet[]): { a: number; b: number } {
  return sets.reduce((acc, s) => ({ a: acc.a + s.a, b: acc.b + s.b }), { a: 0, b: 0 });
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawGlassPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius = 44,
  dark = false,
) {
  ctx.save();
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.fillStyle = dark ? "rgba(10, 14, 24, 0.72)" : "rgba(255, 255, 255, 0.14)";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = dark ? "rgba(255, 255, 255, 0.45)" : "rgba(255, 255, 255, 0.48)";
  ctx.stroke();
  ctx.restore();
}

function drawMetricWithSup(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  value: string,
  unit: string | null,
  valueSize: number,
  weight: 500 | 600 = 500,
  color = WHITE,
) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.font = `${weight} ${valueSize}px ${FONT}`;
  ctx.fillText(value, x, y);
  if (unit) {
    const w = ctx.measureText(value).width;
    const unitSize = Math.max(20, Math.round(valueSize * 0.32));
    ctx.font = `300 ${unitSize}px ${FONT}`;
    ctx.fillStyle = color === WHITE ? "rgba(255,255,255,0.82)" : color;
    ctx.fillText(unit, x + w + Math.round(valueSize * 0.08), y - Math.round(valueSize * 0.44));
  }
  ctx.restore();
}

function drawRealCurve(
  ctx: CanvasRenderingContext2D,
  values: number[],
  x: number,
  y: number,
  w: number,
  h: number,
  stroke = WHITE,
  lineWidth = 4,
) {
  if (values.length < 2) return;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(1, max - min);
  ctx.save();
  ctx.beginPath();
  values.forEach((v, i) => {
    const px = x + (i / (values.length - 1)) * w;
    const py = y + h - ((v - min) / span) * h;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.stroke();
  ctx.restore();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  width: number,
  height: number,
) {
  const scale = Math.max(width / img.width, height / img.height);
  const dw = img.width * scale;
  const dh = img.height * scale;
  ctx.drawImage(img, (width - dw) / 2, (height - dh) / 2, dw, dh);
  const veil = ctx.createLinearGradient(0, 0, 0, height);
  veil.addColorStop(0, "rgba(8, 16, 36, 0.32)");
  veil.addColorStop(0.5, "rgba(8, 16, 36, 0.42)");
  veil.addColorStop(1, "rgba(8, 16, 36, 0.62)");
  ctx.fillStyle = veil;
  ctx.fillRect(0, 0, width, height);
}

function drawEditorialGradient(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  dark = false,
) {
  const grad = ctx.createLinearGradient(0, 0, width, height);
  if (dark) {
    grad.addColorStop(0, "#0A1738");
    grad.addColorStop(0.55, "#102352");
    grad.addColorStop(1, "#071026");
  } else {
    grad.addColorStop(0, "#4B75A6");
    grad.addColorStop(0.45, "#2C4D7E");
    grad.addColorStop(1, "#13264D");
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Soft atmospheric light glow
  const glow = ctx.createRadialGradient(
    width * 0.25,
    height * 0.35,
    40,
    width * 0.25,
    height * 0.35,
    width * 0.75,
  );
  glow.addColorStop(0, "rgba(125, 178, 255, 0.22)");
  glow.addColorStop(1, "rgba(125, 178, 255, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Subtle deterministic grain dots
  ctx.save();
  ctx.fillStyle = "rgba(255, 255, 255, 0.035)";
  for (let i = 0; i < 420; i++) {
    const gx = (i * 2654435761) % width;
    const gy = (i * 40503) % height;
    ctx.fillRect(gx, gy, 3, 3);
  }
  ctx.restore();
}

export function renderStoryTemplateToCanvas(
  canvas: HTMLCanvasElement,
  data: StoryCardData,
  options: StoryRenderOptions = {},
): { width: number; height: number; isTransparent: boolean } {
  const template = options.template ?? "cristal";
  const format = options.format ?? "story";
  const lang = options.lang ?? "es";
  const def = STORY_TEMPLATES.find((t) => t.id === template) ?? STORY_TEMPLATES[0]!;
  const { width, height } = getExportDimensions(format);
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas no disponible");

  ctx.clearRect(0, 0, width, height);

  const requestedBg =
    options.backgroundMode ?? (def.bgType === "ai" ? "ai" : "gradient");
  const isTransparent = requestedBg === "transparent" && def.supportsTransparent;

  const labels = STORY_LABELS[lang];
  const sets = data.sets.length > 0 ? data.sets : [{ a: 6, b: 4 }];
  const scoreText = sets.map((s) => `${s.a}-${s.b}`).join("  ");
  const resultLabel =
    data.winnerTeam === "A" ? labels.win : data.winnerTeam === "B" ? labels.match : labels.draw;
  const club =
    isVisible(options, "club") && data.clubName?.trim() && data.clubName.trim() !== "Partido de pádel"
      ? data.clubName.trim()
      : null;
  const duration = isVisible(options, "duration") && data.durationMinutes > 0 ? fmtDuration(data.durationMinutes) : null;
  const avgHr = isVisible(options, "avgHr") && data.avgHr && data.avgHr > 0 ? data.avgHr : null;
  const maxHr = isVisible(options, "maxHr") && data.maxHr && data.maxHr > 0 ? data.maxHr : null;
  const calories = isVisible(options, "calories") && data.calories && data.calories > 0 ? data.calories : null;
  const distance =
    isVisible(options, "distance") && data.distanceMeters && data.distanceMeters > 0
      ? fmtNum(metersToKilometers(data.distanceMeters), lang)
      : null;
  const avgSpeed =
    isVisible(options, "avgSpeed") && data.avgSpeedMps && data.avgSpeedMps > 0
      ? fmtNum(metersPerSecondToKmh(data.avgSpeedMps), lang)
      : null;
  const maxSpeed =
    isVisible(options, "maxSpeed") && data.maxSpeedMps && data.maxSpeedMps > 0
      ? fmtNum(metersPerSecondToKmh(data.maxSpeedMps), lang)
      : null;
  const hrStream =
    isVisible(options, "hrStream") && Array.isArray(data.hrStream) && data.hrStream.length >= 2
      ? data.hrStream
      : null;
  const racket = isVisible(options, "racket") && data.racketLabel?.trim() ? data.racketLabel.trim() : null;
  const note = isVisible(options, "note") && data.note?.trim() ? data.note.trim() : null;
  const games = totalGames(sets);

  // Background layer
  if (!isTransparent) {
    if (template === "pista") {
      ctx.fillStyle = COURT_BLUE;
      ctx.fillRect(0, 0, width, height);
      ctx.strokeStyle = WHITE;
      ctx.globalAlpha = 0.25;
      ctx.lineWidth = 4;
      ctx.strokeRect(72, 96, width - 144, height - 192);
      ctx.beginPath();
      ctx.moveTo(72, height / 2);
      ctx.lineTo(width - 72, height / 2);
      ctx.moveTo(width / 2, 96);
      ctx.lineTo(width / 2, height - 96);
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (requestedBg === "photo" && options.photoBackgroundImage) {
      drawCoverImage(ctx, options.photoBackgroundImage, width, height);
    } else if (requestedBg === "ai" && options.aiBackgroundImage) {
      drawCoverImage(ctx, options.aiBackgroundImage, width, height);
    } else {
      const darkBg = template === "ruta" || template === "sets" || template === "oscura";
      drawEditorialGradient(ctx, width, height, darkBg);
    }
  }

  const pad = 84;
  const contentW = width - pad * 2;
  const midY = height / 2;

  // 1. CRISTAL
  if (template === "cristal") {
    const panelH = hrStream ? 960 : 620;
    const py = Math.round((height - panelH) / 2);
    drawGlassPanel(ctx, pad, py, contentW, panelH, 52, false);

    let cy = py + 110;
    if (club) {
      ctx.font = `300 34px ${FONT}`;
      ctx.fillStyle = "rgba(255,255,255,0.82)";
      ctx.fillText(club, pad + 64, cy);
      cy += 64;
    }
    ctx.font = `300 28px ${FONT}`;
    ctx.fillStyle = "rgba(255,255,255,0.68)";
    ctx.fillText(labels.score, pad + 64, cy);
    ctx.textAlign = "right";
    ctx.fillStyle = YELLOW;
    ctx.fillText(resultLabel, pad + contentW - 64, cy);
    ctx.textAlign = "left";
    cy += 108;

    ctx.font = `600 104px ${FONT}`;
    ctx.fillStyle = WHITE;
    ctx.fillText(scoreText, pad + 64, cy);
    cy += 72;

    if (avgHr) {
      ctx.font = `300 28px ${FONT}`;
      ctx.fillStyle = "rgba(255,255,255,0.72)";
      ctx.fillText(labels.hr, pad + 64, cy);
      if (maxHr) {
        ctx.textAlign = "right";
        ctx.fillText(`${labels.maxHr}: ${maxHr}`, pad + contentW - 64, cy);
        ctx.textAlign = "left";
      }
      cy += 96;
      drawMetricWithSup(ctx, pad + 64, cy, String(avgHr), "bpm", 86, 500);
      cy += 48;
    }
    if (hrStream) {
      drawRealCurve(ctx, hrStream, pad + 64, cy, contentW - 128, 210, WHITE, 5);
    }
  }

  // 2. BALDOSAS
  else if (template === "baldosas") {
    const tiles: Array<{ label: string; value: string; unit: string | null }> = [];
    if (duration) tiles.push({ label: labels.duration, value: duration, unit: null });
    if (avgHr) tiles.push({ label: labels.hr, value: String(avgHr), unit: "bpm" });
    if (calories) tiles.push({ label: labels.calories, value: String(calories), unit: "kcal" });
    tiles.push({ label: labels.games, value: `${games.a}-${games.b}`, unit: null });
    if (tiles.length < 4 && distance) tiles.push({ label: labels.distance, value: distance, unit: "km" });
    if (tiles.length < 4 && maxSpeed) tiles.push({ label: labels.maxSpeed, value: maxSpeed, unit: "km/h" });

    const gap = 36;
    const cols = tiles.length === 1 ? 1 : 2;
    const rows = Math.ceil(tiles.length / cols);
    const tileW = (contentW - gap * (cols - 1)) / cols;
    const tileH = 340;
    const totalH = rows * tileH + (rows - 1) * gap;
    const startY = Math.round((height - totalH) / 2);

    tiles.slice(0, 4).forEach((tile, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const tx = pad + col * (tileW + gap);
      const ty = startY + row * (tileH + gap);
      drawGlassPanel(ctx, tx, ty, tileW, tileH, 48, idx === 3);

      ctx.font = `300 32px ${FONT}`;
      ctx.fillStyle = "rgba(255,255,255,0.78)";
      ctx.fillText(tile.label, tx + 44, ty + 84);
      drawMetricWithSup(ctx, tx + 44, ty + 230, tile.value, tile.unit, 88, 500);
    });
  }

  // 3. RUTA
  else if (template === "ruta") {
    const courtW = 460;
    const courtH = 680;
    const cx = Math.round((width - courtW) / 2);
    const cy = Math.round(height * 0.16);

    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.45)";
    ctx.lineWidth = 3;
    ctx.strokeRect(cx, cy, courtW, courtH);
    ctx.beginPath();
    ctx.moveTo(cx, cy + courtH / 2);
    ctx.lineTo(cx + courtW, cy + courtH / 2);
    ctx.moveTo(cx + courtW / 2, cy + courtH * 0.22);
    ctx.lineTo(cx + courtW / 2, cy + courtH * 0.78);
    ctx.moveTo(cx, cy + courtH * 0.22);
    ctx.lineTo(cx + courtW, cy + courtH * 0.22);
    ctx.moveTo(cx, cy + courtH * 0.78);
    ctx.lineTo(cx + courtW, cy + courtH * 0.78);
    ctx.stroke();

    // Yellow trace anchored to set progression
    ctx.beginPath();
    const pts = sets.map((s, i) => ({
      x: cx + 48 + ((s.a * 41 + i * 97) % (courtW - 96)),
      y: cy + courtH - 60 - ((i + 1) / (sets.length + 1)) * (courtH - 120),
    }));
    ctx.moveTo(cx + 42, cy + courtH - 42);
    pts.forEach((p) => ctx.lineTo(p.x, p.y));
    ctx.lineTo(cx + courtW - 42, cy + 42);
    ctx.strokeStyle = YELLOW;
    ctx.lineWidth = 7;
    ctx.lineJoin = "round";
    ctx.stroke();
    ctx.fillStyle = YELLOW;
    ctx.fillRect(cx + 32, cy + courtH - 52, 20, 20);
    ctx.fillRect(cx + courtW - 52, cy + 32, 20, 20);
    ctx.restore();

    const bottomItems: Array<{ label: string; value: string; unit: string | null }> = [];
    if (distance) bottomItems.push({ label: labels.distance, value: distance, unit: "km" });
    if (avgHr) bottomItems.push({ label: labels.hr, value: String(avgHr), unit: "bpm" });
    if (duration) bottomItems.push({ label: labels.duration, value: duration, unit: null });
    if (calories) bottomItems.push({ label: labels.calories, value: String(calories), unit: "kcal" });
    if (bottomItems.length < 4 && maxSpeed) bottomItems.push({ label: labels.maxSpeed, value: maxSpeed, unit: "km/h" });
    if (bottomItems.length === 0) bottomItems.push({ label: labels.score, value: scoreText, unit: null });

    const row = bottomItems.slice(0, 4);
    const colW = contentW / row.length;
    const by = height - 220;
    row.forEach((item, i) => {
      const ix = pad + i * colW;
      ctx.font = `300 24px ${FONT}`;
      ctx.fillStyle = YELLOW;
      ctx.fillText(item.label.toUpperCase(), ix, by);
      drawMetricWithSup(ctx, ix, by + 68, item.value, item.unit, 56, 500);
    });
  }

  // 4. PÓSTER
  else if (template === "poster") {
    ctx.font = `300 28px ${FONT}`;
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.fillText("bandeja", pad, 120);
    ctx.textAlign = "right";
    ctx.fillText(fmtDate(data.playedAt, lang), width - pad, 120);
    ctx.textAlign = "left";

    const gridItems: Array<{ label: string; value: string; unit: string | null }> = [
      { label: labels.score.toUpperCase(), value: scoreText, unit: null },
    ];
    if (duration) gridItems.push({ label: labels.duration.toUpperCase(), value: duration, unit: null });
    if (avgHr) gridItems.push({ label: labels.hr.toUpperCase(), value: String(avgHr), unit: "bpm" });
    if (calories) gridItems.push({ label: labels.calories.toUpperCase(), value: String(calories), unit: "kcal" });
    if (distance) gridItems.push({ label: labels.distance.toUpperCase(), value: distance, unit: "km" });

    gridItems.slice(0, 4).forEach((item, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const gx = pad + col * 340;
      const gy = 300 + row * 210;
      ctx.font = `300 24px ${FONT}`;
      ctx.fillStyle = "rgba(255,255,255,0.72)";
      ctx.fillText(item.label, gx, gy);
      drawMetricWithSup(ctx, gx, gy + 74, item.value, item.unit, 64, 500);
    });

    // Minimalist line drawing on top-right
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.75)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(width - pad - 150, 300);
    ctx.lineTo(width - pad - 40, 270);
    ctx.lineTo(width - pad, 390);
    ctx.lineTo(width - pad - 80, 460);
    ctx.lineTo(width - pad - 160, 410);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    const metaY = height - (note ? 360 : 210);
    const metaCols: Array<{ label: string; value: string }> = [];
    if (racket) metaCols.push({ label: labels.racket, value: racket });
    if (club) metaCols.push({ label: labels.club, value: club });
    metaCols.push({ label: labels.sets, value: `${sets.filter((s) => s.a > s.b).length}-${sets.filter((s) => s.b > s.a).length}` });

    const mw = contentW / metaCols.length;
    metaCols.forEach((m, i) => {
      const mx = pad + i * mw;
      ctx.font = `300 24px ${FONT}`;
      ctx.fillStyle = "rgba(255,255,255,0.68)";
      ctx.fillText(m.label, mx, metaY);
      ctx.font = `500 36px ${FONT}`;
      ctx.fillStyle = WHITE;
      ctx.fillText(m.value.slice(0, 22), mx, metaY + 50);
    });

    if (note) {
      ctx.font = `400 24px ${FONT}`;
      ctx.fillStyle = "rgba(255,255,255,0.72)";
      ctx.fillText(labels.notes, pad, height - 200);
      ctx.font = `300 32px ${FONT}`;
      ctx.fillStyle = WHITE;
      ctx.fillText(note.slice(0, 68), pad, height - 150);
    }
  }

  // 5. SOLO NÚMEROS
  else if (template === "numeros") {
    let topY = 180;
    if (club) {
      ctx.font = `400 34px ${FONT}`;
      ctx.fillStyle = "rgba(255,255,255,0.86)";
      ctx.fillText(club, pad, topY);
      topY += 44;
    }
    ctx.font = `300 28px ${FONT}`;
    ctx.fillStyle = "rgba(255,255,255,0.68)";
    ctx.fillText(fmtDate(data.playedAt, lang), pad, topY);

    const blocks: Array<{ label: string; value: string; unit: string | null }> = [
      { label: labels.score.toUpperCase(), value: scoreText, unit: null },
    ];
    if (duration) blocks.push({ label: labels.duration.toUpperCase(), value: duration, unit: null });
    if (calories) blocks.push({ label: labels.calories.toUpperCase(), value: String(calories), unit: "kcal" });
    else if (avgHr) blocks.push({ label: labels.hr.toUpperCase(), value: String(avgHr), unit: "bpm" });
    else if (distance) blocks.push({ label: labels.distance.toUpperCase(), value: distance, unit: "km" });

    const startY = Math.round(height * 0.34);
    blocks.slice(0, 3).forEach((b, i) => {
      const by = startY + i * 300;
      ctx.font = `300 28px ${FONT}`;
      ctx.fillStyle = "rgba(255,255,255,0.72)";
      ctx.fillText(b.label, pad, by);
      drawMetricWithSup(ctx, pad, by + 132, b.value, b.unit, 132, 600);
    });
  }

  // 6. SETS
  else if (template === "sets") {
    const panelH = 440 + sets.length * 155;
    const py = Math.round((height - panelH) / 2);
    drawGlassPanel(ctx, pad, py, contentW, panelH, 52, true);

    ctx.font = `400 26px ${FONT}`;
    ctx.fillStyle = YELLOW;
    ctx.fillText(labels.finalScore, pad + 64, py + 104);
    ctx.font = `600 108px ${FONT}`;
    ctx.fillStyle = WHITE;
    ctx.fillText(scoreText, pad + 64, py + 224);

    const maxBarW = contentW - 200;
    sets.forEach((s, idx) => {
      const sy = py + 310 + idx * 145;
      ctx.font = `300 26px ${FONT}`;
      ctx.fillStyle = "rgba(255,255,255,0.72)";
      ctx.fillText(`Set ${idx + 1}`, pad + 64, sy);

      const maxG = Math.max(7, s.a, s.b);
      const wA = Math.max(24, Math.round((s.a / maxG) * maxBarW));
      const wB = Math.max(24, Math.round((s.b / maxG) * maxBarW));

      roundRectPath(ctx, pad + 64, sy + 20, wA, 28, 14);
      ctx.fillStyle = YELLOW;
      ctx.fill();
      ctx.font = `500 28px ${FONT}`;
      ctx.fillStyle = WHITE;
      ctx.fillText(String(s.a), pad + 82 + wA, sy + 44);

      roundRectPath(ctx, pad + 64, sy + 64, wB, 28, 14);
      ctx.fillStyle = WHITE;
      ctx.fill();
      ctx.fillText(String(s.b), pad + 82 + wB, sy + 88);
    });

    if (isVisible(options, "players") && (data.teamA.length > 0 || data.teamB.length > 0)) {
      ctx.font = `300 30px ${FONT}`;
      ctx.fillStyle = "rgba(255,255,255,0.78)";
      ctx.fillText(
        `${data.teamA.join(" y ")}  vs  ${data.teamB.join(" y ")}`.slice(0, 48),
        pad + 64,
        py + panelH - 56,
      );
    }
  }

  // 7. PULSO
  else if (template === "pulso") {
    ctx.font = `300 28px ${FONT}`;
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.fillText(labels.hr.toUpperCase(), pad, 240);
    if (avgHr) {
      drawMetricWithSup(ctx, pad, 396, String(avgHr), labels.hrAvgSuffix, 168, 500);
    }
    if (hrStream) {
      drawRealCurve(ctx, hrStream, pad, midY - 110, contentW, 380, WHITE, 6);
    }
    ctx.strokeStyle = "rgba(255,255,255,0.28)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pad, midY + 320);
    ctx.lineTo(width - pad, midY + 320);
    ctx.stroke();

    let fy = midY + 390;
    ctx.font = `300 34px ${FONT}`;
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    if (maxHr) {
      ctx.fillText(`${labels.maxHr} ${maxHr} bpm`, pad, fy);
      fy += 54;
    }
    if (calories) {
      ctx.fillText(`${labels.calories} ${calories} kcal`, pad, fy);
      fy += 54;
    }
    if (duration) {
      ctx.fillText(`${labels.duration} ${duration}`, pad, fy);
    }
  }

  // 8. OSCURA
  else if (template === "oscura") {
    const panelH = 440;
    const py = Math.round((height - panelH) / 2);
    drawGlassPanel(ctx, pad, py, contentW, panelH, 52, true);

    let cy = py + 96;
    if (club) {
      ctx.font = `300 32px ${FONT}`;
      ctx.fillStyle = "rgba(255,255,255,0.72)";
      ctx.fillText(club, pad + 64, cy);
      cy += 116;
    } else {
      cy += 70;
    }
    ctx.font = `600 108px ${FONT}`;
    ctx.fillStyle = WHITE;
    ctx.fillText(scoreText, pad + 64, cy);
    cy += 64;

    const summaryParts = [resultLabel];
    if (duration) summaryParts.push(duration);
    if (avgHr) summaryParts.push(`${avgHr} bpm`);
    ctx.beginPath();
    ctx.arc(pad + 76, cy - 10, 12, 0, Math.PI * 2);
    ctx.fillStyle = YELLOW;
    ctx.fill();
    ctx.font = `300 32px ${FONT}`;
    ctx.fillStyle = "rgba(255,255,255,0.88)";
    ctx.fillText(summaryParts.join(" · "), pad + 106, cy);

    // Streak/game ratio dots
    const totalDots = 8;
    const filledDots = Math.max(
      1,
      Math.min(totalDots, Math.round((games.a / Math.max(1, games.a + games.b)) * totalDots)),
    );
    for (let i = 0; i < totalDots; i++) {
      ctx.beginPath();
      ctx.arc(pad + 76 + i * 36, cy + 56, 9, 0, Math.PI * 2);
      if (i < filledDots) {
        ctx.fillStyle = YELLOW;
        ctx.fill();
      } else {
        ctx.strokeStyle = "rgba(255,255,255,0.5)";
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }

  // 9. AESTHETIC (AI background)
  else if (template === "aesthetic") {
    ctx.textAlign = "center";
    if (club) {
      ctx.font = `300 34px ${FONT}`;
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.fillText(club, width / 2, midY - 170);
    }
    ctx.font = `600 128px ${FONT}`;
    ctx.fillStyle = WHITE;
    ctx.fillText(scoreText, width / 2, midY - 24);

    const extras = [
      duration,
      avgHr ? `${avgHr} bpm` : null,
      calories ? `${calories} kcal` : null,
      distance ? `${distance} km` : null,
    ].filter(Boolean);
    if (extras.length > 0) {
      ctx.font = `300 34px ${FONT}`;
      ctx.fillStyle = YELLOW;
      ctx.fillText(extras.join("  ·  "), width / 2, midY + 64);
    }
    ctx.textAlign = "left";
  }

  // 10. PISTA (only score, names, and club)
  else if (template === "pista") {
    ctx.textAlign = "center";
    if (club) {
      ctx.font = `400 38px ${FONT}`;
      ctx.fillStyle = "rgba(255,255,255,0.88)";
      ctx.fillText(club, width / 2, midY - 210);
    }
    ctx.font = `600 138px ${FONT}`;
    ctx.fillStyle = WHITE;
    ctx.fillText(scoreText, width / 2, midY - 40);
    if (isVisible(options, "players")) {
      ctx.font = `400 40px ${FONT}`;
      ctx.fillStyle = WHITE;
      if (data.teamA.length > 0) ctx.fillText(data.teamA.join(" · "), width / 2, midY + 90);
      if (data.teamB.length > 0) {
        ctx.fillStyle = "rgba(255,255,255,0.78)";
        ctx.fillText(`vs ${data.teamB.join(" · ")}`, width / 2, midY + 150);
      }
    }
    ctx.textAlign = "left";
  }

  return { width, height, isTransparent };
}

export async function renderStoryCardToBlob(
  data: StoryCardData,
  options: StoryRenderOptions = {},
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  renderStoryTemplateToCanvas(canvas, data, options);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("No se pudo exportar la imagen"))),
      "image/png",
    );
  });
}

export async function shareOrDownloadStoryCard(
  blob: Blob,
  filename = "bandeja-historia.png",
): Promise<"shared" | "downloaded"> {
  const file = new File([blob], filename, { type: "image/png" });
  if (typeof navigator !== "undefined" && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: "Bandeja" });
      return "shared";
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return "shared";
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return "downloaded";
}