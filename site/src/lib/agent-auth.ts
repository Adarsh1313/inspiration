// Server-only: guard for /api/agent routes (cloud routines, the email-tracker). Scoped bearer tokens, hashed at rest.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { NextResponse } from "next/server";
import { json } from "./ext-auth";
import { AGENT_PREFIX, bearer, hashToken, hasScope, type AgentScope } from "./ext-token";
import { serviceClient } from "./supabase-service";

export type AgentRow = { id: string; scopes: string[]; revoked_at: string | null };

/** The token row if it is live and carries the scope, else null. Pure apart from the lookup. */
export async function checkAgent(header: string | null, scope: AgentScope, lookup: (hash: string) => Promise<AgentRow | null>): Promise<AgentRow | null> {
  const token = bearer(header, AGENT_PREFIX);
  if (!token) return null;
  const row = await lookup(hashToken(token));
  return row && !row.revoked_at && hasScope(row.scopes, scope) ? row : null;
}

export async function withAgent(req: Request, scope: AgentScope, handler: (db: SupabaseClient) => Promise<NextResponse>): Promise<NextResponse> {
  const header = req.headers.get("authorization");
  if (!bearer(header, AGENT_PREFIX)) return json(req, { error: "Agent token missing, revoked or out of scope." }, 401);
  let db: SupabaseClient;
  try {
    db = serviceClient();
  } catch {
    return json(req, { error: "The hub is missing its service key." }, 503);
  }
  const row = await checkAgent(header, scope, async (hash) => {
    const { data } = await db.from("agent_tokens").select("id,scopes,revoked_at").eq("token_hash", hash).maybeSingle();
    return (data as AgentRow | null) ?? null;
  });
  if (!row) return json(req, { error: "Agent token missing, revoked or out of scope." }, 401);
  void db.from("agent_tokens").update({ last_used_at: new Date().toISOString() }).eq("id", row.id).then(() => undefined);
  try {
    return await handler(db);
  } catch {
    return json(req, { error: "Something went wrong." }, 500);
  }
}
