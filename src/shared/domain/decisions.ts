import { answerOptions } from "./workflowOptions";
import type {
  Project,
  Alternative,
  ClarificationQuestion,
  Requirement,
} from "@/shared/contracts";
import { tentativeStatus } from "./resolution";
import { reconcile } from "./dependencies";
// Notes intentionally have no questionId so they cannot supersede a workflow.
export function recordNote(
  p: Project,
  q: ClarificationQuestion,
  r: Requirement,
  value: string,
  resolutionStatus: "unresolved" | "partially_resolved",
  interpretation?: string,
) {
  p.decisions.push({
    id: crypto.randomUUID(),
    requirementId: r.id,
    previousValue: q.answer ?? r.title,
    selectedValue: value,
    source: "clarification",
    timestamp: p.updatedAt,
    revision: p.revision,
    affectedRequirementIds: [r.id],
    resolutionStatus,
    interpretation,
  });
  if (!q.answer) q.status = "pending";
}
export function answer(
  p: Project,
  id: string,
  value: string,
  a?: Alternative,
  optionId?: string,
  batch?: { decisionId: string },
) {
  const q = p.questions.find((q) => q.id === id);
  const r = p.requirements.find((r) => r.id === q?.requirementId);
  const source = a ? "simulation" : "clarification";
  if (q && !a) {
    const options = answerOptions(p, q);
    const choice = options.find((o) =>
      optionId !== undefined ? o.id === optionId : o.label === value,
    );
    if (optionId !== undefined && choice?.label !== value) return false;
    const sim = p.simulations.find((s) => s.questionId === id);
    if (choice?.alternativeId) {
      a = sim?.alternatives.find((x) => x.id === choice.alternativeId);
      if (!a) return false;
    } else if (
      !choice &&
      sim?.simulationType === "payment" &&
      /^integrated payment gateway$/i.test(value.trim())
    ) {
      // Legacy live option. Never infer a cart from a gateway alone.
      a = sim.alternatives.find(
        (x) =>
          x.id === id + "-checkout" &&
          !x.screens.some((step) => step.componentType === "shopping_cart"),
      );
    }
    if (a) value = a.proposedDecision;
  }
  const previous = p.decisions.findLast((d) => d.questionId === id);
  if (
    !q ||
    !r ||
    !r.applicability ||
    r.status === "excluded" ||
    value.length > 2000 ||
    !value.trim() ||
    q.status === "inactive" ||
    (q.status === "answered" &&
      q.answer === value &&
      previous?.alternativeId === a?.id)
  )
    return false;
  const status = !a && tentativeStatus(value, q.suggestedAnswers);
  if (status) {
    recordNote(p, q, r, value, status);
    return "note";
  }
  p.decisions.push({
    id: batch?.decisionId ?? crypto.randomUUID(),
    requirementId: r.id,
    questionId: id,
    previousValue: q.answer ?? r.evidence[0]?.quote ?? r.title,
    selectedValue: value,
    source,
    timestamp: p.updatedAt,
    revision: p.revision,
    affectedRequirementIds: p.requirements
      .filter((x) => x.dependencies.some((d) => d.questionId === id))
      .map((x) => x.id),
    supersedes: previous?.id,
    alternativeId: a?.id,
  });
  q.status = "answered";
  q.answer = value;
  r.status = "approved";
  r.description = value;
  r.origin = source;
  r.updatedAt = p.updatedAt;
  if (!batch) reconcile(p);
}
