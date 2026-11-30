// Server-only: guard and CORS for the /api/ext routes the hub extension calls.
import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { allowedOrigin, bearer, hashToken } from "./ext-token";
import { serviceClient } from "./supabase-service";

export type TokenRow = { id: string; revoked_at: string | null };
export type TokenLookup = (hash: string) => Promise<TokenRow | null>;

/** The token row a request may act as, or null: missing, unknown and revoked tokens all fail the same way. */
export async function checkToken(header: string | null, lookup: TokenLookup): Promise<TokenRow | null> {
  const token = bearer(header);
  if (!token) return null;
  const row = await lookup(hashToken(token));
  return row && !row.revoked_at ? row : null;
}

function corsHeaders(req: Request): Record<string, string> {
  const origin = allowedOrigin(req.headers.get("origin"), process.env.EXTENSION_ORIGIN);
  if (!origin) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
  };
}

export function json(req: Request, body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: corsHeaders(req) });
}

export function preflight(req: Request): NextResponse {
  return new NextResponse(null, { status: 204, headers: corsHeaders(req) });
}

/** Run an /api/ext handler with the service-role client, after the token check. */
export async function withExtension(req: Request, handler: (db: SupabaseClient) => Promise<NextResponse>): Promise<NextResponse> {
  const header = req.headers.get("authorization");
  if (!bearer(header)) return json(req, { error: "Token missing or revoked." }, 401);
  let db: SupabaseClient;
  try {
    db = serviceClient();
  } catch {
    return json(req, { error: "The hub is missing its service key." }, 503);
  }
  const row = await checkToken(header, async (hash) => {
    const { data } = await db.from("extension_tokens").select("id,revoked_at").eq("token_hash", hash).maybeSingle();
    return (data as TokenRow | null) ?? null;
  });
  if (!row) return json(req, { error: "Token missing or revoked." }, 401);
  void db.from("extension_tokens").update({ last_used_at: new Date().toISOString() }).eq("id", row.id).then(() => undefined);
  try {
    return await handler(db);
  } catch {
    return json(req, { error: "Something went wrong." }, 500);
  }
}
