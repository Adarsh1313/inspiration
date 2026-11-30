// Builds the hub extension into dist/ (load it unpacked from chrome://extensions).
//   pnpm --filter extension build          one build
//   pnpm --filter extension watch          rebuild on change
import { context, build } from "esbuild";
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
mkdirSync(dist, { recursive: true });

const options = {
  absWorkingDir: root,
  entryPoints: {
    background: "src/background.ts",
    youtube: "src/youtube.ts",
    linkedin: "src/linkedin.ts",
    panel: "src/panel.ts",
    "panel-style": "src/panel.css",
    "youtube-style": "src/youtube.css",
  },
  outdir: dist,
  bundle: true,
  format: "iife", // content scripts can't be modules; one format keeps the build simple
  target: "chrome120",
  loader: { ".css": "css" },
  logLevel: "info",
};

for (const f of ["manifest.json", "panel.html"]) copyFileSync(join(root, "src", f), join(dist, f));

if (process.argv.includes("--watch")) {
  const ctx = await context(options);
  await ctx.watch();
} else {
  await build(options);
}
