import { includedDeliverables } from "@/shared/domain/scope";
import {
  clarificationResult,
  project,
  type Project,
  type ClarificationResult,
} from "@/shared/contracts";
import { answer, recordNote } from "./decisions";
import { reconcile } from "./dependencies";
import { differences } from "./preview";
import { normal } from "./followUp";

export const stale =
  "The project or question changed. Review the latest version and retry.";
export function checkProposal(p: Project, input: ClarificationResult) {
  const result = clarificationResult.parse(input);
  const info = result.proposal;
  const q = p.questions.find(
    (q) =>
      q.id === result.questionId &&
      q.requirementId === result.requirementId &&
      q.status !== "inactive",
  );
  const target = p.requirements.find(
    (r) =>
      r.id === result.requirementId &&
      r.applicability &&
      r.status !== "excluded",
  );
  if (
    !info ||
    !q ||
    !target ||
    info.projectId !== p.id ||
    info.baseRevision !== p.revision ||
    info.affectedRequirementIds.some(
      (id) =>
        ![...p.requirements, ...result.proposals].some((r) => r.id === id),
    ) ||
    result.deactivate.some(
      (id) =>
        !p.questions.some(
          (q) =>
            q.id === id &&
            p.requirements.some(
              (r) =>
                r.id === q.requirementId &&
                r.parentDecisionId &&
                r.parentDecisionId ===
                  p.decisions.findLast(
                    (d) => d.questionId === result.questionId,
                  )?.id,
            ),
        ),
    ) ||
    result.proposals.length > 3 ||
    result.newQuestions.length !== result.proposals.length ||
    result.proposals.some(
      (r, i) =>
        r.status !== "missing" ||
        r.origin !== "system_proposal" ||
        r.dependencies.length ||
        r.linkedQuestionIds[0] !== result.newQuestions[i].id,
    ) ||
    result.newQuestions.some(
      (x, i) =>
        x.status !== "pending" ||
        x.answer ||
        x.dependencies.length ||
        x.requirementId !== result.proposals[i].id ||
        p.questions.some(
          (old) =>
            old.status !== "inactive" &&
            normal(old.question) === normal(x.question),
        ),
    ) ||
    result.proposedDeliverables.some(
      (d) =>
        d.includedInScope || d.origin !== "system_proposal" || d.alternativeId,
    ) ||
    info.contradictions.some(
      (c) => !p.requirements.some((r) => r.id === c.requirementId),
    ) ||
    info.proposedUpdates.some(
      (u) => u.requirementId !== target.id || u.value !== result.answer,
    )
  )
    throw Error(stale);
  return info;
}
export function applyProposal(
  p: Project,
  result: ClarificationResult,
  replace = false,
  include: string[] = [],
) {
  const info = checkProposal(p, result);
  const conflict = info.resolutionStatus === "contradictory";
  if (
    conflict &&
    (!replace ||
      !info.contradictions.length ||
      info.contradictions.some((c) => c.requirementId !== result.requirementId))
  )
    throw Error("Resolve the conflicting requirement first.");
  const draft = structuredClone(p);
  draft.revision++;
  draft.updatedAt = new Date().toISOString();
  const q = draft.questions.find((q) => q.id === result.questionId)!;
  const r = draft.requirements.find((r) => r.id === q.requirementId)!;
  if (
    info.resolutionStatus === "resolved" ||
    info.resolutionStatus === "contradictory"
  ) {
    if (answer(draft, q.id, result.answer) !== undefined) throw Error(stale);
    const decision = draft.decisions.at(-1)!;
    decision.interpretation = info.interpretation;
    decision.resolutionStatus = "resolved";
    decision.affectedRequirementIds = [
      ...new Set([
        ...decision.affectedRequirementIds,
        ...info.affectedRequirementIds,
      ]),
    ];
    draft.requirements.push(
      ...result.proposals.map((child) => ({
        ...child,
        parentDecisionId: decision.id,
      })),
    );
    draft.questions.push(...result.newQuestions);
    for (const d of result.proposedDeliverables) {
      if (
        include.includes(d.id) &&
        !includedDeliverables(draft).some(
          (x) => normal(x.title) === normal(d.title),
        )
      )
        draft.deliverables.push({
          ...d,
          includedInScope: true,
          origin: "clarification",
          parentDecisionId: decision.id,
        });
    }
  } else {
    recordNote(
      draft,
      q,
      r,
      result.answer,
      info.resolutionStatus,
      info.interpretation,
    );
  }
  draft.risks.push(...result.risks);
  reconcile(draft);
  return project.parse(draft);
}
export function previewProposal(
  p: Project,
  result: ClarificationResult,
  replace = false,
  include: string[] = [],
) {
  const info = checkProposal(p, result);
  if (info.resolutionStatus === "contradictory" && !replace)
    return { proposal: result, impact: undefined };
  return {
    proposal: result,
    impact: differences(
      structuredClone(p),
      applyProposal(p, result, replace, include),
    ),
  };
}
