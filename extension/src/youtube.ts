// YouTube watch pages: a note button on the player and Alt+N open a box over the video (fullscreen too).
// It pauses, pre-fills the current time, and Enter appends the line to this video's Watch notes, then resumes.
import { formatTime } from "./timecode";
import { NUDGE_SHOW_MS, shouldNudge, type NudgeState } from "./nudge";
import type { ApiResult, Item, PageMeta } from "./types";

const BOX_ID = "hubx-box";
const BTN_ID = "hubx-btn";

let wasPlaying = false;

const player = () => document.querySelector<HTMLElement>("#movie_player");
const video = () => document.querySelector<HTMLVideoElement>("#movie_player video");
const isWatch = () => location.pathname === "/watch" && new URLSearchParams(location.search).has("v");

function meta(): PageMeta {
  const v = new URLSearchParams(location.search).get("v");
  const vid = video();
  const channel = document.querySelector("#owner #channel-name a, ytd-channel-name a")?.textContent?.trim();
  return {
    url: `https://www.youtube.com/watch?v=${v}`,
    title: document.title.replace(/\s*-\s*YouTube\s*$/, "").replace(/^\(\d+\)\s*/, ""),
    author: channel || undefined,
    duration_s: vid && Number.isFinite(vid.duration) ? vid.duration : undefined,
  };
}

// Toasts and the nudge go on whatever is fullscreen (if it holds the player), else on the player, so they show in both.
function host(): HTMLElement | null {
  const p = player();
  const fs = document.fullscreenElement as HTMLElement | null;
  return fs && p && fs.contains(p) ? fs : p;
}

function toast(text: string, kind: "ok" | "warn" = "ok") {
  const h = host();
  if (!h) return;
  document.querySelector(".hubx-toast")?.remove();
  const el = document.createElement("div");
  el.className = "hubx-toast";
  el.dataset.kind = kind;
  el.setAttribute("role", "status");
  el.innerHTML = kind === "ok" ? `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg><span></span>` : "<span></span>";
  el.querySelector("span")!.textContent = text;
  h.appendChild(el);
  setTimeout(() => el.remove(), 3000);
}

// ---- Nudge: once per video, after a few seconds of playback, unless the video already has notes ----
const DISMISS_KEY = "hubx-nudge-off";
const NUDGE_ID = "hubx-nudge";
let nudge: NudgeState & { vid: string | null; last: number } = { vid: null, playedS: 0, shown: false, dismissed: false, noted: false, hasNotes: null, last: 0 };

function dismissedList(): string[] {
  try {
    return JSON.parse(sessionStorage.getItem(DISMISS_KEY) ?? "[]") as string[];
  } catch {
    return [];
  }
}

function resetNudge() {
  const v = new URLSearchParams(location.search).get("v");
  nudge = { vid: v, playedS: 0, shown: false, dismissed: !!v && dismissedList().includes(v), noted: false, hasNotes: null, last: 0 };
  document.getElementById(NUDGE_ID)?.remove();
  if (!isWatch() || nudge.dismissed) return;
  chrome.runtime
    .sendMessage({ type: "getItem", url: meta().url })
    .then((r: ApiResult<{ item: Item }>) => {
      if (nudge.vid === v) nudge.hasNotes = !!r?.ok && !!r.data?.item?.notes?.trim();
    })
    .catch(() => undefined);
}

function dismissNudge(forVideo: boolean) {
  document.getElementById(NUDGE_ID)?.remove();
  if (!forVideo || !nudge.vid) return;
  nudge.dismissed = true;
  try {
    sessionStorage.setItem(DISMISS_KEY, JSON.stringify([...dismissedList(), nudge.vid].slice(-50)));
  } catch {
    // private mode: the dismissal holds until the next video
  }
}

function showNudge() {
  const h = host();
  if (!h || document.getElementById(NUDGE_ID) || document.getElementById(BOX_ID)) return;
  nudge.shown = true;
  const el = document.createElement("div");
  el.id = NUDGE_ID;
  el.className = "hubx-nudge";
  el.setAttribute("role", "status");
  el.innerHTML = `<span>Worth keeping? <kbd>Alt</kbd>+<kbd>N</kbd> to note · <kbd>Alt</kbd>+<kbd>X</kbd> to hide</span>
    <button type="button" class="hubx-nudge-go">Take a note</button>
    <button type="button" class="hubx-nudge-off">Not this video</button>`;
  el.addEventListener("click", (e) => e.stopPropagation()); // a click here must not toggle play
  el.querySelector(".hubx-nudge-go")!.addEventListener("click", () => {
    dismissNudge(false);
    open();
  });
  el.querySelector(".hubx-nudge-off")!.addEventListener("click", () => dismissNudge(true));
  h.appendChild(el);
  setTimeout(() => el.remove(), NUDGE_SHOW_MS);
}

// Count real playback (small forward steps), not seeks or page time.
document.addEventListener(
  "timeupdate",
  (e) => {
    const v = e.target as HTMLVideoElement;
    if (!isWatch() || v.paused || !v.closest("#movie_player")) return;
    const step = v.currentTime - nudge.last;
    nudge.last = v.currentTime;
    if (step > 0 && step < 2) nudge.playedS += step;
    if (shouldNudge(nudge)) showNudge();
  },
  true,
);

function close(resume: boolean) {
  document.getElementById(BOX_ID)?.remove();
  if (resume && wasPlaying) void video()?.play();
}

function open() {
  if (!isWatch() || document.getElementById(BOX_ID)) return;
  const h = player();
  const vid = video();
  if (!h || !vid) return;
  document.getElementById(NUDGE_ID)?.remove();
  wasPlaying = !vid.paused;
  vid.pause();
  const stamp = formatTime(vid.currentTime);

  const box = document.createElement("form");
  box.id = BOX_ID;
  box.className = "hubx-box";
  box.innerHTML = `<label class="hubx-label" for="hubx-input">Note at <span class="hubx-time"></span></label>
    <input id="hubx-input" class="hubx-input" autocomplete="off" spellcheck="true" />
    <span class="hubx-hint">Enter to save · Esc or Alt+N to cancel</span>`;
  box.querySelector(".hubx-time")!.textContent = stamp;
  const input = box.querySelector<HTMLInputElement>("input")!;
  input.value = `${stamp} `;

  // Keep YouTube's own shortcuts (k, j, f, space…) out of the box while typing.
  for (const type of ["keydown", "keyup", "keypress"] as const) {
    input.addEventListener(type, (e) => {
      e.stopPropagation();
      if (type === "keydown" && (e as KeyboardEvent).key === "Escape") {
        e.preventDefault();
        close(true);
      }
    });
  }
  box.addEventListener("click", (e) => e.stopPropagation()); // a click in the box must not toggle play
  box.addEventListener("submit", async (e) => {
    e.preventDefault();
    const line = input.value.trim();
    if (line === stamp || !line) return close(true);
    close(true);
    const r = (await chrome.runtime.sendMessage({ type: "append", meta: meta(), line })) as ApiResult<{ item: Item }> & { queued?: boolean };
    nudge.noted = true;
    if (r.ok) toast("Saved to Watch notes");
    else if (r.queued) toast("Offline: note queued", "warn");
    else toast(r.error, "warn");
  });

  h.appendChild(box);
  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);
}

function addButton() {
  if (!isWatch() || document.getElementById(BTN_ID)) return;
  const controls = document.querySelector(".ytp-right-controls");
  if (!controls) return;
  const btn = document.createElement("button");
  btn.id = BTN_ID;
  btn.className = "ytp-button hubx-btn";
  btn.type = "button";
  btn.title = "Note at this moment (Alt+N)";
  btn.setAttribute("aria-label", "Note at this moment");
  btn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h10l4 4v12H5z M15 4v4h4 M8 12h8 M8 16h5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>`;
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    open();
  });
  controls.prepend(btn);
}

window.addEventListener(
  "keydown",
  (e) => {
    if (!e.altKey || e.ctrlKey || e.metaKey || (e.code !== "KeyN" && e.code !== "KeyX")) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.isContentEditable || ((t.tagName === "INPUT" || t.tagName === "TEXTAREA") && t.id !== "hubx-input"))) return;
    // Alt+X hides the nudge for this video; it does nothing when no nudge is up.
    if (e.code === "KeyX") {
      if (!document.getElementById(NUDGE_ID)) return;
      e.preventDefault();
      e.stopPropagation();
      return dismissNudge(true);
    }
    e.preventDefault();
    e.stopPropagation();
    // Alt+N toggles: in fullscreen Chrome keeps Esc for itself, so this is the reliable way to cancel there.
    if (document.getElementById(BOX_ID)) close(true);
    else open();
  },
  true,
);

// Esc in fullscreen exits fullscreen before the page sees it; treat leaving fullscreen as cancel.
document.addEventListener("fullscreenchange", () => {
  if (!document.fullscreenElement && document.getElementById(BOX_ID)) close(true);
});

// YouTube is a single-page app: re-add the button after each navigation, and drop a box left from the last video.
document.addEventListener("yt-navigate-finish", () => {
  close(false);
  addButton();
  resetNudge();
});
addButton();
resetNudge();
new MutationObserver(() => addButton()).observe(document.documentElement, { childList: true, subtree: true });
