import { z } from "zod";
export const message = z
  .string()
  .max(5000)
  .refine((s) => !!s.trim());
export const kind = z.enum([
  "addition",
  "modification",
  "removal",
  "contradiction",
  "clarification",
  "no_change",
]);
export const change = z
  .object({
    kind,
    title: z.string().min(1),
    reason: z.string(),
    value: z.string(),
    confirmedConflict: z.boolean().optional(),
    quote: z.string().min(1),
    target: z.string(),
    before: z.string(),
    affected: z.array(z.string()),
    questions: z.array(z.string()),
    risks: z.array(z.string()),
    workflow: z.enum(["", "link", "checkout"]),
    mapped: z.string().optional(),
    conflict: z.boolean(),
    choice: z.enum(["pending", "accepted", "rejected"]),
  })
  .refine(
    (c) => c.kind === "removal" || c.kind === "no_change" || !!c.value.trim(),
  );
export const proposalChange = z.object({
  id: z.uuid(),
  projectId: z.string(),
  revision: z.int(),
  share: z.uuid(),
  baseline: z.int(),
  agreed: z.string(),
  created: z.string(),
  message,
  changes: change.array().min(1).max(12),
  finished: z.string().optional(),
  result: z.int().optional(),
});
export type ChangeSet = z.infer<typeof proposalChange>;
export type Change = z.infer<typeof change>;
export type Baseline = {
  workflows?: { simulationType: string; itemId: string }[];
  title: string;
  revision: number;
  objective: string;
  criteria: string;
  items: { id: string; title: string; detail: string }[];
  deliverables: string[];
};
export function rows(b: Baseline) {
  return [
    ...b.items.map((i) => ({ id: i.id, text: i.title + " — " + i.detail })),
    ...b.deliverables.map((text, i) => ({ id: "d/" + i, text })),
    ...["objective", "criteria"]
      .map((id) => ({
        id,
        text: id === "objective" ? b.objective : b.criteria,
      }))
      .filter((i) => i.text),
  ];
}
