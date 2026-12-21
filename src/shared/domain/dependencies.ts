import type { Project } from "@/shared/contracts";
// Run on a private transaction draft. Keep inactive answers for later restoration.
export function reconcile(p: Project) {
  const matches = (deps: Project["questions"][number]["dependencies"]) =>
    deps.every((d) => {
      const q = p.questions.find((q) => q.id === d.questionId);
      return (
        !!q?.answer &&
        p.requirements.some(
          (r) => r.id === q.requirementId && r.status === "approved",
        ) &&
        p.decisions.findLast((x) => x.questionId === d.questionId)
          ?.alternativeId === d.alternativeId
      );
    });
  for (const r of p.requirements) r.applicability = matches(r.dependencies);
  for (const q of p.questions) {
    if (
      !matches(q.dependencies) ||
      p.requirements.some(
        (r) => r.id === q.requirementId && r.status === "excluded",
      )
    )
      q.status = "inactive";
    else if (q.status === "inactive")
      q.status = q.answer ? "answered" : "pending";
  }
  for (const s of p.simulations)
    for (const a of s.alternatives) {
      const active = matches([
        { questionId: s.questionId, alternativeId: a.id },
      ]);
      for (const d of p.deliverables)
        if (d.alternativeId === a.id) d.includedInScope = active;
      if (active)
        a.scopeImpact.additionalDeliverables.forEach((title, i) => {
          const id = s.id + "-" + a.id + "-" + i;
          if (!p.deliverables.some((d) => d.id === id))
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
}
