// Pure helpers for the design loop: wants / avoid lists and the block they become in a repo's DESIGN.md.

export const BLOCK_START = "<!-- hub:wants-avoid -->";
export const BLOCK_END = "<!-- /hub:wants-avoid -->";

/** One item per non-empty line, trimmed, duplicates (ignoring case) dropped. */
export function parseLines(text: string): string[] {
  return dedupe(text.split(/\r?\n/));
}

export function dedupe(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const item = raw.trim().replace(/^[-*]\s+/, "");
    const key = item.toLowerCase();
    if (!item || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

/** A rejected pick's reason joins "avoid" unless it is already there. */
export function addAvoid(avoid: string[], reason: string): string[] {
  return dedupe([...avoid, reason]);
}

/** The markdown block written into a project's design/DESIGN.md. */
export function wantsAvoidBlock(wants: string[], avoid: string[]): string {
  const list = (items: string[]) => (items.length ? items.map((i) => `- ${i}`).join("\n") : "- (none yet)");
  return [
    BLOCK_START,
    "## Wants / avoid",
    "",
    "Kept in the Inspiration hub (project card → Design wants / avoid). Edit it there; this block is overwritten.",
    "",
    "**Wants**",
    "",
    list(wants),
    "",
    "**Avoid**",
    "",
    list(avoid),
    BLOCK_END,
  ].join("\n");
}

/** Replace the block between the markers, or append it. Text outside the markers is never touched. */
export function replaceBlock(markdown: string, block: string): string {
  const start = markdown.indexOf(BLOCK_START);
  const end = markdown.indexOf(BLOCK_END);
  if (start !== -1 && end > start) return markdown.slice(0, start) + block + markdown.slice(end + BLOCK_END.length);
  const base = markdown.replace(/\s*$/, "");
  return `${base}${base ? "\n\n" : ""}${block}\n`;
}
