import {
  activeRequirement,
  syncObjective,
  includedDeliverables,
} from "@/shared/domain/scope";
import { dependencyOrder, type Project } from "@/shared/contracts";
import { normal } from "./followUp";
import { currentAlternative } from "./workflowOptions";

export function latestConnection(p: Project) {
  const connections = new Map(
    p.requirements.filter((r) => r.combinedTiming).map((r) => [r.id, r]),
  );
  const decision = p.decisions.findLast(
    (d) => d.source === "simulation" && connections.has(d.requirementId),
  );
  return decision && connections.get(decision.requirementId);
}
// Run on a private transaction draft. Keep inactive answers for later restoration.
export function reconcile(p: Project) {
  const connection = latestConnection(p);
  const matches = (deps: Project["questions"][number]["dependencies"]) =>
    deps.every((d) =>
      p.simulations.some(
        (s) =>
          s.questionId === d.questionId &&
          currentAlternative(p, s)?.id === d.alternativeId,
      ),
    );
  const order = dependencyOrder(p);
  if (!order) throw Error("Invalid or circular dependencies");
  for (const id of order) {
    const r = p.requirements.find((r) => r.id === id)!;
    const parent = p.decisions.find((d) => d.id === r.parentDecisionId);
    const current =
      parent && p.decisions.findLast((d) => d.questionId === parent.questionId);
    r.applicability =
      (!r.combinedTiming || r === connection) &&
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
  // Give an applicable native question priority over equivalent generated
  // follow-ups. Keep each context's answer and identity intact for reversal.
  const seen = new Set(
    p.questions
      .filter(
        (q) =>
          q.status !== "inactive" &&
          !p.requirements.find((r) => r.id === q.requirementId)
            ?.generatedFollowUp,
      )
      .map((q) => normal(q.question)),
  );
  for (const r of p.requirements.filter(
    (r) => r.generatedFollowUp && r.applicability,
  )) {
    const q = p.questions.find((q) => q.requirementId === r.id);
    if (!q || q.status === "inactive") continue;
    const key = normal(q.question);
    if (seen.has(key)) {
      q.status = "inactive";
      r.applicability = false;
    } else seen.add(key);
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
