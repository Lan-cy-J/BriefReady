import type { Project, Requirement } from "@/shared/contracts";
import { reconcile } from "./dependencies";
import { tentativeStatus } from "./resolution";

export const canRestoreRequirement = (r: Requirement) =>
  r.applicability &&
  r.status === "excluded" &&
  !!r.previousStatus &&
  r.previousStatus !== "excluded";
export const requiresReconsideration = (r: Requirement) =>
  r.applicability && r.status === "excluded" && !r.previousStatus;
export const reconsiderationQuestion = (p: Project, id: string) =>
  p.questions.find(
    (q) =>
      q.requirementId === id && q.reconsideration && q.status !== "inactive",
  );

export function startReview(p: Project, id: string) {
  const r = p.requirements.find((r) => r.id === id);
  if (!r || !requiresReconsideration(r) || reconsiderationQuestion(p, id))
    return false;
  const questionId = crypto.randomUUID();
  r.linkedQuestionIds.push(questionId);
  p.questions.push({
    id: questionId,
    requirementId: id,
    reconsideration: true,
    question:
      "The original request stated “" +
      r.exclusionReason +
      "”. Has the client now agreed to change this exclusion?",
    rationale: "Keep this excluded until the client agrees to revised scope.",
    priority: r.priority,
    suggestedAnswers: [],
    allowCustomAnswer: false,
    status: "pending",
    dependencies: [],
    createdAt: p.updatedAt,
  });
  r.updatedAt = p.updatedAt;
}

// A fresh question ID prevents an old confirmation from approving a later review.
export function finishReview(
  p: Project,
  questionId: string,
  approvedScope?: string,
) {
  const q = p.questions.find(
    (q) => q.id === questionId && q.reconsideration && q.status !== "inactive",
  );
  const r = p.requirements.find((r) => r.id === q?.requirementId);
  if (!q || !r || !requiresReconsideration(r)) return false;
  if (approvedScope !== undefined) {
    const title = approvedScope.trim();
    if (
      !title ||
      title.length > 2000 ||
      tentativeStatus(title) ||
      title === r.exclusionReason
    )
      return false;
    p.decisions.push({
      id: crypto.randomUUID(),
      requirementId: r.id,
      questionId: q.id,
      previousValue: r.exclusionReason!,
      selectedValue: title,
      source: "reviewer",
      timestamp: p.updatedAt,
      revision: p.revision,
      affectedRequirementIds: [r.id],
      resolutionStatus: "resolved",
    });
    q.answer = title;
    r.title = title;
    r.description = "Approved change to the original exclusion";
    r.status = "approved";
    r.origin = "reviewer";
    delete r.exclusionReason;
    if (
      !p.deliverables.some(
        (d) => d.relatedRequirementIds.includes(r.id) || d.title === title,
      )
    )
      p.deliverables.push({
        id: crypto.randomUUID(),
        title,
        description: "",
        relatedRequirementIds: [r.id],
        origin: "reviewer",
        includedInScope: true,
        editable: true,
        checked: false,
      });
  }
  q.status = "inactive";
  r.updatedAt = p.updatedAt;
  reconcile(p);
}
