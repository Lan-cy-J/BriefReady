import { z } from "zod";
import { id, evidence } from "./requirement";
export const risk = z.object({
  id,
  title: id,
  description: id,
  category: id,
  severity: z.enum(["low", "medium", "high", "critical"]),
  evidence: evidence.array(),
  relatedRequirementIds: id.array(),
  potentialImpact: id,
  recommendedAction: id,
  status: z.enum(["open", "resolved"]),
});
export type Risk = z.infer<typeof risk>;
