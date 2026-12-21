import { z } from "zod";
import {
  id,
  requirement,
  deliverable,
  decision,
  verifyEvidence,
} from "./requirement";
import { question } from "./clarification";
import { risk } from "./risk";
import { simulation } from "./simulator";
export const limit = 5000;
export const request = id
  .max(limit)
  .refine((s) => !!s.trim(), "Paste a request first");
export const category = z.enum([
  "website",
  "ecommerce",
  "mobile_app",
  "saas",
  "booking",
  "data_analytics",
  "branding",
  "design",
  "marketing",
  "writing",
  "other",
]);
export const project = z
  .object({
    id,
    title: id,
    originalRequest: request,
    projectType: category,
    objective: z.string(),
    requirements: requirement.array(),
    questions: question.array(),
    risks: risk.array(),
    deliverables: deliverable.array(),
    decisions: decision.array(),
    simulations: simulation.array(),
    acceptanceCriteria: z.string(),
    createdAt: id,
    updatedAt: id,
    revision: z.int().positive(),
    analysisMode: z.enum(["mock", "live"]),
  })
  .refine((p) => {
    const rs = p.requirements.map((r) => r.id),
      qs = p.questions.map((q) => q.id),
      alts = p.simulations.flatMap((s) => s.alternatives);
    const valid = (deps: { questionId: string; alternativeId: string }[]) =>
      deps.every((d) =>
        p.simulations.some(
          (s) =>
            s.questionId === d.questionId &&
            s.alternatives.some((a) => a.id === d.alternativeId),
        ),
      );
    return (
      [
        p.requirements,
        p.questions,
        p.risks,
        p.deliverables,
        p.decisions,
        p.simulations,
        alts,
      ].every((list) => new Set(list.map((i) => i.id)).size === list.length) &&
      [...p.requirements, ...p.risks].every((r) =>
        r.evidence.every((e) => verifyEvidence(p.originalRequest, e)),
      ) &&
      p.requirements.every(
        (r) =>
          valid(r.dependencies) &&
          r.linkedQuestionIds.every((i) =>
            p.questions.some((q) => q.id === i && q.requirementId === r.id),
          ),
      ) &&
      p.questions.every(
        (q) => valid(q.dependencies) && rs.includes(q.requirementId),
      ) &&
      [...p.risks, ...p.deliverables].every((d) =>
        d.relatedRequirementIds.every((i) => rs.includes(i)),
      ) &&
      p.simulations.every(
        (s) =>
          p.questions.some(
            (q) => q.id === s.questionId && q.requirementId === s.requirementId,
          ) &&
          s.alternatives.every((a) =>
            a.proposedStateChanges.activateQuestionIds.every((i) =>
              qs.includes(i),
            ),
          ),
      ) &&
      p.decisions.every(
        (d) =>
          rs.includes(d.requirementId) &&
          (!d.questionId || qs.includes(d.questionId)) &&
          d.affectedRequirementIds.every((i) => rs.includes(i)) &&
          (!d.supersedes || p.decisions.some((x) => x.id === d.supersedes)),
      )
    );
  }, "Invalid references or evidence");
export type Project = z.infer<typeof project>;
export interface ProjectUIState {
  activeId?: string;
  selectedRequirementId?: string;
  activeQuestionId?: string;
  activeSimulationId?: string;
  alternativeId?: string;
  activePanel: "Source" | "Brief" | "Questions";
  loading: boolean;
  currentError?: string;
}
