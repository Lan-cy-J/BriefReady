import type { Project, Alternative } from "@/shared/contracts";
import { reconcile } from "./dependencies";
export function answer(p: Project, id: string, value: string, a?: Alternative) {
  const q = p.questions.find((q) => q.id === id);
  const r = p.requirements.find((r) => r.id === q?.requirementId);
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
  const source = a ? "simulation" : "clarification";
  p.decisions.push({
    id: crypto.randomUUID(),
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
  reconcile(p);
}
