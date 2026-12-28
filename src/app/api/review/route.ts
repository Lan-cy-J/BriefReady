import { createHash, randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import { project } from "@/shared/contracts";
import { append, response, snapshot } from "@/features/workspace/review/model";
import { storage } from "@/features/workspace/review/storage";

const auth = { id: z.uuid(), key: z.string().regex(/^[a-f0-9]{64}$/) };
import { message } from "@/shared/contracts/scopeChange";
const command = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("create"), project }),
  z.strictObject({
    action: z.literal("baseline"),
    ...auth,
    message: message.optional(),
  }),
  z.strictObject({ action: z.literal("read"), ...auth }),
  z.strictObject({
    action: z.literal("respond"),
    ...auth,
    version: z.int().nonnegative(),
    event: response,
  }),
  z.strictObject({ action: z.literal("revoke"), ...auth }),
]);
const hash = (key: string) => createHash("sha256").update(key).digest("hex");
const fail = (error: string, status: number) =>
  Response.json({ error }, { status });
export async function POST(req: Request) {
  if (
    req.headers.get("content-type") !== "application/json" ||
    req.headers.get("sec-fetch-site") === "cross-site"
  )
    return fail("Invalid request.", 403);
  const raw = await req.text();
  if (raw.length > 500000) return fail("Brief too large to share.", 413);
  const parsed = command.safeParse(
    await Promise.resolve()
      .then(() => JSON.parse(raw))
      .catch(() => null),
  );
  if (!parsed.success) return fail("Check your link or response.", 400);
  const input = parsed.data;
  try {
    if (input.action === "create") {
      const id = randomUUID(),
        owner = randomBytes(32).toString("hex"),
        client = randomBytes(32).toString("hex");
      const brief = snapshot(input.project);
      if (!brief.items.length)
        return fail("Add a requirement before sharing.", 400);
      const record = {
        brief,
        created: new Date().toISOString(),
        events: [],
        revoked: false,
      };
      await storage(id, {
        id,
        owner_hash: hash(owner),
        client_hash: hash(client),
        version: 0,
        record,
      });
      return Response.json({ id, owner, client, record });
    }
    const row = await storage(input.id);
    const secret = hash(input.key);
    const owner = row?.owner_hash === secret;
    if (!row || (!owner && (row.client_hash !== secret || row.record.revoked)))
      return fail("This link is invalid or revoked.", 404);
    if (input.action === "baseline") {
      if (!owner) return fail("Owner access required.", 403);
      const { brief, events, revoked } = row.record;
      const last = events.at(-1);
      if (revoked || last?.kind !== "agreed")
        return fail("Agreement unavailable.", 409);
      if (!input.message)
        return Response.json({ brief, at: last.at, name: last.name });
      try {
        const { detect } = await import("@/features/intelligence/scopeChange");
        return Response.json({
          at: last.at,
          revision: brief.revision,
          changes: await detect(brief, input.message),
        });
      } catch {
        return fail(
          "Could not verify changes. Check the message or retry when the analysis service is available.",
          422,
        );
      }
    }
    if (input.action === "read") return Response.json({ record: row.record });
    if ((input.action === "revoke") !== owner)
      return fail("Access denied.", 403);
    const record =
      input.action === "revoke"
        ? { ...row.record, revoked: true }
        : input.version === row.version && append(row.record, input.event);
    if (
      !record ||
      !(await storage(input.id, { ...row, version: row.version + 1, record }))
    )
      return fail(
        "Review changed or locked. Refresh before trying again.",
        409,
      );
    return Response.json({ record });
  } catch {
    return fail(
      "Review storage unavailable. Check server configuration or retry.",
      503,
    );
  }
}
