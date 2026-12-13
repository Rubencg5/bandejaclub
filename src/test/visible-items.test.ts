import { describe, expect, it } from "vitest";
import { splitVisibleItems } from "@/lib/visible-items";

describe("Compact presentation", () => {
  it("shows at most three items initially without losing the remaining items", () => {
    const items = ["a", "b", "c", "d", "e"];
    const result = splitVisibleItems(items);
    expect(result.visible).toEqual(["a", "b", "c"]);
    expect(result.remaining).toEqual(["d", "e"]);
    expect([...result.visible, ...result.remaining]).toEqual(items);
  });
  it("keeps shorter and empty lists intact", () => {
    expect(splitVisibleItems([1, 2])).toEqual({ visible: [1, 2], remaining: [] });
    expect(splitVisibleItems([])).toEqual({ visible: [], remaining: [] });
  });
});
