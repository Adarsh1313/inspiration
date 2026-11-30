// Extension tokens: random, shown once, stored only as a sha-256 hash.
import { createHash, randomBytes } from "node:crypto";

export const TOKEN_PREFIX = "hubx_";
/** Agent tokens (cloud routines, the email-tracker): scoped, same storage rules. */
export const AGENT_PREFIX = "huba_";

export function newToken(prefix = TOKEN_PREFIX): string {
  return prefix + randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/** The bearer token from an Authorization header, if it looks like an extension token. */
export function bearer(header: string | null, prefix = TOKEN_PREFIX): string | null {
  const t = header?.match(/^Bearer\s+(\S+)$/i)?.[1];
  return t && t.startsWith(prefix) ? t : null;
}

export const AGENT_SCOPES = ["jobs", "cold-email", "brief"] as const;
export type AgentScope = (typeof AGENT_SCOPES)[number];

/** A token may act only within the scopes it was created with. */
export function hasScope(scopes: string[] | null | undefined, needed: AgentScope): boolean {
  return !!scopes?.includes(needed);
}

/** CORS: only Chrome extension pages may call /api/ext (and only the configured one, when set). */
export function allowedOrigin(origin: string | null, configured: string | undefined): string | null {
  if (!origin || !origin.startsWith("chrome-extension://")) return null;
  if (configured && origin !== configured) return null;
  return origin;
}
