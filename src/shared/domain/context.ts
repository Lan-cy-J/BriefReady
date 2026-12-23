import { currentScope, objectiveNeedsReview } from "./scope";
import {
  clarificationInput,
  type Project,
  type ClarificationInput,
} from "@/shared/contracts";
export function clarificationFor(
  p: Project,
  questionId: string,
  answer: string,
): ClarificationInput {
  const q = p.questions.find((q) => q.id === questionId);
  const r = p.requirements.find((r) => r.id === q?.requirementId);
  if (!q || !r) throw Error("Unknown question");
  const relevantRequirements = [
    r,
    ...p.requirements
      .filter((x) => x !== r && x.applicability)
      .sort(
        (a, b) =>
          Number(b.status === "excluded" || b.status === "approved") -
          Number(a.status === "excluded" || a.status === "approved"),
      ),
  ].slice(0, 30);
  const relevantQuestions = [
    q,
    ...p.questions.filter(
      (x) =>
        x !== q &&
        x.status !== "inactive" &&
        relevantRequirements.some((r) => r.id === x.requirementId),
    ),
  ].slice(0, 30);
  const relevantDecisions = p.decisions
    .filter(
      (d) =>
        !!d.questionId &&
        relevantRequirements.some((r) => r.id === d.requirementId) &&
        !p.decisions.some((next) => next.supersedes === d.id),
    )
    .slice(-20);
  return clarificationInput.parse({
    questionId,
    requirementId: r.id,
    answer,
    context: {
      projectId: p.id,
      revision: p.revision,
      originalRequest: p.originalRequest,
      projectType: p.projectType,
      objective: (objectiveNeedsReview(p)
        ? currentScope(p)
        : p.objective
      ).slice(0, 5000),
      questionText: q.question,
      requirement: r,
      relevantRequirements,
      relevantQuestions,
      relevantDecisions,
    },
  });
}
