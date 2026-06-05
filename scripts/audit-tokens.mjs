#!/usr/bin/env node
/**
 * Token audit — fails the build if any hex color outside the 23-token
 * allowlist (04-UIUX-BRIEF §2) appears in app/ or components/.
 * Run: npm run audit:tokens
 */
import { readFileSync } from "node:fs";
import { join, relative, extname } from "node:path";
import { readdirSync, statSync } from "node:fs";

const ROOT = process.cwd();
const SCAN_DIRS = ["app", "components"];
const SCAN_EXT = new Set([".ts", ".tsx", ".js", ".jsx", ".css", ".mdx"]);

// The 23 allowed tokens (uppercase, 6-digit).
const ALLOW = new Set(
  [
    "#FBF9F6", "#FFFFFF", "#F4F1EC", "#EBE8E3", "#ECEAE6", "#FBEEE0",
    "#D9EADD", "#4A7C59", "#EDF2EE", "#C7923A", "#FFF4E3", "#E8C78A",
    "#B04A3F", "#F6EDEC", "#1F1D1B", "#6B6560", "#A8A39C", "#C26660",
    "#1E3D6B", "#D19238", "#7A4A8A", "#3D9960", "#8A8580",
  ].map((h) => h.toUpperCase()),
);

const HEX = /#[0-9a-fA-F]{3,8}\b/g;

/** Normalize to uppercase 6-digit where possible (#abc -> #AABBCC). */
function normalize(hex) {
  let h = hex.toUpperCase();
  if (h.length === 4) {
    h = "#" + h[1] + h[1] + h[2] + h[2] + h[3] + h[3];
  }
  return h;
}

function* walk(dir) {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const name of entries) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) {
      if (name === "node_modules" || name === ".next") continue;
      yield* walk(full);
    } else if (SCAN_EXT.has(extname(name))) {
      yield full;
    }
  }
}

const violations = [];
for (const base of SCAN_DIRS) {
  for (const file of walk(join(ROOT, base))) {
    const lines = readFileSync(file, "utf8").split(/\r?\n/);
    lines.forEach((line, i) => {
      const matches = line.match(HEX);
      if (!matches) return;
      for (const raw of matches) {
        const hex = normalize(raw);
        if (!ALLOW.has(hex)) {
          violations.push({
            file: relative(ROOT, file),
            line: i + 1,
            hex: raw,
          });
        }
      }
    });
  }
}

if (violations.length > 0) {
  console.error(
    `\n  ✖ audit:tokens — ${violations.length} off-palette hex value(s) found:\n`,
  );
  for (const v of violations) {
    console.error(`    ${v.file}:${v.line}  ${v.hex}`);
  }
  console.error(
    "\n  Use one of the 23 tokens (tailwind.config.ts / lib/tokens.ts) instead.\n",
  );
  process.exit(1);
}

console.log("  ✓ audit:tokens — all hex values are within the 23-token palette.");
