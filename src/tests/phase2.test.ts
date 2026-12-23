import { beforeEach, it, expect, vi } from "vitest";
import { fixtures } from "@/shared/fixtures";
import {
  activeProject,
  activeRisks,
  canRestoreRequirement,
  requiresReconsideration,
  reconsiderationQuestion,
  includedDeliverables,
  pendingQuestions,
  readinessScore,
  useProjectStore,
} from "@/shared/store";
import { restore, serialize } from "@/shared/store/persistence";
import { locate } from "@/shared/contracts";

const state = useProjectStore.getState;
const current = () => activeProject(state())!;
const items = () => includedDeliverables(current());
beforeEach(() => {
  useProjectStore.setState(useProjectStore.getInitialState(), true);
  state().createProject(fixtures[0]);
});
it("filters the bakery checklist across persistence, preserving shared support, edits and completion", () => {
  const s = state();
  const cake = items().find((x) => x.title === "Cake catalogue")!;
  s.updateDeliverable(cake.id, "Edited catalogue");
  s.toggleDeliverable(cake.id);
  s.addDeliverable({
    ...cake,
    id: "manual",
    title: "Manual",
    origin: "reviewer",
    relatedRequirementIds: [],
  });
  s.addDeliverable({
    ...cake,
    id: "shared",
    title: "Combined",
    relatedRequirementIds: ["R-01", "R-02"],
  });
  s.excludeRequirement("R-02", "Later");
  expect(items().map((d) => d.id)).toEqual([
    "D-01",
    "D-03",
    "manual",
    "shared",
  ]);
  s.createProject(restore(serialize([current()]))[0]);
  expect(items().some((d) => d.id === cake.id)).toBe(false);
  expect(canRestoreRequirement(current().requirements[1])).toBe(true);
  s.restoreRequirement("R-02");
  expect(items().find((d) => d.id === cake.id)).toMatchObject({
    title: "Edited catalogue",
    checked: true,
  });
});
it("retires dependent questions, weight and risks, then restores workflow history without undoing other edits", () => {
  const s = state();
  const p = structuredClone(fixtures[0]);
  p.requirements.find((r) => r.id === "R-11")!.dependencies = [];
  s.createProject(p);
  s.openSimulator("S-01");
  s.selectSimulationAlternative("cart");
  s.approveWorkflow();
  s.answerQuestion("Q-10", "Stripe");
  const cart = items().find((x) => x.title === "Shopping cart")!;
  s.updateDeliverable(cart.id, "My cart");
  const before = readinessScore(current());
  s.excludeRequirement("R-07", "On hold");
  expect(pendingQuestions(current()).some((q) => q.id === "Q-11")).toBe(false);
  expect(
    current().requirements.find((r) => r.id === "R-11")?.applicability,
  ).toBe(false);
  expect(readinessScore(current()).totalWeight).toBeLessThan(
    before.totalWeight,
  );
  expect(items().some((x) => x.id === cart.id)).toBe(false);
  s.updateObjective("Independent edit");
  s.restoreRequirement("R-07");
  expect(readinessScore(current())).toEqual(before);
  expect(current().questions.find((q) => q.id === "Q-10")).toMatchObject({
    status: "answered",
    answer: "Stripe",
  });
  s.openSimulator("S-01");
  s.selectSimulationAlternative("link");
  expect(s.previewWorkflowImpact()?.removed).toContain("My cart");
  s.approveWorkflow();
  expect(current().objective).toBe("Independent edit");
  expect(items().some((x) => x.id === cart.id)).toBe(false);
  expect(activeRisks(current()).length).toBeGreaterThan(0);
  s.excludeRequirement("R-06", "No launch date");
  expect(activeRisks(current())).toEqual([]);
});
it("keeps original exclusions until explicit approval of the current reconsideration", () => {
  const p = structuredClone(fixtures[0]);
  const phrase = "We do not need delivery.";
  p.originalRequest += " " + phrase;
  const evidence = [locate(p.originalRequest, phrase)];
  p.requirements.push({
    ...p.requirements[0],
    id: "delivery",
    title: "No delivery",
    status: "excluded",
    exclusionReason: phrase,
    evidence,
  });
  const s = state();
  s.createProject(p);
  const row = () => current().requirements.at(-1)!;
  expect(canRestoreRequirement(row())).toBe(false);
  expect(requiresReconsideration(row())).toBe(true);
  s.restoreRequirement("delivery");
  expect(current().revision).toBe(1);
  s.startReconsideration("delivery");
  s.startReconsideration("delivery");
  const review = () => reconsiderationQuestion(current(), "delivery")!;
  const first = review().id;
  s.createProject(restore(serialize([current()]))[0]);
  expect(review().id).toBe(first);
  expect(
    pendingQuestions(current()).filter((q) => q.reconsideration),
  ).toHaveLength(1);
  s.answerQuestion(first, "Yes");
  expect(row().status).toBe("excluded");
  s.cancelReconsideration(first);
  expect(review()).toBeUndefined();
  s.startReconsideration("delivery");
  s.approveReconsideration(first, "Delivery");
  s.approveReconsideration(review().id, "Maybe");
  expect(row().status).toBe("excluded");
  s.approveReconsideration(review().id, "Local delivery");
  expect(row()).toMatchObject({
    status: "approved",
    title: "Local delivery",
    evidence,
  });
  expect(current().originalRequest).toBe(p.originalRequest);
  expect(current().decisions).toMatchObject([
    { previousValue: phrase, selectedValue: "Local delivery" },
  ]);
  expect(review()).toBeUndefined();
});
it("keeps legacy deferrals as notes, including the reported answer, without superseding genuine choices", () => {
  const s = state();
  const before = readinessScore(current());
  for (const value of [
    "I'm not sure yet.",
    "I don’t know",
    "Not sure",
    "Maybe",
    "To be decided",
    "TBD",
    "I'll confirm later",
    "Haven't decided",
    "Need to ask the client",
  ]) {
    s.answerQuestion("Q-06", value);
    expect(current().decisions.at(-1)).toMatchObject({
      resolutionStatus: "unresolved",
      selectedValue: value,
    });
    expect(readinessScore(current())).toEqual(before);
  }
  s.answerQuestion("Q-06", "Maybe next month");
  expect(current().decisions.at(-1)?.resolutionStatus).toBe(
    "partially_resolved",
  );
  expect(pendingQuestions(current()).some((q) => q.id === "Q-06")).toBe(true);
  s.answerQuestion("Q-06", "Flexible launch");
  s.answerQuestion("Q-06", "Not sure");
  expect(current().questions.find((q) => q.id === "Q-06")?.answer).toBe(
    "Flexible launch",
  );
  s.answerQuestion("Q-05", "Catalogue only. I'm not sure about launch yet.");
  expect(current().requirements[4].status).toBe("approved");
});
it("respects an explicitly undecided option in both direct and contextual review", async () => {
  vi.stubEnv("AI_MODE", "mock");
  try {
    const p = structuredClone(fixtures[0]);
    p.questions
      .find((q) => q.id === "Q-06")!
      .suggestedAnswers.push({
        id: "wait",
        label: "Await schedule",
        description: "",
        resolutionStatus: "unresolved",
      });
    const s = state();
    s.createProject(p);
    s.answerQuestion("Q-06", "Await schedule");
    expect(current().requirements[5].status).toBe("unclear");
    await s.requestClarification("Q-06", "Await schedule");
    expect(state().ui.clarification?.pending?.proposal?.resolutionStatus).toBe(
      "unresolved",
    );
  } finally {
    vi.unstubAllEnvs();
  }
});
