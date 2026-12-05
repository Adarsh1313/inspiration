// Polite fetch: 10 s timeout, one retry, generic User-Agent, bounded concurrency.
const UA = "Mozilla/5.0 (compatible; personal-hub-job-fetcher)";

export async function fetchText(url: string, o: { retries?: number; timeoutMs?: number } = {}): Promise<string> {
  let last: unknown;
  for (let i = 0; i <= (o.retries ?? 1); i++) {
    try {
      const res = await fetch(url, { headers: { "user-agent": UA, accept: "application/json,text/html" }, signal: AbortSignal.timeout(o.timeoutMs ?? 10_000) });
      if (!res.ok) throw new Error(`${res.status} ${url}`);
      return await res.text();
    } catch (e) {
      last = e;
    }
  }
  throw last instanceof Error ? last : new Error(String(last));
}
export async function fetchJson(url: string, o: { retries?: number; timeoutMs?: number } = {}): Promise<unknown> {
  return JSON.parse(await fetchText(url, o));
}

export async function pool<T, R>(items: T[], n: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}
