import type {
  ClarificationQuestion,
  ClarificationOption,
  Project,
} from "@/shared/contracts";
import { tentativeStatus } from "./resolution";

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
