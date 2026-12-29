import { z } from "zod";
import type { Picked } from "./projectPlan";

// Read only the fields consumed by the simulator. The workspace owns sharing.
const share = z.object({
  id: z.uuid(),
  revision: z.int().positive(),
  owner: z.string().regex(/^[a-f0-9]{64}$/),
});
function readIndex(projectId: string) {
  const raw = localStorage.getItem("briefready:reviews:" + projectId);
  return share.array().parse(raw ? JSON.parse(raw) : []);
}
export function versions(projectId: string) {
  try {
    return readIndex(projectId).map(({ id, revision }, index, all) => ({
      id,
      revision,
      number: all.length - index,
    }));
  } catch {
    return null;
  }
}
const event = z.object({ at: z.iso.datetime(), name: z.string().min(1) });
const record = z.object({
  revoked: z.boolean(),
  brief: z.object({
    revision: z.int().positive(),
    workflows: z
      .array(
        z.object({
          simulationId: z.string(),
          questionId: z.string(),
          requirementId: z.string(),
          alternativeId: z.string(),
          itemId: z.string(),
        }),
      )
      .optional(),
    items: z.array(
      z.object({ id: z.string(), title: z.string(), detail: z.string() }),
    ),
    questions: z.array(z.object({ id: z.string(), text: z.string() })),
  }),
  events: z.array(
    z.discriminatedUnion("kind", [
      event.extend({ kind: z.enum(["approved", "rejected"]), id: z.string() }),
      event.extend({
        kind: z.literal("answer"),
        id: z.string(),
        text: z.string(),
      }),
      event.extend({ kind: z.literal("agreed") }),
    ]),
  ),
});
export type Feedback = z.infer<typeof record>;
export async function readFeedback(
  projectId: string,
  id: string,
  signal: AbortSignal,
) {
  const link = readIndex(projectId).find((x) => x.id === id);
  if (!link) throw Error("Share unavailable");
  const res = await fetch("/api/review", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "read", id, key: link.owner }),
    cache: "no-store",
    redirect: "error",
    signal,
  });
  if (!res.ok) throw Error("Review unavailable");
  const data = record.parse((await res.json()).record);
  if (data.brief.revision !== link.revision) throw Error("Unexpected revision");
  return data;
}
export function feedbackFor(
  data: Feedback,
  revision: number,
  { flow, option }: Picked,
) {
  const { question, requirement } = flow;
  const item = data.brief.items.find((i) => i.id === "q/" + question.id);
  const general = data.brief.items.find((i) => i.id === "r/" + requirement.id);
  const target = item ?? general;
  const sameRevision = data.brief.revision === revision;
  // Older snapshots have no workflow IDs. Newer ones must identify this exact option.
  const shared = data.brief.workflows?.filter((w) => w.itemId === item?.id);
  const sameOption =
    shared === undefined ||
    (shared.length === 1 &&
      shared[0].simulationId === flow.simulation.id &&
      shared[0].alternativeId === option.id &&
      shared[0].questionId === question.id &&
      shared[0].requirementId === requirement.id);
  const matches =
    sameOption &&
    !!item &&
    sameRevision &&
    !data.revoked &&
    flow.current === option.id &&
    requirement.status === "approved" &&
    question.status === "answered" &&
    item.title === requirement.title &&
    (item.detail === question.question + " — " + option.proposedDecision ||
      (shared?.length === 1 && item.detail === option.proposedDecision));
  const votes = data.events.filter(
    (e) => e.kind !== "agreed" && e.kind !== "answer" && e.id === target?.id,
  );
  const related = new Set([
    question.id,
    ...option.proposedStateChanges.activateQuestionIds,
  ]);
  const answers = data.events.flatMap((e) => {
    if (e.kind !== "answer" || !related.has(e.id)) return [];
    const q = data.brief.questions.find((x) => x.id === e.id);
    return q ? [{ ...e, question: q.text }] : [];
  });
  return { target, matches, vote: votes.at(-1), answers };
}
