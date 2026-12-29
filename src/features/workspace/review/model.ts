import { selectedWorkflows } from "./workflows";
import { z } from "zod";
import type { Project } from "@/shared/contracts";
import {
  currentScope,
  revisedQuestion,
  objectiveNeedsReview,
  reviewRequired,
  includedDeliverables,
} from "@/shared/domain/scope";
import { pendingQuestions } from "@/shared/store/selectors";
import { displayId } from "../format";

// Only copy the client-facing material. Never send the request, evidence or edit trail.
export function snapshot(p: Project) {
  const items = p.requirements
    .filter((r) => r.applicability)
    .flatMap((r) => {
      const choices = p.questions.filter(
        (q) =>
          q.requirementId === r.id &&
          q.status === "answered" &&
          r.status === "approved",
      );
      const base = { label: displayId(p, r.id), title: r.title };
      if (choices.length)
        return choices.map((q) => {
          const decision = p.decisions.findLast((d) => d.questionId === q.id);
          return {
            ...base,
            id: "q/" + q.id,
            detail:
              (revisedQuestion(p, q.id) ? "" : q.question + " — ") +
              (decision?.selectedValue || q.answer || r.description),
          };
        });
      return [
        {
          ...base,
          id: "r/" + r.id,
          detail:
            r.status === "excluded"
              ? "Excluded · " + r.exclusionReason
              : r.status === "approved"
                ? r.description
                : r.status === "confirmed"
                  ? "Included"
                  : "Needs clarification",
        },
      ];
    });
  return {
    title: p.title,
    revision: p.revision,
    objective: objectiveNeedsReview(p) ? currentScope(p) : p.objective,
    items,
    workflows: selectedWorkflows(p, items),
    deliverables: includedDeliverables(p).map((d) => d.title),
    criteria: p.acceptanceCriteria,
    questions: pendingQuestions(p).map((q) => ({
      id: q.id,
      text: q.question,
      label: displayId(p, q.requirementId),
    })),
    needsRevision:
      reviewRequired(p) ||
      p.requirements.some(
        (r) => r.applicability && ["missing", "unclear"].includes(r.status),
      ),
  };
}
const name = z.string().trim().min(1).max(80);
export const response = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.enum(["approved", "rejected"]),
    id: z.string(),
    name,
  }),
  z.strictObject({
    kind: z.literal("answer"),
    id: z.string(),
    text: z.string().trim().min(1).max(2000),
    name,
  }),
  z.strictObject({ kind: z.literal("agreed"), name }),
]);
export type ResponseEvent = z.infer<typeof response>;
export type Review = {
  brief: ReturnType<typeof snapshot>;
  created: string;
  revoked: boolean;
  events: (ResponseEvent & { at: string })[];
};
export function vote(review: Review, id: string) {
  return review.events.findLast(
    (e) => (e.kind === "approved" || e.kind === "rejected") && e.id === id,
  )?.kind;
}
export function canAgree(r: Review) {
  return (
    !r.revoked &&
    !r.brief.needsRevision &&
    !r.brief.questions.length &&
    r.brief.items.length > 0 &&
    r.brief.items.every((i) => vote(r, i.id) === "approved")
  );
}
export function append(r: Review, event: ResponseEvent): Review | undefined {
  if (
    r.revoked ||
    r.events.at(-1)?.kind === "agreed" ||
    r.events.length >= 1000
  )
    return;
  if (event.kind === "agreed") {
    if (!canAgree(r)) return;
  } else if (event.kind === "answer") {
    if (!r.brief.questions.some((q) => q.id === event.id)) return;
  } else if (
    !r.brief.items.some((i) => i.id === event.id) ||
    vote(r, event.id) === event.kind
  )
    return;
  return {
    ...r,
    events: [...r.events, { ...event, at: new Date().toISOString() }],
  };
}

function itemText(item: Review["brief"]["items"][number]) {
  return item.label + " · " + item.title + " — " + item.detail;
}

export function eventText(brief: Review["brief"], event: ResponseEvent) {
  if (event.kind === "agreed") return "Final brief";
  if (event.kind === "answer") {
    const q = brief.questions.find((q) => q.id === event.id);
    return (q ? q.label + " · " + q.text : event.id) + " — " + event.text;
  }
  const item = brief.items.find((i) => i.id === event.id);
  return item ? itemText(item) : event.id;
}

export function agreedBrief({ brief, events, created }: Review) {
  if (events.at(-1)?.kind !== "agreed") throw Error("Final approval required");
  return [
    brief.title,
    "Agreed revision " + brief.revision + " · Shared " + created,
    brief.objective,
    ...brief.items.map(itemText),
    ...(brief.workflows ?? []).map(
      (w) => w.title + " · " + w.steps.map((s) => s.title).join(" → "),
    ),
    ...brief.deliverables.map((d) => "Deliverable · " + d),
    ...(brief.criteria ? ["Acceptance criteria", brief.criteria] : []),
    "Response history · Self-reported names",
    ...events.map((e) =>
      [e.at, e.name, e.kind, eventText(brief, e)].join(" · "),
    ),
  ].join("\n\n");
}
