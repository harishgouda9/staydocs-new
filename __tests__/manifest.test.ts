import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

// vitest runs from the project root, so resolve public/ off the cwd.
const fromRoot = (...parts: string[]) => join(process.cwd(), ...parts);
const manifest = JSON.parse(readFileSync(fromRoot("public", "manifest.json"), "utf8")) as {
  name: string;
  start_url: string;
  display: string;
  theme_color: string;
  background_color: string;
  orientation: string;
  icons: { src: string; sizes: string; purpose?: string }[];
};

describe("PWA manifest (Lighthouse installability, 02-TRD §6)", () => {
  it("declares the install-critical fields", () => {
    expect(manifest.name).toBe("StayDocs");
    expect(manifest.start_url).toBe("/today");
    expect(manifest.display).toBe("standalone");
    expect(manifest.theme_color).toBe("#FBF9F6");
    expect(manifest.background_color).toBe("#FBF9F6");
    expect(manifest.orientation).toBe("portrait");
  });

  it("ships 192 and 512 maskable icons that exist on disk", () => {
    const sizes = manifest.icons.map((i) => i.sizes);
    expect(sizes).toContain("192x192");
    expect(sizes).toContain("512x512");
    expect(manifest.icons.every((i) => (i.purpose ?? "").includes("maskable"))).toBe(true);
    for (const icon of manifest.icons) {
      expect(existsSync(fromRoot("public", icon.src.replace(/^\//, "")))).toBe(true);
    }
    expect(existsSync(fromRoot("public", "apple-touch-icon.png"))).toBe(true);
  });

  it("uses only named brand-token colors (no off-palette hex)", () => {
    expect([manifest.theme_color, manifest.background_color]).toEqual(["#FBF9F6", "#FBF9F6"]);
  });
});
