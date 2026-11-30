// Side panel: the current tab's Watch item, a Save button, and the notes editor (autosave, compare-and-set).
import { continueList, indent } from "../../site/src/lib/projects/day-blocks";
import { withConflictCopy } from "../../site/src/lib/watch/notes";
import type { ApiResult, Item, PageMeta, Request, Status } from "./types";
import { readJob, type JobMeta } from "./job-meta";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const settingsForm = $<HTMLFormElement>("settings");
const hubUrlInput = $<HTMLInputElement>("hub-url");
const tokenInput = $<HTMLInputElement>("token");
const pageBox = $<HTMLElement>("page");
const titleEl = $<HTMLElement>("page-title");
const urlEl = $<HTMLElement>("page-url");
const saveBtn = $<HTMLButtonElement>("save");
const editorWrap = $<HTMLElement>("editor-wrap");
const editor = $<HTMLTextAreaElement>("editor");
const openHub = $<HTMLAnchorElement>("open-hub");
const statusEl = $<HTMLElement>("status");
const jobBox = $<HTMLDetailsElement>("job");
const jobForm = $<HTMLFormElement>("job-form");
const jobRole = $<HTMLInputElement>("job-role");
const jobCompany = $<HTMLInputElement>("job-company");
let job: JobMeta | null = null;

const SAVE_DELAY_MS = 800;

let item: Item | null = null;
let tabUrl = "";
let dirty = false;
let saving = false;
let timer: ReturnType<typeof setTimeout> | undefined;

const send = <T>(msg: Request) => chrome.runtime.sendMessage(msg) as Promise<T>;

function say(text: string) {
  statusEl.textContent = text;
}

async function showStatus() {
  const s = await send<Status>({ type: "status" });
  if (!s.configured) return say("Add your hub URL and token to start.");
  if (s.lastError) return say(s.queued ? `Queued (${s.queued}): ${s.lastError}` : s.lastError);
  say(s.queued ? `Queued (${s.queued})` : dirty ? "Editing…" : item ? "Saved" : "");
}

/** Reads title, og tags, video length and the selection from the page itself. Runs in the tab. */
function readMeta(): PageMeta {
  const meta = (sel: string) => document.querySelector(sel)?.getAttribute("content") || undefined;
  const video = document.querySelector("video");
  return {
    url: location.href,
    title: meta('meta[property="og:title"]') || document.title,
    site_name: meta('meta[property="og:site_name"]'),
    thumb_url: meta('meta[property="og:image"]'),
    author: meta('meta[name="author"]'),
    duration_s: video && Number.isFinite(video.duration) ? video.duration : undefined,
    selection: String(getSelection() ?? "").slice(0, 2000) || undefined,
  };
}

async function currentTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function pageMeta(): Promise<PageMeta> {
  const tab = await currentTab();
  try {
    const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id! }, func: readMeta });
    if (res?.result) return res.result as PageMeta;
  } catch {
    // Not scriptable (chrome:// pages, the web store) or no access: fall back to what the tab says.
  }
  return { url: tab.url ?? "", title: tab.title };
}

function render() {
  titleEl.textContent = item?.title ?? "Not saved yet";
  urlEl.textContent = tabUrl;
  saveBtn.hidden = !!item;
  editorWrap.hidden = !item;
  if (item && !dirty) editor.value = item.notes;
  if (item) chrome.storage.local.get("hubUrl").then(({ hubUrl }) => (openHub.href = `${hubUrl}/watch?item=${item!.id}`));
}

/** Load the item for the active tab, unless the user is mid-edit. */
async function load() {
  const { hubUrl, token } = await chrome.storage.local.get(["hubUrl", "token"]);
  if (!hubUrl || !token) {
    settingsForm.hidden = false;
    pageBox.hidden = true;
    return showStatus();
  }
  if (dirty) return;
  const tab = await currentTab();
  tabUrl = tab?.url ?? "";
  pageBox.hidden = false;
  if (!/^https?:/.test(tabUrl)) {
    item = null;
    titleEl.textContent = "This tab can't be saved.";
    urlEl.textContent = "";
    saveBtn.hidden = true;
    editorWrap.hidden = true;
    return showStatus();
  }
  jobBox.hidden = false;
  job = null;
  jobBox.open = false;
  const r = await send<ApiResult<{ item: Item }>>({ type: "getItem", url: tabUrl });
  item = r.ok ? r.data.item : null;
  if (!r.ok && r.status !== 404) say(r.error);
  else void showStatus();
  render();
}

async function saveNotes() {
  if (!item || saving) return;
  saving = true;
  const mine = editor.value;
  const r = await send<ApiResult<{ ok: boolean; notes: string; rev: number }>>({ type: "saveNotes", id: item.id, text: mine, base_rev: item.rev });
  saving = false;
  if (!r.ok) {
    say(`Not saved: ${r.error}`);
    return;
  }
  if (r.data.ok) {
    item = { ...item, notes: r.data.notes, rev: r.data.rev };
    dirty = editor.value !== mine; // typed more while saving
    if (dirty) schedule();
  } else {
    // Someone (the hub or the note box) changed it: keep both, then save the merge.
    item = { ...item, notes: r.data.notes, rev: r.data.rev };
    editor.value = withConflictCopy(r.data.notes, mine);
    dirty = editor.value !== r.data.notes;
    if (dirty) schedule();
  }
  void showStatus();
}

function schedule() {
  clearTimeout(timer);
  timer = setTimeout(saveNotes, SAVE_DELAY_MS);
}

editor.addEventListener("input", () => {
  dirty = true;
  say("Editing…");
  schedule();
});

// List help, same as the hub: Enter continues `- ` and `1. ` lists, Tab / Shift+Tab indent.
editor.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
    const next = continueList(editor.value, editor.selectionStart);
    if (!next) return;
    e.preventDefault();
    editor.value = next.text;
    editor.setSelectionRange(next.caret, next.caret);
  } else if (e.key === "Tab") {
    const next = indent(editor.value, { start: editor.selectionStart, end: editor.selectionEnd }, e.shiftKey ? -1 : 1);
    if (!next) return;
    e.preventDefault();
    editor.value = next.text;
    editor.setSelectionRange(next.start, next.end);
  } else return;
  editor.dispatchEvent(new Event("input"));
});

editor.addEventListener("blur", () => {
  if (dirty) {
    clearTimeout(timer);
    void saveNotes();
  }
});

saveBtn.addEventListener("click", async () => {
  saveBtn.disabled = true;
  const meta = await pageMeta();
  const r = await send<ApiResult<{ item: Item }> & { queued?: boolean }>({ type: "saveItem", meta });
  saveBtn.disabled = false;
  if (r.ok) {
    item = r.data.item;
    render();
    void showStatus();
    editor.focus();
  } else say(r.queued ? "Offline: queued, will save when the hub is back." : r.error);
});

$<HTMLButtonElement>("settings-btn").addEventListener("click", async () => {
  const { hubUrl } = await chrome.storage.local.get("hubUrl");
  hubUrlInput.value = (hubUrl as string) ?? "";
  tokenInput.value = "";
  settingsForm.hidden = !settingsForm.hidden;
});

settingsForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  let origin: string;
  try {
    origin = new URL(hubUrlInput.value.trim()).origin;
  } catch {
    return say("That hub URL isn't valid.");
  }
  // The extension may only talk to the hub's own origin; Chrome asks once.
  const granted = await chrome.permissions.request({ origins: [`${origin}/*`] });
  if (!granted) return say("Chrome needs permission to reach the hub.");
  const token = tokenInput.value.trim();
  const next: { hubUrl: string; token?: string } = { hubUrl: origin };
  if (token) next.token = token;
  await chrome.storage.local.set(next);
  settingsForm.hidden = true;
  dirty = false;
  void load();
});

// Save as a job: read the posting when the section opens, let the fields be corrected, then send.
jobBox.addEventListener("toggle", async () => {
  if (!jobBox.open || job) return;
  const tab = await currentTab();
  try {
    const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id! }, func: readJob });
    job = (res?.result as JobMeta) ?? null;
  } catch {
    job = { url: tab.url ?? "", role: tab.title ?? "", company: "", jd_text: "" };
  }
  jobRole.value = job?.role ?? "";
  jobCompany.value = job?.company ?? "";
});

jobForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!job) return;
  const r = await send<ApiResult<{ created: boolean }>>({ type: "saveJob", job: { ...job, role: jobRole.value.trim(), company: jobCompany.value.trim() } });
  say(r.ok ? (r.data.created ? "Saved to the jobs Inbox." : "That role is already in the hub.") : r.error);
  if (r.ok) jobBox.open = false;
});

chrome.tabs.onActivated.addListener(() => {
  dirty = false;
  void load();
});
chrome.tabs.onUpdated.addListener((_id, change, tab) => {
  if (tab.active && change.url) {
    dirty = false;
    void load();
  }
});
window.addEventListener("focus", () => void load());
chrome.storage.onChanged.addListener((c) => {
  if (c.queue || c.lastError) void showStatus();
});

void load();
