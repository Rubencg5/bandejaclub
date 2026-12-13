import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Plus, X, Send, Trash2, Repeat2, AtSign } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { supabase } from "@/integrations/supabase/client";
import { useAuthSession } from "@/lib/auth-context";
import {
  canReshareStory,
  STORY_MAX_MENTIONS,
  STORY_VIDEO_MAX_SECONDS,
  storyIsActive,
  storyMedia,
  storyVideoDurationOk,
} from "@/lib/social";

/** Publica una foto o un vídeo como historia y menciona a los jugadores indicados. */
export async function publishStory(userId: string, file: Blob, mentionIds: string[] = []) {
  const media = storyMedia(file.type, file.size);
  const path = `${userId}/stories/${crypto.randomUUID()}.${media.ext}`;
  const { error: uploadError } = await supabase.storage
    .from("match-photos")
    .upload(path, file, { contentType: file.type });
  if (uploadError) throw uploadError;
  const { data: story, error } = await supabase
    .from("stories")
    .insert({ user_id: userId, image_path: path, media_type: media.kind })
    .select("id")
    .single();
  if (error || !story) {
    await supabase.storage.from("match-photos").remove([path]);
    throw error ?? new Error("No se pudo publicar");
  }
  if (mentionIds.length) {
    const { error: mentionError } = await supabase
      .from("story_mentions")
      .insert(mentionIds.slice(0, STORY_MAX_MENTIONS).map((id) => ({ story_id: story.id, user_id: id })));
    if (mentionError) throw new Error("Historia publicada, pero no se pudieron guardar las menciones");
  }
}

export const publishStoryImage = (userId: string, image: Blob) => publishStory(userId, image);

type Mention = { id: string; username: string; display_name: string };

function readVideoDuration(url: string): Promise<number> {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => resolve(video.duration);
    video.onerror = () => resolve(Number.NaN);
    video.src = url;
  });
}

/** Paso previo a publicar: vista previa y menciones. */
function StoryComposer({
  file,
  userId,
  busy,
  onCancel,
  onPublish,
}: {
  file: File;
  userId: string;
  busy: boolean;
  onCancel: () => void;
  onPublish: (mentions: string[]) => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<Mention[]>([]);
  const isVideo = file.type.startsWith("video/");
  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);
  const clean = text.replace(/[^\p{L}\p{N}_ -]/gu, "").trim();
  const { data: results = [] } = useQuery({
    queryKey: ["story-mention-search", clean],
    enabled: clean.length >= 2,
    queryFn: async () => {
      const { data } = await supabase
        .from("profiles")
        .select("id, username, display_name")
        .or(`display_name.ilike.%${clean}%,username.ilike.%${clean}%`)
        .neq("id", userId)
        .order("display_name")
        .limit(6);
      return data ?? [];
    },
  });
  const options = results.filter((r) => !picked.some((p) => p.id === r.id));
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Nueva historia"
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/70 sm:items-center"
    >
      <div className="flex max-h-[94dvh] w-full max-w-md flex-col gap-4 overflow-y-auto rounded-t-[2rem] bg-background p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:rounded-[2rem]">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold">Nueva historia</h2>
          <Button variant="ghost" size="icon" aria-label="Cancelar historia" onClick={onCancel}>
            <X className="h-5 w-5" />
          </Button>
        </div>
        <div className="mx-auto aspect-[9/16] h-64 overflow-hidden rounded-2xl bg-ink">
          {url &&
            (isVideo ? (
              <video src={url} muted loop autoPlay playsInline className="h-full w-full object-contain" />
            ) : (
              <img src={url} alt="Vista previa de la historia" className="h-full w-full object-contain" />
            ))}
        </div>
        <div>
          <label htmlFor="story-mention" className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold">
            <AtSign className="h-4 w-4" aria-hidden /> Menciona a tus colegas
          </label>
          <p className="mb-2 text-xs text-muted-foreground">
            Les llegará un aviso y podrán resubirla a su historia.
          </p>
          {picked.length > 0 && (
            <ul className="mb-2 flex flex-wrap gap-1.5">
              {picked.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    aria-label={`Quitar a ${p.display_name}`}
                    onClick={() => setPicked((list) => list.filter((x) => x.id !== p.id))}
                    className="flex items-center gap-1 rounded-full bg-primary-soft px-3 py-1.5 text-xs font-semibold"
                  >
                    @{p.username} <X className="h-3 w-3" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <input
            id="story-mention"
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Busca por nombre o usuario"
            disabled={picked.length >= STORY_MAX_MENTIONS}
            className="h-11 w-full rounded-full border border-input bg-card px-4 text-base focus:outline-hidden focus:ring-2 focus:ring-primary"
          />
          {clean.length >= 2 && (
            <ul className="mt-2 space-y-1">
              {options.length === 0 ? (
                <li className="px-2 text-xs text-muted-foreground">No hay jugadores con ese nombre.</li>
              ) : (
                options.map((r) => (
                  <li key={r.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setPicked((list) => [...list, r]);
                        setText("");
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-2xl bg-card px-3 py-2 text-left text-sm hover:bg-secondary"
                    >
                      <span className="min-w-0 truncate font-semibold">{r.display_name}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">@{r.username}</span>
                    </button>
                  </li>
                ))
              )}
            </ul>
          )}
        </div>
        <Button disabled={busy} onClick={() => onPublish(picked.map((p) => p.id))} className="h-12 rounded-full">
          {busy ? "Publicando…" : "Publicar historia"}
        </Button>
      </div>
    </div>
  );
}

function timeAgo(iso: string): string {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (minutes < 1) return "ahora";
  return minutes < 60 ? `hace ${minutes} min` : `hace ${Math.floor(minutes / 60)} h`;
}

export function StoriesBar() {
  const { user } = useAuthSession();
  const cache = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [index, setIndex] = useState<number | null>(null);
  const [image, setImage] = useState<string | null>(null);
  const [draft, setDraft] = useState<File | null>(null);
  const [videoSeconds, setVideoSeconds] = useState<number | null>(null);
  const [replyText, setReplyText] = useState("");
  const [replying, setReplying] = useState(false);
  const { data: stories = [], isError } = useQuery({
    queryKey: ["stories", user?.id],
    enabled: !!user,
    refetchInterval: 60000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("stories")
        .select(
          "id,user_id,image_path,media_type,reshared_from,expires_at,created_at,author:profiles!stories_user_id_fkey(display_name,avatar_url),original:profiles!stories_original_author_id_fkey(display_name,username),story_mentions(user_id,player:profiles(username,display_name))",
        )
        .gt("expires_at", new Date().toISOString())
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data ?? [];
    },
  });
  const current = index === null ? null : stories[index];
  const isVideo = current?.media_type === "video";
  const next = () => setIndex((i) => (i !== null && i + 1 < stories.length ? i + 1 : null));
  useEffect(() => {
    setImage(null);
    setVideoSeconds(null);
    if (!current || !storyIsActive(current.expires_at)) {
      setIndex(null);
      return;
    }
    let active = true;
    const timeout = setTimeout(
      () => setIndex(null),
      Math.min(2147483647, new Date(current.expires_at).getTime() - Date.now()),
    );
    void supabase.storage
      .from("match-photos")
      .createSignedUrl(current.image_path, current.media_type === "video" ? 180 : 60)
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          toast.error("Esta historia ya no está disponible");
          setIndex(null);
        } else setImage(data?.signedUrl ?? null);
      });
    // Las fotos pasan a los 8 s; los vídeos al terminar (con un margen por si no arrancan).
    const advance = setTimeout(
      next,
      current.media_type === "video" ? (STORY_VIDEO_MAX_SECONDS + 30) * 1000 : 8000,
    );
    return () => {
      active = false;
      clearTimeout(timeout);
      clearTimeout(advance);
    };
  }, [current?.id, current?.expires_at, stories.length]);
  const upload = useMutation({
    mutationFn: async ({ file, mentions }: { file: File; mentions: string[] }) => {
      if (user) await publishStory(user.id, file, mentions);
    },
    onSuccess: () => toast.success("Historia publicada durante 24 h"),
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo publicar"),
    onSettled: () => {
      setDraft(null);
      void cache.invalidateQueries({ queryKey: ["stories"] });
    },
  });
  const pickFile = async (file: File) => {
    try {
      const media = storyMedia(file.type, file.size);
      if (media.kind === "video") {
        const url = URL.createObjectURL(file);
        const seconds = await readVideoDuration(url);
        URL.revokeObjectURL(url);
        if (!storyVideoDurationOk(seconds))
          throw new Error(`El vídeo puede durar como máximo ${STORY_VIDEO_MAX_SECONDS} segundos`);
      }
      setDraft(file);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo abrir el archivo");
    }
  };
  const reshare = useMutation({
    mutationFn: async (storyId: string) => {
      const { error } = await supabase.rpc("reshare_story", { _story_id: storyId });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Añadida a tu historia durante 24 h");
      void cache.invalidateQueries({ queryKey: ["stories"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo resubir"),
  });
  const sendStoryReply = async (e: React.FormEvent) => {
    e.preventDefault();
    const story = index !== null ? stories[index] : null;
    if (!user || !story || story.user_id === user.id || !replyText.trim()) return;
    setReplying(true);
    try {
      const { data: convId, error: convErr } = await supabase.rpc("get_or_create_dm_conversation", {
        _other_user_id: story.user_id,
      });
      if (convErr || !convId) {
        toast.error(convErr?.message || "No puedes enviar mensaje a este jugador");
        return;
      }
      const { error: msgErr } = await supabase.from("messages").insert({
        conversation_id: convId,
        sender_id: user.id,
        body: replyText.trim(),
        story_id: story.id,
        story_image_path: story.image_path,
      });
      if (msgErr) {
        toast.error("No se pudo enviar la respuesta");
        return;
      }
      setReplyText("");
      toast.success("Respuesta enviada");
    } finally {
      setReplying(false);
    }
  };

  const remove = async () => {
    if (!current || current.user_id !== user?.id) return;
    const { error } = await supabase.from("stories").delete().eq("id", current.id);
    if (error) {
      toast.error("No se pudo borrar");
      return;
    }
    // Una resubida apunta al archivo del autor original: solo se borra el propio.
    if (current.image_path.startsWith(`${current.user_id}/`))
      await supabase.storage.from("match-photos").remove([current.image_path]);
    setIndex(null);
    await cache.invalidateQueries({ queryKey: ["stories"] });
  };
  if (!user) return null;
  const mentions = current?.story_mentions ?? [];
  const mayReshare =
    !!current &&
    canReshareStory(
      { id: current.id, user_id: current.user_id, mentioned: mentions.map((m) => m.user_id) },
      user.id,
      stories.filter((s) => s.user_id === user.id).map((s) => s.reshared_from),
    );
  return (
    <section aria-label="Historias de 24 horas" className="mb-6">
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="text-lg font-bold">En la pista</h2>
        <span className="text-xs text-muted-foreground">Últimas 24 h</span>
      </div>
      <div className="flex gap-4 overflow-x-auto pb-2">
        <div className="flex w-16 shrink-0 flex-col items-center gap-1.5">
          <Button
            aria-label="Añadir historia"
            variant="outline"
            disabled={upload.isPending}
            onClick={() => input.current?.click()}
            className="h-14 w-14 border-dashed border-muted-foreground/40 bg-card p-0 hover:bg-secondary"
          >
            <Plus className="h-6 w-6" />
          </Button>
          <span className="text-xs text-muted-foreground">Tu historia</span>
          <input
            ref={input}
            type="file"
            accept="image/png,image/jpeg,image/webp,video/mp4,video/webm,video/quicktime"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void pickFile(file);
              e.target.value = "";
            }}
          />
        </div>
        {stories.map((s, i) => (
          <div key={s.id} className="flex w-16 shrink-0 flex-col items-center gap-1.5">
            <Button
              aria-label={`Ver historia de ${s.author?.display_name ?? "Jugador"}`}
              onClick={() => setIndex(i)}
              variant="outline"
              className="h-14 w-14 border-2 border-highlight bg-background p-0.5 hover:bg-background"
            >
              <PlayerAvatar
                name={s.author?.display_name ?? "Jugador"}
                path={s.author?.avatar_url ?? null}
                className="h-11 w-11"
              />
            </Button>
            <span className="w-full truncate text-center text-xs text-foreground">
              {s.author?.display_name ?? "Jugador"}
            </span>
          </div>
        ))}
      </div>
      {draft && (
        <StoryComposer
          file={draft}
          userId={user.id}
          busy={upload.isPending}
          onCancel={() => setDraft(null)}
          onPublish={(ids) => upload.mutate({ file: draft, mentions: ids })}
        />
      )}
      {isError && <p className="text-xs text-destructive">No se pudieron cargar las historias.</p>}
      {current && index !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Historia de 24 horas"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-ink p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        >
          <div className="relative aspect-[9/16] max-h-full min-h-0 w-auto max-w-full flex-1 overflow-hidden rounded-3xl bg-ink-line">
            {image && isVideo ? (
              <video
                key={current.id}
                src={image}
                autoPlay
                playsInline
                aria-label="Vídeo de la historia"
                onLoadedMetadata={(e) => setVideoSeconds(e.currentTarget.duration)}
                onCanPlay={(e) => {
                  // Si el navegador bloquea el sonido automático, se reproduce en silencio.
                  const video = e.currentTarget;
                  if (!video.paused) return;
                  video.play().catch(() => {
                    video.muted = true;
                    void video.play().catch(() => undefined);
                  });
                }}
                onEnded={next}
                className="absolute inset-0 h-full w-full object-contain"
              />
            ) : image ? (
              <>
                <img
                  src={image}
                  alt=""
                  aria-hidden
                  className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-2xl"
                />
                <img
                  src={image}
                  alt="Historia publicada"
                  className="absolute inset-0 h-full w-full object-contain"
                />
              </>
            ) : (
              <span className="absolute inset-0 flex items-center justify-center text-ink-muted">
                Cargando…
              </span>
            )}
            <button
              type="button"
              aria-label="Historia anterior"
              disabled={index === 0}
              onClick={() => setIndex((i) => (i === null ? null : Math.max(0, i - 1)))}
              className="absolute inset-y-0 left-0 w-1/3"
            />
            <button
              type="button"
              aria-label="Historia siguiente"
              onClick={next}
              className="absolute inset-y-0 right-0 w-2/3"
            />
            {mentions.length > 0 && (
              <ul
                aria-label="Jugadores mencionados"
                className="absolute inset-x-0 bottom-0 flex flex-wrap gap-1.5 bg-linear-to-t from-ink/70 to-transparent p-3 pt-8"
              >
                {mentions.map((m) =>
                  m.player ? (
                    <li key={m.user_id}>
                      <Link
                        to="/u/$username"
                        params={{ username: m.player.username }}
                        className="block rounded-full bg-ink/70 px-3 py-1.5 text-xs font-semibold text-ink-foreground"
                      >
                        @{m.player.username}
                      </Link>
                    </li>
                  ) : null,
                )}
              </ul>
            )}
            <div className="absolute inset-x-0 top-0 bg-linear-to-b from-ink/70 to-transparent p-3 pb-8 text-ink-foreground">
              <div className="flex gap-1" aria-hidden>
                {stories.map((s, i) => (
                  <span key={s.id} className="h-[3px] flex-1 overflow-hidden rounded-full bg-ink-foreground/35">
                    <span
                      key={i === index ? `${s.id}-on-${isVideo ? (videoSeconds ?? 0) : 8}` : s.id}
                      className="block h-full origin-left bg-ink-foreground"
                      style={
                        i < index
                          ? undefined
                          : i === index
                            ? isVideo && !videoSeconds
                              ? { transform: "scaleX(0)" }
                              : { animation: `story-progress ${isVideo ? videoSeconds : 8}s linear forwards` }
                            : { transform: "scaleX(0)" }
                      }
                    />
                  </span>
                ))}
              </div>
              <div className="mt-2.5 flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <PlayerAvatar
                    name={current.author?.display_name ?? "Jugador"}
                    path={current.author?.avatar_url ?? null}
                    className="h-8 w-8 shrink-0 text-xs"
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-bold">{current.author?.display_name}</span>
                    {current.reshared_from && (
                      <span className="flex items-center gap-1 truncate text-xs text-ink-foreground/80">
                        <Repeat2 className="h-3 w-3 shrink-0" aria-hidden />
                        Historia de {current.original?.display_name ?? "otro jugador"}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 text-xs text-ink-foreground/70">{timeAgo(current.created_at)}</span>
                </div>
                <div className="flex shrink-0 gap-1">
                  {current.user_id === user.id && (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Borrar historia"
                      className="h-9 w-9 text-ink-foreground hover:bg-ink/40 hover:text-ink-foreground"
                      onClick={() => void remove()}
                    >
                      <Trash2 className="h-5 w-5" />
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Cerrar historia"
                    className="h-9 w-9 text-ink-foreground hover:bg-ink/40 hover:text-ink-foreground"
                    onClick={() => setIndex(null)}
                  >
                    <X className="h-5 w-5" />
                  </Button>
                </div>
              </div>
            </div>
          </div>
          {mayReshare && (
            <Button
              disabled={reshare.isPending}
              onClick={() => reshare.mutate(current.id)}
              className="h-11 w-full max-w-sm shrink-0 rounded-full bg-highlight text-highlight-foreground hover:bg-highlight/90"
            >
              <Repeat2 className="h-4 w-4" aria-hidden />
              {reshare.isPending ? "Añadiendo…" : "Añadir a mi historia"}
            </Button>
          )}
          {current.user_id !== user.id && (
            <form onSubmit={sendStoryReply} className="flex w-full max-w-sm shrink-0 items-center gap-2">
              <input
                type="text"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Enviar mensaje..."
                aria-label="Responder a la historia"
                maxLength={500}
                className="h-11 min-w-0 flex-1 rounded-full border border-ink-line bg-ink px-4 text-base text-ink-foreground placeholder:text-ink-muted focus:outline-hidden focus:ring-2 focus:ring-primary"
              />
              <Button
                type="submit"
                size="icon"
                disabled={replying || !replyText.trim()}
                aria-label="Enviar respuesta a la historia"
                className="h-11 w-11 shrink-0 rounded-full bg-primary text-primary-foreground"
              >
                <Send className="h-4 w-4" />
              </Button>
            </form>
          )}
        </div>
      )}
    </section>
  );
}
