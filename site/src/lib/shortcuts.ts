// Every keyboard shortcut in the hub, grouped by where it works. One list feeds the "?" sheet.
export type ShortcutGroup = { area: string; items: { keys: string[]; does: string }[] };

/** "G then a letter" jumps to a page, from anywhere that is not a text field. */
export const GO_TO: { key: string; href: string; label: string; area: string }[] = [
  { key: "t", href: "/today", label: "Today", area: "today" },
  { key: "j", href: "/jobs", label: "Jobs", area: "jobs" },
  { key: "e", href: "/jobs/cold-email", label: "Cold email", area: "cold-email" },
  { key: "p", href: "/projects", label: "Projects", area: "projects" },
  { key: "l", href: "/loops", label: "Loops", area: "loops" },
  { key: "d", href: "/design", label: "Design", area: "design" },
  { key: "w", href: "/watch", label: "Watch notes", area: "watch" },
  { key: "h", href: "/thoughts", label: "Thoughts", area: "thoughts" },
];

export const goHref = (key: string) => GO_TO.find((g) => g.key === key.toLowerCase())?.href ?? null;

export const SHORTCUTS: ShortcutGroup[] = [
  { area: "Anywhere", items: [{ keys: ["?"], does: "Open this sheet" }, { keys: ["Esc"], does: "Close a drawer, overlay or menu" }] },
  { area: "Go to", items: GO_TO.map((g) => ({ keys: ["G", g.key.toUpperCase()], does: g.label })) },
  {
    area: "Jobs New tab",
    items: [
      { keys: ["J", "K"], does: "Next / previous role" },
      { keys: ["Y"], does: "Start outreach" },
      { keys: ["N"], does: "Skip the role" },
    ],
  },
  {
    area: "Thoughts wall",
    items: [
      { keys: ["N"], does: "New note" },
      { keys: ["Space", "drag"], does: "Pan" },
      { keys: ["+", "-"], does: "Zoom in / out" },
      { keys: ["Shift", "1"], does: "Fit all notes" },
      { keys: ["Shift", "0"], does: "Reset zoom" },
      { keys: ["Del"], does: "Delete the selection" },
    ],
  },
  { area: "Watch notes (YouTube, extension)", items: [{ keys: ["Alt", "N"], does: "Open or cancel the note box over the video" }, { keys: ["Enter"], does: "Save the note" }] },
  { area: "Paste bars", items: [{ keys: ["Enter"], does: "Save" }, { keys: ["Esc"], does: "Discard" }] },
];

/** The shortcuts to show in a Command center Controls block: "G then letter" plus the page's own keys. */
export function controlKeys(area: string): { keys: string[]; does: string }[] {
  const go = GO_TO.find((g) => g.area === area);
  const own = SHORTCUTS.find((g) => g.area === ({ jobs: "Jobs New tab", thoughts: "Thoughts wall", watch: "Watch notes (YouTube, extension)" } as Record<string, string>)[area])?.items ?? [];
  return [...(go ? [{ keys: ["G", go.key.toUpperCase()], does: `Go to ${go.label}` }] : []), ...own.slice(0, 3)];
}

/** Tips for a page's carousel: the page's own keys first, then its "G" jump, then the keys that work anywhere. */
export function tipsFor(area: string): { keys: string[]; does: string }[] {
  const own = SHORTCUTS.find((g) => g.area === ({ jobs: "Jobs New tab", thoughts: "Thoughts wall", watch: "Watch notes (YouTube, extension)" } as Record<string, string>)[area])?.items ?? [];
  const go = GO_TO.find((g) => g.area === area);
  return [...own, ...(go ? [{ keys: ["G", go.key.toUpperCase()], does: `Jump to ${go.label} from anywhere` }] : []), { keys: ["?"], does: "See every shortcut" }, { keys: ["Esc"], does: "Close a drawer, overlay or menu" }];
}
