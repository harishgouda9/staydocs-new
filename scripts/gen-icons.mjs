/**
 * Generate the PWA icon set from the brand mark (Phase 11, F8 / 02-TRD §6).
 *
 * Outputs square PNGs on the brand canvas (#FBF9F6, the manifest background) with
 * the mark inside the maskable safe zone (~66% of the canvas, well within the 80%
 * mask circle), so Android/iOS can crop to any shape without clipping the logo:
 *
 *   public/icon-192.png          192×192  purpose "any maskable"
 *   public/icon-512.png          512×512  purpose "any maskable"
 *   public/apple-touch-icon.png  180×180  iOS home-screen (solid bg, no alpha)
 *
 * Re-run with `node scripts/gen-icons.mjs` if the mark changes. Source of truth
 * for the mark is the design extract; the only colors used are named tokens.
 */
import sharp from "sharp";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(
  root,
  ".design-extract/staydocs-screen/project/uploads/icon_-_StayDocs-removebg-preview.png",
);
const OUT = join(root, "public");

// Brand canvas (manifest background_color / theme). One of the 23 named tokens.
const CANVAS = { r: 0xfb, g: 0xf9, b: 0xf6, alpha: 1 };

/** Square icon: mark scaled to `coverage` of the canvas, centered on CANVAS. */
async function makeIcon(size, coverage, outName) {
  const inner = Math.round(size * coverage);
  const mark = await sharp(SRC)
    .resize(inner, inner, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .toBuffer();

  await sharp({
    create: { width: size, height: size, channels: 4, background: CANVAS },
  })
    .composite([{ input: mark, gravity: "center" }])
    .png()
    .toFile(join(OUT, outName));
  console.log(`wrote public/${outName} (${size}×${size}, mark ${Math.round(coverage * 100)}%)`);
}

await makeIcon(192, 0.66, "icon-192.png");
await makeIcon(512, 0.66, "icon-512.png");
// Apple touch icon: iOS adds its own rounding, so the mark can be a touch larger
// and the background must be opaque (iOS ignores alpha and uses black otherwise).
await makeIcon(180, 0.72, "apple-touch-icon.png");
