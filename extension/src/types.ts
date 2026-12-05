/** What the extension knows about a tab, read from the page itself. */
export type PageMeta = {
  url: string;
  title?: string;
  author?: string;
  site_name?: string;
  thumb_url?: string;
  duration_s?: number;
  selection?: string;
};

/** A Watch item as the hub returns it. */
export type Item = { id: string; source_url: string; source_type: "youtube" | "x-post" | "page"; title: string; notes: string; rev: number };

export type Settings = { hubUrl: string; token: string };

export type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; error: string };

/** Messages to the background worker. */
export type Request =
  | { type: "getItem"; url: string }
  | { type: "saveItem"; meta: PageMeta }
  | { type: "append"; meta: PageMeta; line: string }
  | { type: "saveNotes"; id: string; text: string; base_rev: number }
  | { type: "saveJob"; job: { url: string; role: string; company: string; jd_text: string; years_text?: string; posted_on?: string } }
  | { type: "status" };

export type Status = { configured: boolean; queued: number; lastError: string | null };
