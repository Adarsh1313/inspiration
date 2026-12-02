/** Turns a plain-text job description into readable blocks: paragraphs and bullet lists. */
export type JdBlock = { kind: "p"; text: string } | { kind: "ul"; items: string[] };

const BULLET = /^\s*(?:[-*•●▪–]|\d{1,2}[.)])\s+(.*)$/;

export function jdBlocks(text: string | null | undefined): JdBlock[] {
  const blocks: JdBlock[] = [];
  let list: string[] | null = null;
  const flush = () => {
    if (list?.length) blocks.push({ kind: "ul", items: list });
    list = null;
  };
  for (const raw of (text ?? "").replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trim();
    if (!line) {
      flush();
      continue;
    }
    const m = raw.match(BULLET);
    if (m && m[1].trim()) {
      (list ??= []).push(m[1].trim());
      continue;
    }
    flush();
    const last = blocks[blocks.length - 1];
    // Soft-wrapped lines of one paragraph join up; a short line ending in ":" starts its own block.
    if (last?.kind === "p" && !last.text.endsWith(":") && raw.match(/^\S/) && !/^[A-Z][^.]{0,40}:$/.test(line)) last.text += ` ${line}`;
    else blocks.push({ kind: "p", text: line });
  }
  flush();
  return blocks;
}
