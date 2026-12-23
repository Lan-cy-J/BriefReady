import { z } from "zod";
import { category, priority, simulationType, risk } from "@/shared/contracts";

// Only plain JSON types on the wire. Keep business constraints local.
const text = z.string().refine((s) => !!s.trim());
const hazard = z.strictObject({
  title: text,
  description: text,
  category: text,
  severity: risk.shape.severity,
  related: z.array(z.number()),
  impact: text,
  action: text,
});
const question = z.strictObject({
  text,
  why: text,
  risk: hazard.nullable(),
  options: z.array(text),
  simulation: simulationType.nullable(),
});
const item = z.strictObject({
  capability: z.number().optional(),
  title: text,
  description: text,
  category: text,
  status: z.enum(["confirmed", "open", "excluded"]),
  priority,
  quote: text.nullable(),
  occurrence: z.number(),
  deliverable: z.boolean(),
  question: question.nullable(),
});
export const extraction = z.strictObject({
  title: text,
  category,
  objective: text,
  requirements: z.array(item),
});
export type Extraction = z.infer<typeof extraction>;
export const responseFormat = {
  type: "json_schema",
  json_schema: {
    name: "brief",
    strict: true,
    schema: z.toJSONSchema(
      extraction.extend({ requirements: z.array(item.required()) }),
      { target: "draft-7" },
    ),
  },
} as const;
