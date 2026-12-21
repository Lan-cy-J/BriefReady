import type { Project } from "@/shared/contracts";
import {
  activeRisks,
  includedDeliverables,
  pendingQuestions,
} from "@/shared/store/selectors";
export function clientMessage(p: Project) {
  const qs = pendingQuestions(p);
  return qs.length
    ? [
        "Hi,",
        "Could you clarify a few details for " + p.title + "?",
        ...qs.map((q, i) => i + 1 + ". " + q.question),
        "Thank you!",
      ].join("\n")
    : "There are no open questions for " + p.title + ".";
}
export function brief(p: Project) {
  const lines = [
    p.title,
    p.analysisMode === "mock"
      ? "Demo brief · review before use"
      : "Project brief",
    p.objective || "Objective pending",
  ];
  for (const [key, label] of Object.entries({
    confirmed: "Confirmed requirements",
    approved: "Approved decisions",
    unclear: "Unclear · pending",
    missing: "Missing decisions · pending",
    excluded: "Excluded scope",
  })) {
    lines.push(
      "",
      label,
      ...p.requirements
        .filter((r) => r.applicability && r.status === key)
        .map((r) =>
          [r.id, r.title, r.description, r.exclusionReason]
            .filter(Boolean)
            .join(" · "),
        ),
    );
  }
  return [
    ...lines,
    "",
    "Deliverables",
    ...includedDeliverables(p).map(
      (d) => (d.checked ? "[x] " : "[ ] ") + d.title,
    ),
    "",
    "Scope risks",
    ...activeRisks(p).map(
      (k) => k.title + " — " + k.description + " " + k.recommendedAction,
    ),
    "",
    "Acceptance criteria",
    [
      p.requirements.find(
        (r) => r.category === "acceptance" && r.status === "approved",
      )?.description,
      p.acceptanceCriteria,
    ]
      .filter(Boolean)
      .join("\n") || "Pending",
    "",
    "Client questions",
    ...pendingQuestions(p).map((q) => q.question),
  ].join("\n");
}
