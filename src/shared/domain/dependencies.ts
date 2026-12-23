import {
  activeRequirement,
  syncObjective,
  includedDeliverables,
} from "@/shared/domain/scope";
import { dependencyOrder, type Project } from "@/shared/contracts";
import { normal } from "./followUp";
// Run on a private transaction draft. Keep inactive answers for later restoration.
export function reconcile(p: Project) {
  const matches = (deps: Project["questions"][number]["dependencies"]) =>
    deps.every((d) => {
      const q = p.questions.find((q) => q.id === d.questionId);
      return (
        q?.status === "answered" &&
        !!q.answer &&
        p.requirements.some(
          (r) => r.id === q.requirementId && r.status === "approved",
        ) &&
        p.decisions.findLast((x) => x.questionId === d.questionId)
          ?.alternativeId === d.alternativeId
      );
    });
  const order = dependencyOrder(p);
  if (!order) throw Error("Invalid or circular dependencies");
  for (const id of order) {
    const r = p.requirements.find((r) => r.id === id)!;
    const parent = p.decisions.find((d) => d.id === r.parentDecisionId);
    const current =
      parent && p.decisions.findLast((d) => d.questionId === parent.questionId);
    r.applicability =
      (!r.capabilityId ||
        p.requirements.some(
          (x) => x.id === r.capabilityId && activeRequirement(x),
        )) &&
      matches(r.dependencies) &&
      (!parent ||
        (parent.id === current?.id &&
          p.questions.some(
            (q) => q.id === parent.questionId && q.status !== "inactive",
          )));
    const questions = p.questions.filter((q) => q.requirementId === id);
    // Older projects may only carry the workflow condition on the question.
    if (
      questions.length &&
      questions.every((q) => q.dependencies.length && !matches(q.dependencies))
    )
      r.applicability = false;
    for (const q of questions) {
      if (q.reconsideration) {
        if (!r.applicability || r.status !== "excluded") q.status = "inactive";
        continue;
      }
      if (
        !r.applicability ||
        r.status === "excluded" ||
        !matches(q.dependencies)
      )
        q.status = "inactive";
      else if (q.status === "inactive")
        q.status = q.answer ? "answered" : "pending";
    }
  }
  for (const d of p.deliverables)
    if (d.parentDecisionId) {
      const parent = p.decisions.find((x) => x.id === d.parentDecisionId);
      d.includedInScope =
        !!parent &&
        p.questions.some(
          (q) => q.id === parent.questionId && q.status === "answered",
        ) &&
        p.decisions.findLast((x) => x.questionId === parent.questionId)?.id ===
          parent.id;
    }
  for (const d of p.deliverables)
    if (d.alternativeId) d.includedInScope = false;
  for (const s of p.simulations)
    for (const a of s.alternatives) {
      const active = matches([
        { questionId: s.questionId, alternativeId: a.id },
      ]);
      if (active)
        a.scopeImpact.additionalDeliverables.forEach((title) => {
          // Share one checklist identity across choices with the same output.
          const owner =
            s.alternatives.find((other) =>
              other.scopeImpact.additionalDeliverables.includes(title),
            ) ?? a;
          const id =
            s.id +
            "-" +
            owner.id +
            "-" +
            owner.scopeImpact.additionalDeliverables.indexOf(title);
          const existing = p.deliverables.find((d) => d.id === id);
          if (existing) existing.alternativeId = a.id;
          if (
            includedDeliverables(p).some(
              (d) => normal(d.title) === normal(existing?.title ?? title),
            )
          )
            return;
          if (existing) existing.includedInScope = true;
          else
            p.deliverables.push({
              id,
              title,
              description: "",
              origin: "simulation",
              relatedRequirementIds: [s.requirementId],
              editable: true,
              includedInScope: true,
              checked: false,
              alternativeId: a.id,
            });
        });
    }
  syncObjective(p);
}
