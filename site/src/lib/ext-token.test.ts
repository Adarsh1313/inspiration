import { describe, expect, it } from "vitest";
import { allowedOrigin, bearer, hashToken, newToken, TOKEN_PREFIX } from "./ext-token";

describe("extension tokens", () => {
  it("are random, prefixed and hash the same way every time", () => {
    const a = newToken();
    const b = newToken();
    expect(a).not.toBe(b);
    expect(a.startsWith(TOKEN_PREFIX)).toBe(true);
    expect(a.length).toBeGreaterThan(40);
    expect(hashToken(a)).toBe(hashToken(a));
    expect(hashToken(a)).not.toBe(hashToken(b));
    expect(hashToken(a)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("bearer only reads extension tokens", () => {
    expect(bearer("Bearer hubx_abc")).toBe("hubx_abc");
    expect(bearer("bearer hubx_abc")).toBe("hubx_abc");
    expect(bearer("Bearer other")).toBeNull();
    expect(bearer(null)).toBeNull();
  });

  it("allowedOrigin accepts only chrome extensions, and only the configured one when set", () => {
    expect(allowedOrigin("chrome-extension://abc", undefined)).toBe("chrome-extension://abc");
    expect(allowedOrigin("chrome-extension://abc", "chrome-extension://xyz")).toBeNull();
    expect(allowedOrigin("https://evil.example", undefined)).toBeNull();
    expect(allowedOrigin(null, undefined)).toBeNull();
  });
});
