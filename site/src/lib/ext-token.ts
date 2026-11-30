// Extension tokens: random, shown once, stored only as a sha-256 hash.
import { createHash, randomBytes } from "node:crypto";

export const TOKEN_PREFIX = "hubx_";

export function newToken(): string {
  return TOKEN_PREFIX + randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/** The bearer token from an Authorization header, if it looks like an extension token. */
export function bearer(header: string | null): string | null {
  const t = header?.match(/^Bearer\s+(\S+)$/i)?.[1];
  return t && t.startsWith(TOKEN_PREFIX) ? t : null;
}

/** CORS: only Chrome extension pages may call /api/ext (and only the configured one, when set). */
export function allowedOrigin(origin: string | null, configured: string | undefined): string | null {
  if (!origin || !origin.startsWith("chrome-extension://")) return null;
  if (configured && origin !== configured) return null;
  return origin;
}
