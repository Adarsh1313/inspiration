// Every keyboard shortcut in the hub, grouped by where it works. One list feeds the "?" sheet.
export type ShortcutGroup = { area: string; items: { keys: string[]; does: string }[] };

export const SHORTCUTS: ShortcutGroup[] = [
  { area: "Anywhere", items: [{ keys: ["?"], does: "Open this sheet" }, { keys: ["Esc"], does: "Close a drawer, overlay or menu" }] },
  {
    area: "Jobs Inbox",
    items: [
      { keys: ["J", "K"], does: "Next / previous role (also while the drawer is open)" },
      { keys: ["Enter"], does: "Open the role in the drawer" },
      { keys: ["Y", "N"], does: "Approve / drop the role" },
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
