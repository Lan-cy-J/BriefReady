import type { Project, Alternative } from "@/shared/contracts";
import { activeRequirement, activeRisks, includedDeliverables } from "./scope";
import { answer } from "./decisions";
import { readiness } from "./readiness";
function added<T extends { id: string }>(before: T[], after: T[]) {
  return after.filter((x) => !before.some((y) => y.id === x.id));
}
export function differences(before: Project, after: Project) {
  const old = includedDeliverables(before);
  const next = includedDeliverables(after);
  return {
    current: readiness(before.requirements),
    deactivatedRequirements: added(
      after.requirements.filter(activeRequirement),
      before.requirements.filter(activeRequirement),
    ),
    inactiveQuestions: added(
      after.questions.filter((q) => q.status !== "inactive"),
      before.questions.filter((q) => q.status !== "inactive"),
    ),
    resolvedRisks: added(activeRisks(after), activeRisks(before)),
    projected: readiness(after.requirements),
    addedDeliverables: added(old, next),
    removedDeliverables: added(next, old),
    newlyApplicableRequirements: added(
      before.requirements.filter(activeRequirement),
      after.requirements.filter(activeRequirement),
    ),
    newlyApplicableQuestions: added(
      before.questions.filter((q) => q.status !== "inactive"),
      after.questions.filter((q) => q.status !== "inactive"),
    ),
    resolvedRequirements: added(
      before.requirements.filter(
        (r) => activeRequirement(r) && r.status === "approved",
      ),
      after.requirements.filter(
        (r) => activeRequirement(r) && r.status === "approved",
      ),
    ),
    newRisks: added(activeRisks(before), activeRisks(after)),
  };
}
export function previewWorkflowImpact(
  project: Project,
  alternative: Alternative,
) {
  const before = structuredClone(project),
    after = structuredClone(before);
  const sim = after.simulations.find((s) =>
    s.alternatives.some((a) => a.id === alternative.id),
  );
  const option = sim?.alternatives.find((a) => a.id === alternative.id);
  if (
    !sim ||
    !option ||
    !after.questions.some(
      (q) => q.id === sim.questionId && q.status !== "inactive",
    )
  )
    return;
  after.revision++;
  answer(after, sim.questionId, option.proposedDecision, option);
  const delta = differences(before, after);
  return {
    ...option.scopeImpact,
    ...delta,
    additionalDeliverables: delta.addedDeliverables.map((d) => d.title),
    removed: delta.removedDeliverables.map((d) => d.title),
    newQuestions: delta.newlyApplicableQuestions
      .filter((q) => !q.answer)
      .map((q) => q.question),
    introduced: delta.newlyApplicableRequirements.map((r) => r.title),
    introducedRisks:
      after.decisions.length === before.decisions.length
        ? []
        : option.scopeImpact.potentialRisks,
  };
}
