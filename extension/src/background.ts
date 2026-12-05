// Service worker: the only part that talks to the hub. Listeners are registered at top level (MV3 rule).
import { readJob } from "./job-meta";
import { due, enqueue, expire, failed, jobId, succeeded, type Job, type NewJob } from "./queue";
import type { ApiResult, Item, PageMeta, Request, Settings, Status } from "./types";

const FLUSH_ALARM = "hub-flush";

async function settings(): Promise<Settings | null> {
  const { hubUrl, token } = await chrome.storage.local.get(["hubUrl", "token"]);
  return typeof hubUrl === "string" && hubUrl && typeof token === "string" && token ? { hubUrl, token } : null;
}

async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<ApiResult<T>> {
  const s = await settings();
  if (!s) return { ok: false, status: 0, error: "Add your hub URL and token first." };
  try {
    const res = await fetch(new URL(path, s.hubUrl), {
      method: init.method ?? "GET",
      headers: { Authorization: `Bearer ${s.token}`, "Content-Type": "application/json" },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
    const data = (await res.json().catch(() => ({}))) as T & { error?: string };
    return res.ok ? { ok: true, data } : { ok: false, status: res.status, error: data.error ?? `Hub said ${res.status}.` };
  } catch {
    return { ok: false, status: 0, error: "Offline or the hub is unreachable." };
  }
}

/** Worth retrying later: offline, timeouts and server errors. A 4xx (bad token, bad link) is not. */
const retryable = (status: number) => status === 0 || status === 429 || status >= 500;

const saveItem = (meta: PageMeta) => api<{ item: Item }>("/api/ext/items", { method: "POST", body: meta });
const appendLine = (id: string, line: string) => api<{ notes: string; rev: number }>(`/api/ext/items/${id}/append`, { method: "POST", body: { line } });

/** Save the page if needed, then add the line. */
async function saveAndAppend(meta: PageMeta, line: string): Promise<ApiResult<{ item: Item }>> {
  const saved = await saveItem(meta);
  if (!saved.ok) return saved;
  const added = await appendLine(saved.data.item.id, line);
  if (!added.ok) return added;
  return { ok: true, data: { item: { ...saved.data.item, notes: added.data.notes, rev: added.data.rev } } };
}

// ---- Queue ----

async function getQueue(): Promise<Job[]> {
  const { queue } = await chrome.storage.local.get("queue");
  return Array.isArray(queue) ? (queue as Job[]) : [];
}

async function setQueue(queue: Job[]) {
  await chrome.storage.local.set({ queue });
  await chrome.action.setBadgeText({ text: queue.length ? String(Math.min(queue.length, 99)) : "" });
  const alarm = await chrome.alarms.get(FLUSH_ALARM);
  if (queue.length && !alarm) await chrome.alarms.create(FLUSH_ALARM, { periodInMinutes: 1 });
  if (!queue.length && alarm) await chrome.alarms.clear(FLUSH_ALARM);
}

let queueLock: Promise<unknown> = Promise.resolve();
/** Queue changes run one at a time so two writers never drop each other's jobs. */
function mutateQueue(fn: (q: Job[]) => Job[] | Promise<Job[]>): Promise<void> {
  const run = queueLock.then(async () => setQueue(await fn(await getQueue())));
  queueLock = run.catch(() => undefined);
  return run;
}

async function queueJob(job: NewJob, error: string) {
  await mutateQueue((q) => enqueue(q, job, Date.now(), jobId(Date.now())));
  await chrome.storage.local.set({ lastError: error });
}

let flushing = false;
async function flush() {
  if (flushing) return;
  flushing = true;
  try {
    await mutateQueue((q) => expire(q, Date.now()));
    for (const job of due(await getQueue(), Date.now())) {
      const r = job.kind === "append" ? await saveAndAppend(job.meta, job.line) : await saveItem(job.meta);
      if (r.ok) await mutateQueue((q) => succeeded(q, job.id));
      else if (retryable(r.status)) await mutateQueue((q) => failed(q, job.id, Date.now(), r.error));
      else {
        await mutateQueue((q) => failed(q, job.id, Date.now(), r.error)); // keep it; a fixed token lets it through
        await chrome.storage.local.set({ lastError: r.error });
      }
    }
    if ((await getQueue()).length === 0) await chrome.storage.local.set({ lastError: null });
  } finally {
    flushing = false;
  }
}

// ---- Messages ----

async function handle(msg: Request): Promise<unknown> {
  switch (msg.type) {
    case "getItem":
      return api<{ item: Item }>(`/api/ext/items?url=${encodeURIComponent(msg.url)}`);
    case "saveItem": {
      const r = await saveItem(msg.meta);
      if (!r.ok && retryable(r.status)) {
        await queueJob({ kind: "save", meta: msg.meta }, r.error);
        return { ...r, queued: true };
      }
      return r;
    }
    case "append": {
      const r = await saveAndAppend(msg.meta, msg.line);
      if (!r.ok && retryable(r.status)) {
        await queueJob({ kind: "append", meta: msg.meta, line: msg.line }, r.error);
        return { ...r, queued: true };
      }
      return r;
    }
    case "saveNotes":
      return api<{ ok: boolean; notes: string; rev: number }>(`/api/ext/items/${msg.id}/notes`, {
        method: "POST",
        body: { text: msg.text, base_rev: msg.base_rev },
      });
    case "saveJob":
      return api<{ id: string; created: boolean }>("/api/ext/jobs", { method: "POST", body: msg.job });
    case "status": {
      const { lastError } = await chrome.storage.local.get("lastError");
      const status: Status = { configured: !!(await settings()), queued: (await getQueue()).length, lastError: (lastError as string | null) ?? null };
      return status;
    }
  }
}

chrome.runtime.onMessage.addListener((msg: Request, _sender, sendResponse) => {
  handle(msg).then(sendResponse, (e) => sendResponse({ ok: false, status: 0, error: String(e) }));
  return true; // async response
});

chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === FLUSH_ALARM) void flush();
});
chrome.runtime.onStartup.addListener(() => void flush());
chrome.runtime.onInstalled.addListener(() => {
  void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  void flush();
});
chrome.storage.onChanged.addListener((changes) => {
  if (changes.token || changes.hubUrl) void flush(); // a new token may unblock queued writes
});

// ---- Alt+J: save the job page in front of you to To review ----

/** A short note on the page itself, so you see the result without opening anything. */
function toast(message: string) {
  const el = document.createElement("div");
  el.setAttribute("role", "status");
  el.textContent = message;
  el.style.cssText = "position:fixed;z-index:2147483647;right:16px;bottom:16px;max-width:320px;padding:10px 14px;border-radius:10px;background:#111;color:#fff;font:14px system-ui,sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.3)";
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

async function saveJobFromTab(tab: chrome.tabs.Tab | undefined) {
  if (!tab?.id || !tab.url || !/^https?:/.test(tab.url)) return;
  const say = (message: string) => chrome.scripting.executeScript({ target: { tabId: tab.id! }, func: toast, args: [message] }).catch(() => undefined);
  try {
    const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: readJob });
    const job = res?.result;
    if (!job?.role || !job.company) return void (await say("Hub: could not read a job here. Use the side panel to fill it in."));
    const r = await api<{ created: boolean }>("/api/ext/jobs", { method: "POST", body: job });
    await say(r.ok ? (r.data.created ? `Saved to To review: ${job.role}` : "Already in the hub") : `Hub: ${r.error}`);
  } catch {
    await say("Hub: could not read this page.");
  }
}

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === "save-job") void saveJobFromTab(tab);
});
