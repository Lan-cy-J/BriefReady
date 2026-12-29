import type {
  ClarificationQuestion,
  ClarificationOption,
  Project,
  Simulation,
} from "@/shared/contracts";
import { tentativeStatus } from "./resolution";

export function currentAlternative(p: Project, s: Simulation) {
  const q = p.questions.find(
    (x) => x.id === s.questionId && x.requirementId === s.requirementId,
  );
  const last = p.decisions.findLast((d) => d.questionId === s.questionId);
  if (
    q?.status !== "answered" ||
    !last ||
    last.selectedValue !== q.answer ||
    !p.requirements.some(
      (r) =>
        r.id === s.requirementId && r.applicability && r.status === "approved",
    )
  )
    return;
  return s.alternatives.find(
    (a) =>
      a.id === last.alternativeId && a.proposedDecision === last.selectedValue,
  );
}

// The same alternatives drive the text buttons and interactive previews,
// including in saved projects whose model supplied different option labels.
export function answerOptions(
  p: Project,
  q: ClarificationQuestion,
): ClarificationOption[] {
  const sim = p.simulations.find(
    (s) => s.questionId === q.id && s.requirementId === q.requirementId,
  );
  if (!sim) return q.suggestedAnswers;
  return [
    ...sim.alternatives.map((a) => ({
      id: a.id,
      label: a.proposedDecision,
      description: a.description,
      alternativeId: a.id,
    })),
    ...q.suggestedAnswers.filter((o) =>
      tentativeStatus(o.label, q.suggestedAnswers),
    ),
  ];
}
export function paymentMethod(text: string) {
  const requested = text
    .replace(/^.*?\breplace\b.*?\bwith\b/i, "")
    .replace(/^.*?\bfrom\b.*?\bto\b/i, "")
    .replace(/^\s*instead of [^,]+,\s*/i, "")
    .split(/\binstead of\b|\brather than\b/i)[0];
  const checkout = /checkout|pay directly/i.test(requested);
  const link = /payment links?/i.test(requested);
  return checkout === link ? "" : checkout ? "checkout" : "link";
}
