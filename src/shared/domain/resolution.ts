import type { ClarificationOption } from "@/shared/contracts";
import { normal } from "./followUp";

// Only override a decision for a standalone deferral or tentative leading answer.
// Leave uncertainty about other topics to contextual review.
export function tentativeStatus(
  value: string,
  options: ClarificationOption[] = [],
) {
  const text = normal(value).replaceAll("’", "'");
  const status = options.find(
    (o) => normal(o.label) === normal(value),
  )?.resolutionStatus;
  if (status && status !== "resolved") return status;
  if (
    /^(?:(?:i|we)(?:'m|'re| am| are)? )?(?:not sure|unsure|undecided|not decided|haven't decided|don't know|do not know|maybe|to be (?:decided|confirmed|determined)|tbd)(?: yet)?$/.test(
      text,
    ) ||
    /^(?:(?:i|we)(?:'ll| will)? )?(?:confirm later|(?:need to )?ask (?:the |my )?client|decide later)$/.test(
      text,
    )
  )
    return "unresolved";
  if (
    /^(?:maybe|possibly|whenever possible|not sure|i'm not sure)\b/.test(text)
  )
    return "partially_resolved";
}
