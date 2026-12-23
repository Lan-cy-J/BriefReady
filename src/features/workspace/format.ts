import type { Project } from "@/shared/contracts";
import {
  activeRisks,
  includedDeliverables,
  pendingQuestions,
  readinessScore,
} from "@/shared/store/selectors";
import {
  currentScope,
  objectiveNeedsReview,
  reviewRequired,
} from "@/shared/domain/scope";

export function displayId(p: Project, id: string) {
  const index = p.requirements.findIndex((r) => r.id === id);
  const question = p.questions.findIndex((q) => q.id === id);
  if (index < 0 && question < 0) return "Proposed";
  return (
    (index >= 0 ? "R-" : "Q-") +
    String(1 + (index >= 0 ? index : question)).padStart(2, "0")
  );
}
export function clientMessage(p: Project) {
  const qs = pendingQuestions(p);
  const review = reviewRequired(p)
    ? "We’re still reviewing the current scope."
    : "";
  return [
    "Hi,",
    "I’m following up on " + p.title + ".",
    review,
    qs.length
      ? "Could you clarify the following?"
      : review
        ? "I’ll follow up once the review is complete."
        : "There are no open questions at present.",
    ...qs.map((q) => displayId(p, q.id) + " · " + q.question),
    "Thank you!",
  ]
    .filter(Boolean)
    .join("\n");
}
export function sections(p: Project) {
  const score = readinessScore(p),
    items = includedDeliverables(p),
    risks = activeRisks(p),
    questions = pendingQuestions(p);
  const review = objectiveNeedsReview(p);
  const result = [
    {
      heading: p.title,
      rows: [
        (p.analysisMode === "mock"
          ? "Demo brief"
          : p.requirements.some((r) => r.category === "source_review")
            ? "Partial draft · Check against the original request"
            : "Project brief") +
          " · " +
          score.score +
          "% clarity" +
          (reviewRequired(p) ? " · Review required" : ""),
        score.explanation,
      ],
    },
    {
      heading: "Current project objective",
      rows: [
        review ? currentScope(p) : p.objective || "Pending",
        ...(review
          ? [
              "Review required · The saved objective may conflict with current scope. Reconcile it before sign-off.",
            ]
          : []),
      ],
    },
    {
      heading: "Original client request · historical source",
      rows: [p.originalRequest],
    },
  ];
  for (const [status, heading] of Object.entries({
    confirmed: "Confirmed requirements",
    approved: "Approved decisions",
    unclear: "Unclear requirements",
    missing: "Missing decisions",
    excluded: "Excluded scope",
  })) {
    const rows = p.requirements
      .filter((r) => r.applicability && r.status === status)
      .map((r) => {
        const decision =
          status === "approved"
            ? p.decisions.findLast(
                (d) => d.requirementId === r.id && d.questionId,
              )
            : undefined;
        const source =
          decision?.alternativeId || decision?.source === "simulation"
            ? "Workflow approval"
            : decision?.source === "reviewer"
              ? "Reviewer-approved scope change"
              : decision
                ? "Reviewer answer"
                : "";
        const details =
          decision?.selectedValue ??
          (status === "excluded"
            ? r.exclusionReason
            : status === "confirmed"
              ? ""
              : r.description);
        return [
          [
            displayId(p, r.id),
            r.title,
            source,
            r.origin === "reviewer" && !decision ? "Reviewer edit" : "",
            details !== r.title ? details : "",
          ]
            .filter(Boolean)
            .join(" · "),
          ...r.evidence.map(
            (e) =>
              (decision ? "Original wording" : "Source") +
              "  “" +
              e.quote +
              "”",
          ),
        ].join("\n");
      });
    if (rows.length) result.push({ heading, rows });
  }
  const acceptance = [
    ...p.requirements
      .filter(
        (r) =>
          r.applicability &&
          r.category === "acceptance" &&
          r.status === "approved",
      )
      .map((r) => r.description),
    p.acceptanceCriteria,
  ].filter(Boolean);
  result.push(
    {
      heading: "Deliverables",
      rows: items.length
        ? items.map((d) => (d.checked ? "[x] " : "[ ] ") + d.title)
        : ["Pending"],
    },
    {
      heading: "Scope risks",
      rows: risks.length
        ? risks.map(
            (k) =>
              k.title +
              " (" +
              k.severity +
              ") — " +
              [
                ...new Set([
                  k.description,
                  k.potentialImpact,
                  k.recommendedAction,
                ]),
              ].join(" "),
          )
        : ["No open risks recorded"],
    },
    {
      heading: "Acceptance criteria",
      rows: acceptance.length ? acceptance : ["Pending"],
    },
    {
      heading: "Client questions",
      rows: questions.length
        ? questions.map(
            (q) =>
              displayId(p, q.id) +
              " · " +
              displayId(p, q.requirementId) +
              " · " +
              q.question +
              (q.status === "skipped" ? " (skipped)" : ""),
          )
        : ["No open client questions"],
    },
  );
  return result;
}
export function brief(p: Project) {
  return sections(p)
    .map((s) => [s.heading, ...s.rows].join("\n"))
    .join("\n\n");
}
