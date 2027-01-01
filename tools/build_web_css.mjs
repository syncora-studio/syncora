// Build the single render-blocking CSS bundle for the web app.
// Order must match the cascade order of the original <link> tags in index.html.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const stylesDir = path.join(root, "web", "styles");

export const CSS_ORDER = [
  "base.css",
  "mobile.css",
  "cinema.css",
  "silver.css",
  "product-shell.css",
  "social-ui.css",
  "studio.css",
  "video-explorer.css",
  "cinema-pulse.css",
  "reelroom.css",
  "poster.css",
  "nocturne.css",
  "obsidian.css",
  "obsidian-v2.css",
  "obsidian-v3.css",
  "brand-intro.css",
  "legal.css",
  "tv-lite.css",
];

export function minifyCss(css) {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ")
    .replace(/\s*([{};,])\s*/g, "$1")
    .trim();
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const parts = [];
  for (const file of CSS_ORDER) {
    const full = path.join(stylesDir, file);
    if (!fs.existsSync(full)) {
      console.error(`Missing stylesheet: ${file}`);
      process.exit(1);
    }
    parts.push(fs.readFileSync(full, "utf8"));
  }
  const bundle = minifyCss(parts.join("\n"));
  const outFile = path.join(stylesDir, "syncora.bundle.css");
  fs.writeFileSync(outFile, `${bundle}\n`, "utf8");
  console.log(`Wrote ${path.relative(root, outFile)} (${(bundle.length / 1024).toFixed(1)} KB)`);
}
