import "server-only";
import { createHash } from "node:crypto";
import { AnalysisError } from "../errors";

// Best effort per warm process. Keep only hashes, no shared user results.
const pending = new Set<string>();
let blockedUntil = 0;
const starts: number[] = [];
export function checkSharedLimit() {
  const now = Date.now();
  if (blockedUntil > now) throw new AnalysisError("busy", blockedUntil - now);
}
export function blockSharedLimit(delay: number) {
  blockedUntil = Math.max(blockedUntil, Date.now() + delay);
}
export async function guarded<T>(
  system: string,
  user: string,
  timeout: number,
  run: (signal: AbortSignal, deadline: number) => Promise<T>,
) {
  const now = Date.now();
  checkSharedLimit();
  const key = createHash("sha256").update(system).update(user).digest("hex");
  while (starts.length && starts[0] <= now - 60000) starts.shift();
  if (pending.has(key) || pending.size >= 4)
    throw new AnalysisError("busy", 2000);
  if (starts.length >= 30)
    throw new AnalysisError("busy", starts[0] + 60000 - now);
  pending.add(key);
  starts.push(now);
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const expired = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new AnalysisError("timeout"));
      }, timeout);
    });
    return await Promise.race([expired, run(controller.signal, now + timeout)]);
  } finally {
    clearTimeout(timer);
    pending.delete(key);
  }
}
