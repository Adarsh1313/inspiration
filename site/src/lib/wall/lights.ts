// Traffic light per note, from the status of the Send to Claude request that carried it.
//   wait = it needs you (a drafted issue waits for your approval)
//   busy = Claude has it (queued, being drafted, or approved and waiting for a PR)
//   done = finished; go and check it
export type Light = "wait" | "busy" | "done";

type Req = { status: string; created_at: string; payload: { note_ids?: unknown } | null };

const LIGHT: Record<string, Light | null> = { drafted: "wait", pending: "busy", drafting: "busy", approved: "busy", done: "done", rejected: null };

/** The latest request for each note decides its light. Rejected requests show nothing. */
export function noteLights(requests: Req[]): Record<string, Light> {
  const out: Record<string, Light> = {};
  const newestFirst = [...requests].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const seen = new Set<string>();
  for (const r of newestFirst) {
    const ids = Array.isArray(r.payload?.note_ids) ? (r.payload!.note_ids as unknown[]).filter((x): x is string => typeof x === "string") : [];
    const light = LIGHT[r.status] ?? null;
    for (const id of ids) {
      if (seen.has(id)) continue;
      seen.add(id);
      if (light) out[id] = light;
    }
  }
  return out;
}

export const LIGHT_LABEL: Record<Light, string> = { wait: "Waiting for you", busy: "With Claude", done: "Done: check it" };

/** The project a group sends to: its remembered one, else the project with the same name. */
export function projectForGroup(group: { name: string; project_id?: string | null } | null, projects: { id: string; name: string }[]): string | null {
  if (!group) return null;
  if (group.project_id && projects.some((p) => p.id === group.project_id)) return group.project_id;
  const name = group.name.trim().toLowerCase();
  return name ? (projects.find((p) => p.name.trim().toLowerCase() === name)?.id ?? null) : null;
}
