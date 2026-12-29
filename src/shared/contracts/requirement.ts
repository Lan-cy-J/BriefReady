import { z } from "zod";
export const id = z.string().min(1);
export const priority = z.enum(["critical", "important", "minor"]);
export const origin = z.enum([
  "client_request",
  "reviewer",
  "clarification",
  "simulation",
  "system_proposal",
]);
export const evidence = z.object({
  source: z.literal("originalRequest"),
  quote: id,
  startIndex: z.int().nonnegative(),
  endIndex: z.int().positive(),
});
export type Evidence = z.infer<typeof evidence>;
export function verifyEvidence(source: string, e: Evidence) {
  return (
    e.startIndex >= 0 &&
    e.endIndex <= source.length &&
    e.endIndex > e.startIndex &&
    source.slice(e.startIndex, e.endIndex) === e.quote
  );
}
export function locate(
  source: string,
  quote: string,
  occurrence = 0,
): Evidence {
  let startIndex = -1;
  for (let n = 0; n <= occurrence; n++) {
    startIndex = source.indexOf(quote, startIndex + 1);
    if (!quote || startIndex < 0) throw Error("Missing source quote");
  }
  return {
    source: "originalRequest",
    quote,
    startIndex,
    endIndex: startIndex + quote.length,
  };
}
export const condition = z.object({ questionId: id, alternativeId: id });
export const paymentTiming = z.enum(["before", "after", "instant"]);
const status = z.enum([
  "confirmed",
  "approved",
  "missing",
  "unclear",
  "excluded",
]);
export const weights = { critical: 3, important: 2, minor: 1 } as const;
export const requirement = z
  .object({
    id,
    title: id,
    description: z.string(),
    category: id,
    status,
    origin,
    evidence: evidence.array(),
    priority,
    weight: z.int(),
    linkedQuestionIds: id.array(),
    dependencies: condition.array(),
    applicability: z.boolean(),
    exclusionReason: id.optional(),
    capabilityId: id.optional(),
    combinedTiming: paymentTiming.optional(),
    generatedFollowUp: z.boolean().optional(),
    parentDecisionId: id.optional(),
    previousStatus: status.optional(),
    createdAt: id,
    updatedAt: id,
  })
  .refine(
    (r) =>
      r.weight === weights[r.priority] &&
      (!(r.status === "confirmed" || r.status === "unclear") ||
        r.evidence.length > 0) &&
      (r.status !== "missing" || !r.evidence.length) &&
      (r.status !== "excluded" || !!r.exclusionReason?.trim()),
  );
export type Requirement = z.infer<typeof requirement>;
export const deliverable = z.object({
  id,
  title: id,
  description: z.string(),
  relatedRequirementIds: id.array(),
  origin,
  parentDecisionId: id.optional(),
  includedInScope: z.boolean(),
  checked: z.boolean(),
  editable: z.boolean(),
  alternativeId: id.optional(),
});
export type Deliverable = z.infer<typeof deliverable>;
export const decision = z.object({
  id,
  requirementId: id,
  questionId: id.optional(),
  resolutionStatus: z
    .enum(["resolved", "partially_resolved", "unresolved", "contradictory"])
    .optional(),
  interpretation: id.optional(),
  previousValue: z.string(),
  selectedValue: id,
  source: origin,
  timestamp: id,
  revision: z.int(),
  affectedRequirementIds: id.array(),
  supersedes: id.optional(),
  alternativeId: id.optional(),
});
export type Decision = z.infer<typeof decision>;
