import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

interface InstallManifest {
  name: string;
  display: string;
  theme_color: string;
  scope: string;
  start_url: string;
  icons: { src: string; sizes: string; purpose: string }[];
}

const manifest = JSON.parse(readFileSync("public/manifest.webmanifest", "utf8")) as InstallManifest;

describe("Bandeja home-screen configuration", () => {
  it("opens Bandeja standalone on an existing app destination", () => {
    expect(manifest.name).toBe("Bandeja");
    expect(manifest.display).toBe("standalone");
    expect(manifest.scope).toBe("/");
    expect(manifest.start_url).toBe("/feed");
  });

  it("uses the requested white browser theme", () => {
    expect(manifest.theme_color).toBe("#FFFFFF");
  });

  it("ships real 192 and 512 pixel icons plus a maskable 512 pixel icon", () => {
    expect(manifest.icons.map(({ src, sizes, purpose }) => ({ src, sizes, purpose }))).toEqual([
      { src: "/icons/icon-192.png", sizes: "192x192", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", purpose: "maskable" },
    ]);
    for (const icon of manifest.icons) {
      const png = readFileSync(`public${icon.src}`);
      const expectedSize = Number(icon.sizes.split("x")[0]);
      expect(png.subarray(1, 4).toString()).toBe("PNG");
      expect(png.readUInt32BE(16)).toBe(expectedSize);
      expect(png.readUInt32BE(20)).toBe(expectedSize);
    }
  });

  it("ships the 180 pixel iOS icon", () => {
    const png = readFileSync("public/icons/apple-touch-icon-180.png");
    expect(png.readUInt32BE(16)).toBe(180);
    expect(png.readUInt32BE(20)).toBe(180);
  });

  it("points the favicon at the 192 pixel icon", () => {
    const root = readFileSync("src/routes/__root.tsx", "utf8");
    expect(root).toContain('rel: "icon", href: "/icons/icon-192.png"');
    expect(root).toContain('rel: "apple-touch-icon", href: "/icons/apple-touch-icon-180.png"');
  });
});
