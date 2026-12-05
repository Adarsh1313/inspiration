// LinkedIn job pages: a "Save to hub" button next to the job's title. The role lands in the hub's /jobs Inbox.
import { readJob } from "./job-meta";
import type { ApiResult } from "./types";

const BTN_ID = "hubx-save-job";

function place() {
  if (!/\/jobs\//.test(location.pathname) || document.getElementById(BTN_ID)) return;
  const anchor = document.querySelector(".job-details-jobs-unified-top-card__job-title, .jobs-unified-top-card__job-title, .t-24.job-details-jobs-unified-top-card__job-title");
  if (!anchor) return;
  const btn = document.createElement("button");
  btn.id = BTN_ID;
  btn.type = "button";
  btn.className = "hubx-save-job";
  btn.textContent = "Save to hub";
  btn.addEventListener("click", async () => {
    btn.disabled = true;
    btn.textContent = "Saving…";
    const r = (await chrome.runtime.sendMessage({ type: "saveJob", job: readJob() })) as ApiResult<{ created: boolean }>;
    btn.textContent = r.ok ? (r.data.created ? "Saved to To review" : "Already in the hub") : r.error;
    if (!r.ok) btn.disabled = false;
  });
  anchor.insertAdjacentElement("afterend", btn);
}

// LinkedIn swaps the job pane without a page load: re-check when the page changes.
let last = "";
new MutationObserver(() => {
  if (location.href !== last) {
    last = location.href;
    document.getElementById(BTN_ID)?.remove();
  }
  place();
}).observe(document.documentElement, { childList: true, subtree: true });
place();
