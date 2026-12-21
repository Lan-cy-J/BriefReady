import { beforeEach, describe, it, expect } from "vitest";
import { fixtures } from "@/shared/fixtures";
import { project, locate, verifyEvidence } from "@/shared/contracts";
import { readiness } from "@/shared/domain/readiness";
import {
  activeProject,
  useProjectStore,
  readinessScore,
  pendingQuestions,
  includedDeliverables,
} from "@/shared/store";
import { restore, serialize } from "@/shared/store/persistence";
import { brief, clientMessage } from "@/features/workspace/format";
import {
  analyseRequest,
  clarifyRequirement,
  generateSimulation,
} from "@/features/intelligence";
const [bakery, fitness, branding] = fixtures;
const store = useProjectStore.getState;
const current = () => activeProject(store())!;
const req = () => current().requirements;
function approve(option = "cart") {
  store().openSimulator("S-01");
  store().selectSimulationAlternative(option);
  store().approveWorkflow();
}
describe("contracts", () => {
  for (const f of fixtures)
    it("validates " + f.id, () => {
      expect(project.parse(f)).toEqual(f);
      for (const r of f.requirements)
        for (const e of r.evidence)
          expect(verifyEvidence(f.originalRequest, e)).toBe(true);
    });
  it("rejects orphan IDs", () => {
    const p = structuredClone(bakery);
    p.questions[0].requirementId = "unknown";
    expect(project.safeParse(p).success).toBe(false);
  });
  it("checks exact evidence", () =>
    expect(
      project.safeParse({ ...bakery, originalRequest: "different" }).success,
    ).toBe(false));
  it("uses UTF-16 offsets", () => {
    const e = locate("🍰 cake", "cake");
    expect([e.startIndex, e.endIndex]).toEqual([3, 7]);
    expect(verifyEvidence("🍰 cake", { ...e, endIndex: 9 })).toBe(false);
  });
  it("distinguishes repeated words", () => {
    expect(locate("cake cake", "cake", 1).startIndex).toBe(5);
    expect(() => locate("cake", "cake", 1)).toThrow();
  });
  it("keeps arbitrary input blank", async () => {
    expect(
      (await analyseRequest({ originalRequest: "Print posters" })).requirements,
    ).toEqual([]);
  });
  it("validates simulated actions", async () => {
    expect(
      (
        await generateSimulation({
          originalRequest: bakery.originalRequest,
          questionId: "Q-07",
        })
      ).alternatives,
    ).toHaveLength(2);
  });
});
describe("project operations", () => {
  beforeEach(() => {
    useProjectStore.setState(useProjectStore.getInitialState());
    store().createProject(bakery);
  });
  it("weights applicable requirements", () => {
    expect(readiness(req())).toMatchObject({
      resolvedWeight: 8,
      totalWeight: 21,
      score: 38,
      totalCount: 9,
    });
    expect(readiness(req()).criticalBlockers).toHaveLength(2);
  });
  it("handles zero", () => expect(readiness([]).score).toBe(0));
  it("requires an exclusion reason", () => {
    store().excludeRequirement("R-07", " ");
    expect(readiness(req()).totalWeight).toBe(21);
    store().excludeRequirement("R-07", "offline only");
    expect(readiness(req()).totalWeight).toBe(18);
    store().restoreRequirement("R-07");
    expect(readiness(req()).totalWeight).toBe(21);
  });
  it("creates independent projects", () => {
    const first = current().id;
    expect(store().createProject(fitness)).not.toBe(first);
    expect(store().projects).toHaveLength(2);
    store().setActiveProject(first);
    expect(current().title).toBe(bakery.title);
  });
  it("duplicates and deletes", () => {
    const id = store().duplicateProject(current().id);
    store().deleteProject(id);
    expect(store().projects).toHaveLength(1);
  });
  it("preserves evidence while editing and exporting", () => {
    store().updateRequirement("R-01", "Edited website");
    store().updateDeliverable("D-01", "Edited site");
    expect(req()[0].evidence).toEqual(bakery.requirements[0].evidence);
    expect(brief(current())).toContain("Edited website");
    expect(brief(current())).toContain("Edited site");
  });
  it("selects linked questions", () => {
    store().selectRequirement("R-04");
    expect(store().ui.activeQuestionId).toBe("Q-04");
    store().selectQuestion("Q-06");
    expect(store().ui.selectedRequirementId).toBe("R-06");
  });
  it("answers a question", async () => {
    const result = await clarifyRequirement({
      questionId: "Q-06",
      requirementId: "R-06",
      answer: "Flexible",
    });
    store().applyClarificationResult(result);
    expect(readinessScore(current()).score).toBeGreaterThan(38);
    expect(brief(current())).toContain("Flexible");
    expect(clientMessage(current())).not.toContain("go live");
  });
  it("preserves skipped questions", () => {
    store().skipQuestion("Q-06");
    expect(
      pendingQuestions(current()).some((x) => x.status === "skipped"),
    ).toBe(true);
    store().reopenQuestion("Q-06");
    expect(
      pendingQuestions(current()).some((x) => x.status === "skipped"),
    ).toBe(false);
  });
  it("isolates previews and dismissal", () => {
    const snapshot = structuredClone(current());
    store().openSimulator("S-01");
    store().selectSimulationAlternative("cart");
    expect(store().previewWorkflowImpact()?.complexity).toBe("high");
    store().closeSimulator();
    expect(current()).toEqual(snapshot);
  });
  it("approves one transaction", () => {
    approve();
    expect(req()[6].status).toBe("approved");
    expect(current().revision).toBe(2);
    expect(brief(current())).toContain("Shopping cart");
    expect(current().decisions).toHaveLength(1);
  });
  it("is idempotent", () => {
    approve();
    const p = current();
    approve();
    expect(current()).toEqual(p);
  });
  it("activates dependencies and keeps prior edits", () => {
    approve();
    expect(pendingQuestions(current()).some((q) => q.id === "Q-10")).toBe(true);
    store().answerQuestion("Q-10", "Stripe");
    store().updateDeliverable("D-01", "Retained");
    approve("link");
    expect(brief(current())).not.toContain("Stripe");
    expect(brief(current())).toContain("Retained");
    expect(
      includedDeliverables(current()).some((d) => d.title === "Shopping cart"),
    ).toBe(false);
    approve();
    expect(brief(current())).toContain("Stripe");
  });
  it("checklist completion is independent", () => {
    store().toggleDeliverable("D-01");
    expect(readiness(req()).score).toBe(38);
  });
  it("round-trips projects without UI", () => {
    approve();
    store().createProject(branding);
    expect(restore(serialize(store().projects))).toEqual(store().projects);
  });
  it("rejects obsolete and corrupt storage safely at hydration", () => {
    expect(restore(null)).toEqual([]);
    for (const raw of ["{", "{}", '{"version":1,"projects":[{}]}'])
      expect(() => restore(raw)).toThrow();
  });
});
