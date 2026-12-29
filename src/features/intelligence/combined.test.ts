import { afterEach, it, expect, vi } from "vitest";
import {
  project,
  type Project,
  type CombinedSelection,
} from "@/shared/contracts";
import { paired } from "@/shared/fixtures/paired";
import { answer } from "@/shared/domain/decisions";
import { applyCombinedWorkflow } from "@/shared/domain/combined";
import { revise } from "@/shared/domain/scopeChanges";
import {
  activeProject,
  includedDeliverables,
  previewCombinedWorkflowImpact,
  readinessScore,
  savedConnection,
  useProjectStore,
} from "@/shared/store";
import { serialize, restore } from "@/shared/store/persistence";
import {
  append,
  snapshot,
  type Review,
} from "@/features/workspace/review/model";
import { brief } from "@/features/workspace/format";
import { detect } from "./scopeChange";
vi.mock("server-only", () => ({}));
const store = useProjectStore.getState;
const current = () => activeProject(store())!;
afterEach(() => {
  useProjectStore.setState(useProjectStore.getInitialState());
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
function selection(
  p: Project,
  paymentTiming: CombinedSelection["paymentTiming"] = "before",
  payment = "cart",
): CombinedSelection {
  return {
    projectId: p.id,
    baseRevision: p.revision,
    paymentTiming,
    selections: p.simulations.map((s) => ({
      simulationId: s.id,
      requirementId: s.requirementId,
      questionId: s.questionId,
      alternativeId:
        s.simulationType === "booking"
          ? paymentTiming === "instant"
            ? "instant"
            : "review"
          : payment,
    })),
  };
}
function choose(p: Project, id: string) {
  const s = p.simulations.find((x) => x.alternatives.some((a) => a.id === id))!;
  const a = s.alternatives.find((x) => x.id === id)!;
  answer(p, s.questionId, a.proposedDecision, a);
}
it("previews the reconciled draft once and commits one revision, retaining edits and completion", async () => {
  const p = paired();
  p.simulations[1].alternatives[1].scopeImpact.additionalDeliverables.push(
    "Checkout form",
  );
  store().createProject(p);
  store().updateBriefSection("objective", "Reviewer objective");
  const d = includedDeliverables(current())[0];
  store().updateDeliverable(d.id, "Keep my edit");
  store().toggleDeliverable(d.id);
  const original = structuredClone(current()),
    input = selection(current());
  const impact = previewCombinedWorkflowImpact(current(), input);
  expect(current()).toEqual(original);
  expect(
    impact.addedDeliverables.filter((x) => x.title === "Checkout form"),
  ).toHaveLength(1);
  expect(
    impact.newlyApplicableQuestions.some((q) =>
      q.question.includes("rejected paid"),
    ),
  ).toBe(true);
  await store().approveCombinedWorkflow(input);
  const metrics = (r: ReturnType<typeof readinessScore>) => ({
    ...r,
    criticalBlockers: r.criticalBlockers.map((x) => x.id),
  });
  expect(metrics(readinessScore(current()))).toEqual(metrics(impact.projected));
  expect(current().revision).toBe(original.revision + 1);
  expect(current().objective).toBe("Reviewer objective");
  expect(
    includedDeliverables(current()).find((x) => x.id === d.id),
  ).toMatchObject({ checked: true, title: "Keep my edit" });
  const saved = current();
  await store().approveCombinedWorkflow(selection(saved));
  expect(current()).toBe(saved);
  await expect(store().approveCombinedWorkflow(input)).rejects.toThrow(
    /changed/,
  );
  expect(current()).toBe(saved);
});
it("rejects stale, incompatible or invalid pairs without partial changes", async () => {
  store().createProject(paired());
  const p = current(),
    original = structuredClone(p),
    input = selection(p);
  for (const bad of [
    { projectId: "other" },
    { baseRevision: 0 },
    { paymentTiming: "none" },
    { selections: [input.selections[0], input.selections[0]] },
    ...[
      { alternativeId: "missing" },
      { requirementId: "wrong" },
      { questionId: "wrong" },
      { simulationId: "wrong" },
    ].map((patch) => ({
      selections: [input.selections[0], { ...input.selections[1], ...patch }],
    })),
    selection(p, "before", "link"),
    selection(p, "instant", "link"),
  ]) {
    await expect(
      store().approveCombinedWorkflow({
        ...input,
        ...bad,
      } as CombinedSelection),
    ).rejects.toThrow();
    expect(current()).toEqual(original);
  }
});
it("does not publish a draft if storage fails", async () => {
  store().createProject(paired());
  const p = current();
  vi.stubGlobal("navigator", {
    locks: { request: (_: string, run: () => void) => run() },
  });
  vi.stubGlobal("localStorage", {
    getItem: () => serialize([p]),
    setItem: () => {
      throw Error("quota");
    },
  });
  useProjectStore.setState({ hydrated: true });
  await expect(store().approveCombinedWorkflow(selection(p))).rejects.toThrow(
    "quota",
  );
  expect(current()).toBe(p);
});
it("reverses timing without erasing answers or imposing rejection refunds on unpaid bookings", () => {
  const p = paired();
  const first = applyCombinedWorkflow(p, selection(p));
  const q = first.questions.find((x) => x.question.includes("rejected paid"))!;
  const general = first.questions.find(
    (x) => x.question === "Who processes refunds?",
  )!;
  expect(q.question).toContain("who authorizes");
  answer(first, general.id, "Payments team");
  answer(first, q.id, "Staff assess each case");
  const after = applyCombinedWorkflow(first, selection(first, "after"));
  expect(after.questions.find((x) => x.id === general.id)).toMatchObject({
    status: "answered",
    answer: "Payments team",
  });
  expect(after.questions.find((x) => x.id === q.id)?.status).toBe("inactive");
  expect(
    after.questions.some(
      (x) => x.status === "pending" && x.question.includes("stay unpaid"),
    ),
  ).toBe(true);
  expect(
    includedDeliverables(after).some((x) => /refund status/.test(x.title)),
  ).toBe(false);
  const instant = applyCombinedWorkflow(after, selection(after, "instant"));
  expect(
    instant.questions.some(
      (x) => x.status === "pending" && x.question.includes("checkout fails"),
    ),
  ).toBe(true);
  const again = applyCombinedWorkflow(instant, selection(instant));
  expect(again.questions.filter((x) => x.question === q.question)).toEqual([q]);
  expect(savedConnection(again)?.combinedTiming).toBe("before");
  choose(again, "link");
  expect(savedConnection(again)).toBeUndefined();
  expect(again.questions.find((x) => x.id === q.id)?.status).toBe("inactive");
});
it("keeps an agreed link snapshot while checkout survives revision, booking approval, export and reload", async () => {
  vi.stubEnv("AI_MODE", "mock");
  const p = paired();
  choose(p, "link");
  for (const q of p.questions)
    if (q.status === "pending") answer(p, q.id, "Studio staff");
  let review: Review = {
    brief: snapshot(p),
    created: p.createdAt,
    revoked: false,
    events: [],
  };
  for (const item of review.brief.items)
    review = append(review, {
      kind: "approved",
      id: item.id,
      name: "Reviewer",
    })!;
  review = append(review, { kind: "agreed", name: "Reviewer" })!;
  const old = structuredClone(review);
  const message =
    "Instead of sending payment links, I want customers to pay directly during checkout.";
  const changes = await detect(review.brief, message);
  changes[0].choice = "accepted";
  const agreement = {
    brief: review.brief,
    id: crypto.randomUUID(),
    at: review.events.at(-1)!.at,
  };
  const revised = revise(
    p,
    {
      id: crypto.randomUUID(),
      projectId: p.id,
      revision: p.revision,
      baseline: p.revision,
      share: agreement.id,
      agreed: agreement.at,
      created: p.createdAt,
      message,
      changes,
    },
    agreement,
  ).next;
  store().createProject(restore(serialize([revised]))[0]);
  store().openSimulator(p.simulations[0].id);
  expect(store().ui.alternativeId).toBe("cart");
  await store().approveCombinedWorkflow(selection(current()));
  const saved = project.parse(restore(serialize([current()]))[0]);
  const fresh = snapshot(saved);
  expect(fresh.workflows.every((w) => w.paymentTiming === "before")).toBe(true);
  expect(fresh.workflows.map((w) => w.alternativeId)).toEqual([
    "cart",
    "review",
  ]);
  expect(fresh.deliverables).not.toContain("Payment link delivery");
  expect(brief(saved)).toContain("Integrated checkout");
  expect(fresh.items.some((i) => i.detail === "Before staff approval")).toBe(
    true,
  );
  expect(review).toEqual(old);
  expect(review.brief.workflows[0].alternativeId).toBe("link");
});

it("preserves the website checklist in older drafts with a mislinked booking", async () => {
  const draft = paired();
  const booking = draft.simulations.find(
    (s) => s.simulationType === "booking",
  )!;
  draft.requirements.find((r) => r.id === booking.requirementId)!.capabilityId =
    draft.requirements[0].id;
  store().createProject(draft);
  const input = selection(current());
  const impact = previewCombinedWorkflowImpact(current(), input);
  expect(impact.removedDeliverables.map((d) => d.title)).not.toContain(
    "Bakery website",
  );
  await store().approveCombinedWorkflow(input);
  const saved = restore(serialize([current()]))[0];
  expect(snapshot(saved).deliverables).toContain("Bakery website");
  expect(brief(saved)).toContain("[ ] Bakery website");
  expect(snapshot(saved).deliverables).toContain("Booking request queue");
});
