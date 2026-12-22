import type { Project } from "@/shared/contracts";
import {
  activeRisks,
  includedDeliverables,
  pendingQuestions,
  readinessScore,
} from "@/shared/store/selectors";
// Keep generated follow-up references readable in the brief and panel picker.
export function displayId(id: string) {
  if (/^[a-f0-9]{8}-[a-f0-9-]{27}$/i.test(id)) return id.slice(0, 8);
  return id.replace(/^([RQ]-[a-f0-9]{6})[a-f0-9-]{30}(-\d+)$/i, "$1…$2");
}
export function clientMessage(p: Project) {
  const qs = pendingQuestions(p);
  return qs.length
    ? [
        "Hi,",
        "Before we finalise the scope for " +
          p.title +
          ", could you help with the following?",
        "",
        ...qs.map((q, i) => i + 1 + ". " + q.question),
        "",
        "Thank you!",
      ].join("\n")
    : "There are no open questions for " + p.title + ".";
}
export function brief(p: Project) {
  const score = readinessScore(p),
    deliverables = includedDeliverables(p),
    risks = activeRisks(p),
    questions = pendingQuestions(p);
  const lines = [
    p.title,
    p.analysisMode === "mock"
      ? "Demo brief · review before use"
      : "Project brief",
    score.score + "% ready · " + score.explanation,
    "",
    "Objective",
    p.objective || "Pending",
  ];
  for (const [key, label] of Object.entries({
    confirmed: "Confirmed requirements",
    approved: "Approved decisions",
    unclear: "Unclear · pending",
    missing: "Missing decisions · pending",
    excluded: "Excluded scope",
  })) {
    const rows = p.requirements.filter(
      (r) => r.applicability && r.status === key,
    );
    if (!rows.length) continue;
    lines.push(
      "",
      label,
      ...rows.map((r) =>
        [
          displayId(r.id),
          r.title,
          r.origin === "reviewer"
            ? "Reviewer edit"
            : r.origin === "system_proposal"
              ? "Proposed"
              : "",
          r.description,
          r.exclusionReason,
        ]
          .filter(Boolean)
          .join(" · "),
      ),
    );
  }
  return [
    ...lines,
    "",
    deliverables.length ? "Deliverables" : "Deliverables pending",
    ...deliverables.map((d) => (d.checked ? "[x] " : "[ ] ") + d.title),
    "",
    risks.length ? "Scope risks" : "No open risks recorded",
    ...risks.map(
      (k) =>
        k.title +
        " (" +
        k.severity +
        ") — " +
        [...new Set([k.description, k.potentialImpact])].join(" ") +
        " " +
        k.recommendedAction,
    ),
    "",
    "Acceptance criteria",
    [
      p.requirements.find(
        (r) =>
          r.applicability &&
          r.category === "acceptance" &&
          r.status === "approved",
      )?.description,
      p.acceptanceCriteria,
    ]
      .filter(Boolean)
      .join("\n") || "Pending",
    "",
    questions.length ? "Client questions" : "No open client questions",
    ...questions.map(
      (q) =>
        displayId(q.id) +
        " · " +
        q.question +
        (q.status === "skipped" ? " (skipped)" : ""),
    ),
  ].join("\n");
}
