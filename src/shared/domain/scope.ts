import type { Project, Requirement } from "@/shared/contracts";

// The saved prompt belongs to the original clarification, even after a replacement.
export function revisedQuestion(p: Project, id: string) {
  return p.scopeReviews?.some(
    (review) =>
      review.finished &&
      review.changes.some(
        (c) =>
          c.choice === "accepted" &&
          c.target === "q/" + id &&
          c.kind !== "removal" &&
          c.kind !== "no_change",
      ),
  );
}

export const activeRequirement = (r: Requirement) =>
  r.applicability && r.status !== "excluded";

// Inclusion records reviewer intent. Support can disappear and return independently.
export function includedDeliverables(p: Project) {
  const active = new Set(
    p.requirements.filter(activeRequirement).map((r) => r.id),
  );
  const detailed = new Set(
    p.deliverables.flatMap((d) =>
      d.includedInScope && (d.alternativeId || d.parentDecisionId)
        ? p.requirements
            .filter(
              (r) => active.has(r.id) && d.relatedRequirementIds.includes(r.id),
            )
            .map((r) => {
              // Old drafts can link booking rules to the entire site. Booking
              // details never replace the site itself in the checklist.
              const parent = p.requirements.find(
                (x) => x.id === r.capabilityId,
              );
              if (
                parent &&
                /\b(?:web\s*site|site|app|application)\b/i.test(parent.title) &&
                p.simulations.some(
                  (s) =>
                    s.requirementId === r.id && s.simulationType === "booking",
                )
              )
                return undefined;
              return r.capabilityId;
            })
        : [],
    ),
  );
  return p.deliverables.filter(
    (d) =>
      d.includedInScope &&
      !(
        d.origin === "client_request" &&
        !d.checked &&
        d.relatedRequirementIds.length === 1 &&
        detailed.has(d.relatedRequirementIds[0])
      ) &&
      (!d.relatedRequirementIds.length ||
        d.relatedRequirementIds.some((id) => active.has(id))),
  );
}

export const activeRisks = (p: Project) =>
  p.risks.filter(
    (k) =>
      k.status === "open" &&
      k.relatedRequirementIds.some((id) =>
        p.requirements.some(
          (r) =>
            r.id === id &&
            activeRequirement(r) &&
            ["missing", "unclear"].includes(r.status),
        ),
      ),
  );

export function currentScope(p: Project) {
  const items = p.requirements
    .filter(
      (r) =>
        r.applicability &&
        (r.status === "confirmed" || r.status === "approved"),
    )
    .map((r) => {
      if (r.status === "confirmed") return r.title;
      const decision = p.decisions.findLast(
        (d) => d.requirementId === r.id && d.questionId,
      );
      return (decision?.selectedValue ?? r.description) === r.title
        ? r.title
        : r.title + " — " + (decision?.selectedValue ?? r.description);
    });
  return [...new Set(items)].join(" · ") || "Scope awaiting confirmation";
}

export function syncObjective(p: Project) {
  p.originalObjective ??= p.objective;
  if (p.reviewedScope === undefined) p.objective = currentScope(p);
}
export function objectiveNeedsReview(p: Project) {
  return p.reviewedScope !== undefined && p.reviewedScope !== currentScope(p);
}
export function reviewRequired(p: Project) {
  return (
    objectiveNeedsReview(p) ||
    p.questions.some((q) => q.reconsideration && q.status === "pending") ||
    p.requirements.some(
      (r) =>
        activeRequirement(r) &&
        r.category === "contradiction" &&
        r.status !== "approved",
    )
  );
}
