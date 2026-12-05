// One headless Haiku call (claude -p, no tools, no Chrome). Returns the reply text.
import { spawn } from "node:child_process";
import { cliResult } from "./runner-core";

export function askHaiku(prompt: string, timeoutMs = 3 * 60_000): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn("claude", ["-p", "--output-format", "json", "--model", "haiku"], { shell: process.platform === "win32", stdio: ["pipe", "pipe", "pipe"] });
    let out = "";
    let err = "";
    const timer = setTimeout(() => child.kill(), timeoutMs);
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("close", (code) => {
      clearTimeout(timer);
      try {
        const r = cliResult(out);
        if (r.isError || code !== 0) return reject(new Error(`claude exited ${code}: ${(r.text || err).slice(0, 300)}`));
        resolve(r.text);
      } catch (e) {
        reject(new Error(`${e instanceof Error ? e.message : e} ${err.slice(0, 200)}`));
      }
    });
    child.stdin.end(prompt);
  });
}
