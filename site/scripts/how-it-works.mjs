// Draws one Excalidraw-style diagram per page from src/lib/how-it-works.json into public/how-it-works/<page>.svg.
// Run: node scripts/how-it-works.mjs. Colours are the oklch values of tokens in design/tokens.css (an <img> cannot read CSS variables).
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const pages = JSON.parse(readFileSync(new URL("../src/lib/how-it-works.json", import.meta.url), "utf8"));
const outDir = new URL("../public/how-it-works/", import.meta.url);
mkdirSync(outDir, { recursive: true });

// Token values (design/tokens.css, light and dark).
const T = {
  light: { bg: "oklch(0.995 0 0)", ink: "oklch(0.18 0.005 260)", muted: "oklch(0.52 0.006 260)", line: "oklch(0.86 0.004 260)", you: "oklch(0.72 0.15 85)", hub: "oklch(0.55 0.15 255)", sunken: "oklch(0.975 0.002 260)" },
  dark: { bg: "oklch(0.19 0.004 260)", ink: "oklch(0.95 0.003 260)", muted: "oklch(0.68 0.006 260)", line: "oklch(0.32 0.006 260)", you: "oklch(0.82 0.14 90)", hub: "oklch(0.72 0.13 255)", sunken: "oklch(0.13 0.004 260)" },
};

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const W = 960, PAD = 32, BOX_W = 170, GAP = 34;

/** Wrap text to lines of about n characters. */
function wrap(text, n) {
  const out = [];
  let cur = "";
  for (const w of text.split(" ")) {
    if ((cur + " " + w).trim().length > n) { out.push(cur.trim()); cur = w; } else cur += " " + w;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

// Small seeded wobble so every box looks hand-drawn but the file is stable.
let seed = 7;
const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280 - 0.5) * 3;
const roughRect = (x, y, w, h) => `M${x + rnd()} ${y + rnd()} L${x + w + rnd()} ${y + rnd()} L${x + w + rnd()} ${y + h + rnd()} L${x + rnd()} ${y + h + rnd()} Z`;

function box(x, y, text, cls) {
  const lines = wrap(text, 20);
  const h = 22 + lines.length * 18;
  const t = lines.map((l, i) => `<tspan x="${x + BOX_W / 2}" dy="${i ? 18 : 0}">${esc(l)}</tspan>`).join("");
  return { h, svg: `<path class="${cls}" d="${roughRect(x, y, BOX_W, h)}"/><text class="t" text-anchor="middle" x="${x + BOX_W / 2}" y="${y + 26}">${t}</text>` };
}

function lane(label, items, y, cls) {
  let x = PAD + 90, svg = `<text class="lane ${cls}-t" x="${PAD}" y="${y + 30}">${label}</text>`, maxH = 0;
  const boxes = items.map((it) => { const b = box(x, y, it, cls); const bx = x; x += BOX_W + GAP; maxH = Math.max(maxH, b.h); return { ...b, x: bx }; });
  boxes.forEach((b, i) => {
    svg += b.svg;
    if (i < boxes.length - 1) {
      const ax = b.x + BOX_W + 3, ay = y + 20 + rnd();
      svg += `<path class="arrow" d="M${ax} ${ay} L${ax + GAP - 6} ${ay + rnd() / 3}" marker-end="url(#ah)"/>`;
    }
  });
  return { svg, h: maxH, right: x - GAP };
}

function draw(p) {
  seed = p.page.length * 31;
  const width = Math.max(W, PAD + 90 + Math.max(p.you.length, p.hub.length) * (BOX_W + GAP) + PAD);
  let y = PAD, body = "";
  body += `<text class="title" x="${PAD}" y="${y + 24}">${esc(p.label)}</text>`;
  body += `<text class="purpose" x="${PAD}" y="${y + 50}">${esc(p.purpose)}</text>`;
  y += 78;
  const you = lane("You", p.you, y, "you");
  body += you.svg; y += you.h + 34;
  // Hand-off arrow between the lanes.
  body += `<path class="arrow dash" d="M${PAD + 90 + BOX_W / 2} ${y - 32} L${PAD + 90 + BOX_W / 2 + 4} ${y - 4}" marker-end="url(#ah)"/>`;
  const hub = lane("Hub", p.hub, y, "hub");
  body += hub.svg; y += hub.h + 30;
  // Side paths and Remember.
  const colW = (width - PAD * 2 - 24) / 2;
  const sideLines = p.side.flatMap((s) => wrap("→ " + s, 52));
  const remLines = p.remember.flatMap((s) => wrap("• " + s, 52));
  const h = 40 + Math.max(sideLines.length, remLines.length) * 20;
  body += `<path class="side" d="${roughRect(PAD, y, colW, h)}"/><text class="lane" x="${PAD + 14}" y="${y + 26}">Side paths</text>`;
  body += sideLines.map((l, i) => `<text class="t" x="${PAD + 14}" y="${y + 50 + i * 20}">${esc(l)}</text>`).join("");
  const rx = PAD + colW + 24;
  body += `<path class="rem" d="${roughRect(rx, y, colW, h)}"/><text class="lane" x="${rx + 14}" y="${y + 26}">Remember</text>`;
  body += remLines.map((l, i) => `<text class="t" x="${rx + 14}" y="${y + 50 + i * 20}">${esc(l)}</text>`).join("");
  y += h + PAD;
  const css = (c) => `svg{background:${c.bg}}.title{font:700 26px var(--f);fill:${c.ink}}.purpose{font:16px var(--f);fill:${c.muted}}.lane{font:700 16px var(--f);fill:${c.ink}}.you-t{fill:${c.you}}.hub-t{fill:${c.hub}}.t{font:14px var(--f);fill:${c.ink}}.you{fill:none;stroke:${c.you};stroke-width:2}.hub{fill:none;stroke:${c.hub};stroke-width:2}.side{fill:${c.sunken};stroke:${c.line};stroke-width:1.5;stroke-dasharray:6 5}.rem{fill:none;stroke:${c.ink};stroke-width:2}.arrow{fill:none;stroke:${c.muted};stroke-width:1.75}.dash{stroke-dasharray:5 4}#ah path{fill:${c.muted}}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${y}" width="${width}" height="${y}" role="img" aria-label="${esc(p.label)}: how it works">
<style>:root{--f:"Segoe Print","Bradley Hand","Comic Neue",cursive}${css(T.light)}@media (prefers-color-scheme:dark){${css(T.dark)}}</style>
<defs><marker id="ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10 z"/></marker></defs>
${body}
</svg>
`;
}

for (const p of pages) writeFileSync(new URL(`${p.page}.svg`, outDir), draw(p));
console.log(`wrote ${pages.length} diagrams`);
