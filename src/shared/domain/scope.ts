import type { Project, Requirement } from "@/shared/contracts";

export const activeRequirement = (r: Requirement) =>
  r.applicability && r.status !== "excluded";

// Inclusion records reviewer intent. Support can disappear and return independently.
export function includedDeliverables(p: Project) {
  const active = new Set(
    p.requirements.filter(activeRequirement).map((r) => r.id),
  );
  return p.deliverables.filter(
    (d) =>
      d.includedInScope &&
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
