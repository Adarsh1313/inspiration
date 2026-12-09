// Server-only GitHub calls for the projects agent: create issues and read the state of the PR that closes one.
import type { PrState } from "./projects/requests";

type Fetch = typeof fetch;
const API = "https://api.github.com";

export class GitHubError extends Error {}

function headers(token: string) {
  return { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "Content-Type": "application/json" };
}

export function githubToken(): string {
  const t = process.env.GITHUB_TOKEN;
  if (!t) throw new GitHubError("GITHUB_TOKEN is not set on the hub.");
  return t;
}

/** Create the label if it is missing (422 = it already exists). */
export async function ensureLabel(repo: string, label: string, token: string, f: Fetch = fetch): Promise<void> {
  const res = await f(`${API}/repos/${repo}/labels`, {
    method: "POST",
    headers: headers(token),
    body: JSON.stringify({ name: label, color: "6E56CF", description: "Approved in the Inspiration hub; the nightly routine opens a PR" }),
  });
  if (!res.ok && res.status !== 422) throw new GitHubError(`Could not create the ${label} label (${res.status}).`);
}

export async function createIssue(repo: string, title: string, body: string, labels: string[], token: string, f: Fetch = fetch): Promise<{ number: number; url: string }> {
  for (const l of labels) await ensureLabel(repo, l, token, f);
  const res = await f(`${API}/repos/${repo}/issues`, { method: "POST", headers: headers(token), body: JSON.stringify({ title, body, labels }) });
  if (!res.ok) throw new GitHubError(res.status === 404 || res.status === 403 ? `The hub's GitHub token can't open issues in ${repo}.` : `GitHub said ${res.status}.`);
  const data = (await res.json()) as { number: number; html_url: string };
  return { number: data.number, url: data.html_url };
}

/** Add a label to an existing issue, creating the label first if the repo lacks it. */
export async function labelIssue(repo: string, issue: number, label: string, token: string, f: Fetch = fetch): Promise<void> {
  await ensureLabel(repo, label, token, f);
  const res = await f(`${API}/repos/${repo}/issues/${issue}/labels`, { method: "POST", headers: headers(token), body: JSON.stringify({ labels: [label] }) });
  if (!res.ok) throw new GitHubError(`Could not label #${issue} in ${repo} (${res.status}).`);
}

type SearchItem = { state: "open" | "closed"; pull_request?: { merged_at: string | null }; html_url: string };

/** Map a PR search result to a state: merged wins, then open, then closed. Pure. */
export function prStateFrom(items: SearchItem[]): { state: PrState; url: string | null } {
  const prs = items.filter((i) => i.pull_request);
  const merged = prs.find((p) => p.pull_request?.merged_at);
  if (merged) return { state: "merged", url: merged.html_url };
  const open = prs.find((p) => p.state === "open");
  if (open) return { state: "open", url: open.html_url };
  if (prs[0]) return { state: "closed", url: prs[0].html_url };
  return { state: "none", url: null };
}

/** The PR that mentions the issue (the routine writes "Closes #n"). */
export async function issuePrState(repo: string, issue: number, token: string, f: Fetch = fetch): Promise<{ state: PrState; url: string | null }> {
  const q = encodeURIComponent(`repo:${repo} is:pr "#${issue}" in:body`);
  const res = await f(`${API}/search/issues?q=${q}&per_page=5`, { headers: headers(token) });
  if (!res.ok) return { state: "none", url: null };
  const data = (await res.json()) as { items: SearchItem[] };
  return prStateFrom(data.items ?? []);
}
