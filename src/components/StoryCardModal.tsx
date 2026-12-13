import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { MoreDetails } from "@/components/MoreDetails";
import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Download, Image as ImageIcon, Share2, Sparkles, Trash2, X, Plus, Check } from "lucide-react";
import { toast } from "sonner";
import {
  renderStoryCardToBlob,
  renderStoryTemplateToCanvas,
  shareOrDownloadStoryCard,
  type StoryCardData,
} from "@/lib/story-card";
import {
  partitionTemplates,
  type StoryBackgroundMode,
  type StoryFormat,
  type StoryLang,
  type StoryMetricKey,
  type StoryTemplateId,
} from "@/lib/story-templates";
import {
  deleteSavedAiBackground,
  generateAestheticBackground,
  listSavedAiBackgrounds,
} from "@/lib/story-ai.functions";
import { AI_BACKGROUND_STYLES, type AiBackgroundStyleId } from "@/lib/ai-limits";
import { useQueryClient } from "@tanstack/react-query";
import { useAuthSession } from "@/lib/auth-context";
import { publishStoryImage } from "@/components/StoriesBar";

const LAST_TEMPLATE_KEY = "bandeja:last_story_template";

export function StoryCardModal({
  data,
  guestMode = false,
  onClose,
}: {
  data: StoryCardData;
  guestMode?: boolean;
  onClose: () => void;
}) {
  const { available, hidden } = useMemo(() => partitionTemplates(data), [data]);
  const [template, setTemplate] = useState<StoryTemplateId>(() => available[0]?.id ?? "cristal");
  const [format, setFormat] = useState<StoryFormat>("story");
  const [lang, setLang] = useState<StoryLang>("es");
  const [bgMode, setBgMode] = useState<StoryBackgroundMode>("gradient");
  const [visibleMetrics, setVisibleMetrics] = useState<Partial<Record<StoryMetricKey, boolean>>>(
    {},
  );
  const [aiBgImg, setAiBgImg] = useState<HTMLImageElement | null>(null);
  const [photoBgImg, setPhotoBgImg] = useState<HTMLImageElement | null>(null);
  const [thumbs, setThumbs] = useState<Partial<Record<StoryTemplateId, string>>>({});
  const [aiStyle, setAiStyle] = useState<AiBackgroundStyleId>("atardecer");
  const [savedBgs, setSavedBgs] = useState<{ id: string; style: string; url: string }[]>([]);
  const [remainingAi, setRemainingAi] = useState<number | null>(null);
  const [generatingBg, setGeneratingBg] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [busy, setBusy] = useState(false);
  const generateBgFn = useServerFn(generateAestheticBackground);
  const listBgsFn = useServerFn(listSavedAiBackgrounds);
  const deleteBgFn = useServerFn(deleteSavedAiBackground);
  const { user } = useAuthSession();
  const cache = useQueryClient();
  const [publishing, setPublishing] = useState(false);
  const publish = async () => {
    if (!blob || !user) return;
    setPublishing(true);
    try {
      await publishStoryImage(user.id, blob);
      await cache.invalidateQueries({ queryKey: ["stories"] });
      toast.success("Historia publicada durante 24 h");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo publicar la historia");
    } finally {
      setPublishing(false);
    }
  };

  useEffect(() => {
    try {
      const saved = localStorage.getItem(LAST_TEMPLATE_KEY) as StoryTemplateId | null;
      if (saved && available.some((t) => t.id === saved)) {
        setTemplate(saved);
      }
    } catch {
      // ignore storage errors
    }
  }, [available]);

  const currentDef = available.find((t) => t.id === template) ?? available[0];

  const selectTemplate = (id: StoryTemplateId) => {
    setTemplate(id);
    const nextDef = available.find((t) => t.id === id);
    if (nextDef?.bgType === "ai") setBgMode("ai");
    else if (bgMode === "transparent" && !nextDef?.supportsTransparent) setBgMode("gradient");
    try {
      localStorage.setItem(LAST_TEMPLATE_KEY, id);
    } catch {
      // ignore storage errors
    }
  };

  const handlePhotoUpload = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        setPhotoBgImg(img);
        setBgMode("photo");
      };
      if (typeof reader.result === "string") img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    const nextThumbs: Partial<Record<StoryTemplateId, string>> = {};
    const canvas = document.createElement("canvas");
    for (const tpl of available) {
      try {
        renderStoryTemplateToCanvas(canvas, data, {
          template: tpl.id,
          format: "post",
          lang,
          backgroundMode: tpl.bgType === "ai" ? "ai" : "gradient",
          aiBackgroundImage: aiBgImg,
        });
        nextThumbs[tpl.id] = canvas.toDataURL("image/png");
      } catch {
        // ignore thumbnail errors
      }
    }
    setThumbs(nextThumbs);
  }, [available, data, lang, aiBgImg]);

  const loadSavedBgs = async () => {
    if (!user) return;
    try {
      const res = await listBgsFn();
      setSavedBgs(res.items);
      setRemainingAi(res.remainingToday);
    } catch {
      // ignore when unauthenticated
    }
  };

  useEffect(() => {
    if (currentDef?.bgType === "ai" && user) {
      void loadSavedBgs();
    }
  }, [currentDef?.bgType, user]);

  const applyBgUrl = (url: string) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => setAiBgImg(img);
    img.src = url;
  };

  const handleGenerateBg = async () => {
    if (!user) {
      toast.error("Inicia sesión para generar fondos con IA");
      return;
    }
    setGeneratingBg(true);
    try {
      const res = await generateBgFn({ data: { clubName: data.clubName, format, style: aiStyle } });
      if (typeof res.remainingToday === "number") setRemainingAi(res.remainingToday);
      if (res.error || !res.imageDataUrl) {
        toast.error(res.error ?? "No se pudo generar el fondo");
        return;
      }
      applyBgUrl(res.imageDataUrl);
      toast.success("Fondo generado");
      void loadSavedBgs();
    } finally {
      setGeneratingBg(false);
    }
  };

  const handleDeleteBg = async (id: string) => {
    const res = await deleteBgFn({ data: { id } });
    if (res.ok) {
      setSavedBgs((prev) => prev.filter((item) => item.id !== id));
      toast.success("Fondo eliminado");
    }
  };

  useEffect(() => {
    let url: string | null = null;
    let active = true;
    renderStoryCardToBlob(data, {
      template: currentDef?.id ?? "cristal",
      format,
      lang,
      backgroundMode: bgMode,
      visibleMetrics,
      aiBackgroundImage: aiBgImg,
      photoBackgroundImage: photoBgImg,
    })
      .then((b) => {
        if (!active) return;
        setBlob(b);
        url = URL.createObjectURL(b);
        setPreviewUrl(url);
      })
      .catch(() => toast.error("No se pudo generar la tarjeta"));
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [data, currentDef?.id, format, lang, bgMode, visibleMetrics, aiBgImg, photoBgImg]);

  const handleShare = async () => {
    if (!blob) return;
    setBusy(true);
    try {
      const res = await shareOrDownloadStoryCard(blob);
      if (res === "shared") toast.success("Tarjeta lista para compartir");
      else if (res === "downloaded") toast.success("Imagen descargada (1080×1920)");
    } finally {
      setBusy(false);
    }
  };

  const handleDownload = () => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "bandeja-historia.png";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.success("Imagen descargada");
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Tarjeta para historias"
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/70 p-0 sm:items-center sm:p-4"
    >
      <div className="story-modal flex max-h-[94dvh] w-full max-w-3xl flex-col gap-5 overflow-y-auto rounded-t-[2rem] bg-background p-5 sm:rounded-[2rem]">
        <div className="flex items-center justify-between">
          <h2 className="headline text-3xl">Tarjeta para historias</h2>
          <Button
            variant="ghost"
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="h-10 w-10 shrink-0 bg-card text-foreground hover:bg-secondary"
          >
            <X className="h-5 w-5" />
          </Button>
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)_120px] items-start gap-4 sm:grid-cols-[minmax(0,1fr)_200px]">
          <div className="flex justify-center">
            <div
              className={`story-preview overflow-hidden rounded-2xl ${bgMode === "transparent" && currentDef?.supportsTransparent ? "story-checkerboard" : "bg-card"} ${format === "post" ? "aspect-[4/5]" : "aspect-[9/16]"}`}
            >
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt="Vista previa de historia"
                  className="h-full w-full object-contain"
                />
              ) : (
                <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                  Generando…
                </div>
              )}
            </div>
          </div>
          <div>
            <h3 className="eyebrow mb-2">Plantillas</h3>
            <div
              aria-label="Plantillas de historia"
              className="story-template-list flex flex-col gap-1.5 overflow-y-auto pr-1"
            >
              {available.map((tpl) => {
                const active = tpl.id === currentDef?.id;
                const thumb = thumbs[tpl.id];
                return (
                  <Button
                    key={tpl.id}
                    variant={active ? "ink" : "secondary"}
                    type="button"
                    aria-pressed={active}
                    onClick={() => selectTemplate(tpl.id)}
                    className="h-12 w-full shrink-0 justify-start gap-2 px-2 py-1 text-xs leading-normal"
                  >
                    {thumb && (
                      <img
                        src={thumb}
                        alt=""
                        className="h-9 w-7 shrink-0 rounded-md object-cover"
                      />
                    )}
                    <span className="min-w-0 flex-1 truncate text-left">{tpl.name}</span>
                    {active && <Check className="h-3.5 w-3.5 shrink-0 text-highlight" />}
                  </Button>
                );
              })}
            </div>
          </div>
        </div>
        <MoreDetails label="Ajustes de la tarjeta">
          {hidden.length > 0 && (
            <p className="text-[11px] text-muted-foreground">
              Ocultas por falta de datos:{" "}
              {hidden.map((h) => `${h.template.name} (${h.template.missingHint})`).join(" · ")}
            </p>
          )}

          {/* Format, language, and transparent text tone */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="flex gap-1 rounded-full bg-card p-1">
              {(
                [
                  ["story", "Historia 9:16"],
                  ["post", "Post 4:5"],
                ] as const
              ).map(([f, label]) => (
                <Button
                  key={f}
                  type="button"
                  onClick={() => setFormat(f)}
                  variant="ghost"
                  size="sm"
                  className={`h-8 rounded-full px-3 py-0 leading-normal font-semibold ${
                    format === f
                      ? "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground"
                      : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                  }`}
                >
                  {label}
                </Button>
              ))}
            </div>
            <div className="flex gap-1 rounded-full bg-card p-1">
              {(["es", "en"] as const).map((l) => (
                <Button
                  key={l}
                  type="button"
                  onClick={() => setLang(l)}
                  variant="ghost"
                  size="sm"
                  className={`h-8 rounded-full px-3 py-0 leading-normal font-semibold uppercase ${
                    lang === l
                      ? "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground"
                      : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                  }`}
                >
                  {l}
                </Button>
              ))}
            </div>
            {currentDef?.id !== "pista" && (
              <div className="flex gap-1 rounded-full bg-card p-1">
                {(
                  [
                    ["gradient", "Degradado"],
                    ...(currentDef?.supportsTransparent ? ([["transparent", "PNG sin fondo"]] as const) : []),
                    ["ai", "Fondo IA"],
                  ] as const
                ).map(([mode, label]) => (
                  <Button
                    key={mode}
                    type="button"
                    onClick={() => setBgMode(mode)}
                    variant="ghost"
                    size="sm"
                    className={`h-8 rounded-full px-3 py-0 leading-normal font-semibold ${
                      bgMode === mode
                        ? "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground"
                        : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                    }`}
                  >
                    {label}
                  </Button>
                ))}
                <label className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full px-3 text-xs font-semibold text-muted-foreground hover:bg-secondary hover:text-foreground">
                  <ImageIcon className="h-3.5 w-3.5" />
                  Foto
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handlePhotoUpload(e.target.files?.[0])}
                  />
                </label>
              </div>
            )}
            {(currentDef?.bgType === "ai" || bgMode === "ai") && (
              <Button
                type="button"
                size="sm"
                disabled={generatingBg || !user || remainingAi === 0}
                onClick={handleGenerateBg}
                className="h-8 px-3 text-xs"
              >
                <Sparkles className="mr-1 h-3.5 w-3.5" />
                {generatingBg ? "Generando..." : "Generar fondo"}
              </Button>
            )}
          </div>

          {(currentDef?.bgType === "ai" || bgMode === "ai") && (
            <div className="space-y-2.5 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-foreground">Estilo del fondo</span>
                <span className="text-xs text-muted-foreground">
                  {user
                    ? remainingAi !== null
                      ? `Te quedan ${remainingAi} de 5 hoy`
                      : "Máximo 5 al día"
                    : "Inicia sesión para generar fondos"}
                </span>
              </div>
              <select
                className="field"
                aria-label="Estilo del fondo"
                value={aiStyle}
                onChange={(e) => {
                  const style = AI_BACKGROUND_STYLES.find((item) => item.id === e.target.value);
                  if (style) setAiStyle(style.id);
                }}
              >
                {AI_BACKGROUND_STYLES.map((style) => (
                  <option key={style.id} value={style.id}>
                    {style.label}
                  </option>
                ))}
              </select>
              {savedBgs.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-muted-foreground">
                    Tus fondos guardados
                  </span>
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {savedBgs.map((bg) => (
                      <div
                        key={bg.id}
                        className="relative h-16 w-12 shrink-0 overflow-hidden rounded-xl border border-border"
                      >
                        <button
                          type="button"
                          onClick={() => applyBgUrl(bg.url)}
                          className="h-full w-full"
                          title="Usar este fondo"
                        >
                          <img src={bg.url} alt="" className="h-full w-full object-cover" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteBg(bg.id)}
                          aria-label="Borrar fondo"
                          className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-ink/80 text-ink-foreground"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Optional metric toggles */}
          {currentDef && currentDef.optionalMetrics.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {currentDef.optionalMetrics.map((m) => {
                const on = visibleMetrics[m] !== false;
                const labels: Record<StoryMetricKey, string> = {
                  sets: "Sets",
                  players: "Jugadores",
                  club: "Club",
                  duration: "Duración",
                  avgHr: "Pulso medio",
                  maxHr: "Pulso máx",
                  calories: "Calorías",
                  distance: "Distancia",
                  avgSpeed: "Vel. media",
                  maxSpeed: "Vel. máx",
                  hrStream: "Curva pulso",
                  racket: "Pala",
                  note: "Notas",
                };
                return (
                  <label
                    key={m}
                    className="flex min-h-11 cursor-pointer items-center gap-2 pr-4 text-sm"
                  >
                    <Checkbox
                      checked={on}
                      onCheckedChange={(checked) =>
                        setVisibleMetrics((prev) => ({ ...prev, [m]: checked === true }))
                      }
                    />
                    {labels[m]}
                  </label>
                );
              })}
            </div>
          )}
        </MoreDetails>
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <Button
            type="button"
            size="lg"
            disabled={!blob || busy}
            onClick={handleShare}
            className="px-4"
          >
            <Share2 className="h-4 w-4" />
            Compartir
          </Button>
          <Button
            variant="secondary"
            type="button"
            size="icon"
            disabled={!blob}
            onClick={handleDownload}
            aria-label="Descargar imagen"
            title="Descargar imagen"
          >
            <Download className="h-4 w-4" />
          </Button>
        </div>

        {!guestMode && user && (
          <Button variant="outline" disabled={!blob || publishing} onClick={() => void publish()}>
            <Plus className="h-4 w-4" />
            {publishing ? "Publicando…" : "Publicar en Bandeja · 24 h"}
          </Button>
        )}

        {guestMode && (
          <div className="border-t border-border py-4 text-xs">
            <p className="font-medium text-foreground">
              Modo invitado: este partido no se ha guardado.
            </p>
            <Link
              to="/login"
              className="mt-2 inline-block font-semibold text-primary underline underline-offset-2"
            >
              Crear cuenta
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
