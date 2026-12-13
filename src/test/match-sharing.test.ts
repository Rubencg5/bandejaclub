import { describe, expect, it } from "vitest";
import { followingMatchFilter } from "@/lib/match-sharing";

describe("Shared matches in Inicio", () => {
  it("includes a match where the viewer was added even without following its creator", () => {
    expect(followingMatchFilter(["viewer", "followed"], ["shared-match"]))
      .toBe("creator_id.in.(viewer,followed),id.in.(shared-match)");
  });
  it("keeps creator matches available when no other player has added the viewer", () => {
    expect(followingMatchFilter(["viewer"], [])).toBe("creator_id.in.(viewer)");
  });
  it("does not duplicate match IDs when a player is present in multiple rows", () => {
    expect(followingMatchFilter(["viewer", "viewer"], ["match", "match"]))
      .toBe("creator_id.in.(viewer),id.in.(match)");
  });
});