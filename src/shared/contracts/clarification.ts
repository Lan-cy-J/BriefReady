import { z } from "zod";
import { id, priority, condition } from "./requirement";
import { simulationType } from "./simulator";
export const option = z.object({
  id,
  label: id,
  alternativeId: id.optional(),
  description: z.string(),
  resolutionStatus: z
    .enum(["resolved", "unresolved", "partially_resolved"])
    .optional(),
});
export const question = z.object({
  id,
  requirementId: id,
  question: id,
  rationale: id,
  reconsideration: z.boolean().optional(),
  priority,
  suggestedAnswers: option.array(),
  allowCustomAnswer: z.boolean(),
  status: z.enum(["pending", "answered", "skipped", "inactive"]),
  answer: id.optional(),
  simulatorType: simulationType.optional(),
  dependencies: condition.array(),
  createdAt: id,
});
export type ClarificationQuestion = z.infer<typeof question>;
export type ClarificationOption = z.infer<typeof option>;
