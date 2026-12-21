import type { Requirement } from "@/shared/contracts";
export function readiness(requirements: Requirement[]) {
  const all = requirements.filter(
    (r) =>
      r.applicability &&
      !(r.status === "excluded" && r.exclusionReason?.trim()),
  );
  const resolved = all.filter((r) =>
    ["approved", "confirmed"].includes(r.status),
  );
  const sum = (items: Requirement[]) => items.reduce((n, r) => n + r.weight, 0);
  const totalWeight = sum(all),
    resolvedWeight = sum(resolved);
  return {
    score: totalWeight ? Math.round((100 * resolvedWeight) / totalWeight) : 0,
    resolvedWeight,
    totalWeight,
    resolvedCount: resolved.length,
    totalCount: all.length,
    criticalBlockers: all.filter(
      (r) => r.priority === "critical" && !resolved.includes(r),
    ),
    explanation: totalWeight
      ? resolvedWeight +
        " of " +
        totalWeight +
        " clarity points resolved. Critical items count 3, important 2, minor 1."
      : "No applicable requirements.",
  };
}
