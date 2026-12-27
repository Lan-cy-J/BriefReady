import "server-only";
import {
  mkdirSync,
  readFileSync,
  writeFileSync,
  renameSync,
  existsSync,
} from "node:fs";
import { randomUUID } from "node:crypto";
import type { Review } from "./model";

export type Row = {
  id: string;
  owner_hash: string;
  client_hash: string;
  version: number;
  record: Review;
};
export async function storage(
  id: string,
  write?: Row,
): Promise<Row | undefined> {
  const url = process.env.SUPABASE_URL,
    key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url && !key && process.env.NODE_ENV !== "production") {
    // Single-process local development only. Keep files outside the public tree.
    const dir = ".briefready-reviews",
      file = dir + "/" + id;
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const old: Row | undefined = existsSync(file)
      ? JSON.parse(readFileSync(file, "utf8"))
      : undefined;
    if (!write) return old;
    if ((old?.version ?? -1) + 1 !== write.version) return;
    const tmp = file + "." + randomUUID();
    writeFileSync(tmp, JSON.stringify(write), { mode: 0o600 });
    renameSync(tmp, file);
    return write;
  }
  if (!url || !key) throw Error("Missing review configuration");
  const insert = write?.version === 0;
  const query = insert
    ? ""
    : "?id=eq." + id + (write ? "&version=eq." + (write.version - 1) : "");
  const res = await fetch(url + "/rest/v1/brief_reviews" + query, {
    method: !write ? "GET" : insert ? "POST" : "PATCH",
    cache: "no-store",
    redirect: "error",
    headers: {
      apikey: key,
      // New Supabase secret keys are not JWTs.
      ...(!key.startsWith("sb_secret_")
        ? { Authorization: "Bearer " + key }
        : {}),
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: write ? JSON.stringify(write) : undefined,
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw Error("Review database unavailable");
  return (await res.json())[0];
}
