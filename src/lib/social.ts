export const STORY_LIFETIME_MS = 24 * 60 * 60 * 1000;
export function storyIsActive(expiresAt: string, now = Date.now()): boolean {
  return new Date(expiresAt).getTime() > now;
}
export function calendarEligible(challenge: {
  status: string;
  booking_confirmed: boolean;
  scheduled_at: string | null;
  club_id: string | null;
}): boolean {
  return (
    challenge.status === "accepted" &&
    challenge.booking_confirmed &&
    !!challenge.scheduled_at &&
    !!challenge.club_id
  );
}

// Historias: fotos de hasta 8 MB o vídeos de hasta 60 s y 50 MB, con un máximo de 10 menciones.
export const STORY_IMAGE_MAX_BYTES = 8 * 1024 * 1024;
export const STORY_VIDEO_MAX_BYTES = 50 * 1024 * 1024;
export const STORY_VIDEO_MAX_SECONDS = 60;
export const STORY_MAX_MENTIONS = 10;

const STORY_TYPES: Record<string, { kind: "image" | "video"; ext: string }> = {
  "image/png": { kind: "image", ext: "png" },
  "image/jpeg": { kind: "image", ext: "jpg" },
  "image/webp": { kind: "image", ext: "webp" },
  "video/mp4": { kind: "video", ext: "mp4" },
  "video/webm": { kind: "video", ext: "webm" },
  "video/quicktime": { kind: "video", ext: "mov" },
};

/** Valida el archivo de una historia; lanza un error con el motivo si no vale. */
export function storyMedia(type: string, size: number): { kind: "image" | "video"; ext: string } {
  const media = STORY_TYPES[type];
  if (!media) throw new Error("Elige una foto (PNG, JPG, WebP) o un vídeo (MP4, MOV, WebM)");
  if (media.kind === "image" && size > STORY_IMAGE_MAX_BYTES)
    throw new Error("La imagen debe pesar menos de 8 MB");
  if (media.kind === "video" && size > STORY_VIDEO_MAX_BYTES)
    throw new Error("El vídeo debe pesar menos de 50 MB");
  return media;
}

export function storyVideoDurationOk(seconds: number): boolean {
  return Number.isFinite(seconds) && seconds > 0 && seconds <= STORY_VIDEO_MAX_SECONDS + 0.5;
}

export function storyPathIsVideo(path: string): boolean {
  return /\.(mp4|webm|mov)$/i.test(path);
}

/** Solo puede resubir quien está mencionado, no es el autor y aún no la ha resubido. */
export function canReshareStory(
  story: { id: string; user_id: string; mentioned: string[] },
  me: string,
  myResharedFrom: (string | null)[],
): boolean {
  return story.user_id !== me && story.mentioned.includes(me) && !myResharedFrom.includes(story.id);
}
