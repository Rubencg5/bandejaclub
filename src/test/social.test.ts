import { describe, expect, it } from "vitest";
import {
  calendarEligible,
  canReshareStory,
  STORY_LIFETIME_MS,
  storyIsActive,
  storyMedia,
  storyVideoDurationOk,
} from "@/lib/social";

describe("Historias de 24 horas", () => {
  it("caducan exactamente a las 24 horas", () => {
    const created = Date.parse("2026-12-03T10:00:00Z");
    expect(STORY_LIFETIME_MS).toBe(86400000);
    const expiry = new Date(created + STORY_LIFETIME_MS).toISOString();
    expect(storyIsActive(expiry, Date.parse("2026-12-04T09:59:59Z"))).toBe(true);
    expect(storyIsActive(expiry, Date.parse("2026-12-04T10:00:00Z"))).toBe(false);
  });
});
describe("Calendario de partidos reservados", () => {
  it("solo incluye retos aceptados con club, fecha y reserva confirmada", () => {
    const challenge = {
      status: "accepted",
      booking_confirmed: true,
      scheduled_at: "2026-12-05T18:00:00Z",
      club_id: "club-1",
    };
    expect(calendarEligible(challenge)).toBe(true);
    expect(calendarEligible({ ...challenge, status: "pending" })).toBe(false);
    expect(calendarEligible({ ...challenge, booking_confirmed: false })).toBe(false);
    expect(calendarEligible({ ...challenge, club_id: null })).toBe(false);
    expect(calendarEligible({ ...challenge, scheduled_at: null })).toBe(false);
    expect(calendarEligible({ ...challenge, status: "cancelled" })).toBe(false);
  });
});

describe("Historias con vídeo y menciones", () => {
  it("acepta fotos de hasta 8 MB y vídeos de hasta 50 MB", () => {
    expect(storyMedia("image/jpeg", 8 * 1024 * 1024)).toEqual({ kind: "image", ext: "jpg" });
    expect(storyMedia("video/mp4", 50 * 1024 * 1024)).toEqual({ kind: "video", ext: "mp4" });
    expect(storyMedia("video/quicktime", 1000)).toEqual({ kind: "video", ext: "mov" });
    expect(() => storyMedia("image/png", 8 * 1024 * 1024 + 1)).toThrow();
    expect(() => storyMedia("video/mp4", 50 * 1024 * 1024 + 1)).toThrow();
    expect(() => storyMedia("application/pdf", 10)).toThrow();
  });
  it("limita los vídeos a 60 segundos", () => {
    expect(storyVideoDurationOk(60)).toBe(true);
    expect(storyVideoDurationOk(61)).toBe(false);
    expect(storyVideoDurationOk(Number.NaN)).toBe(false);
  });
  it("solo deja resubir al jugador mencionado, una vez y nunca al autor", () => {
    const story = { id: "s1", user_id: "ruben", mentioned: ["jacobo"] };
    expect(canReshareStory(story, "jacobo", [])).toBe(true);
    expect(canReshareStory(story, "mikel", [])).toBe(false);
    expect(canReshareStory(story, "ruben", [])).toBe(false);
    expect(canReshareStory(story, "jacobo", ["s1"])).toBe(false);
  });
});
