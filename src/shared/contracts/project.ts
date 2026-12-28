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
import { proposalChange } from "./scopeChange";
const shape = z.object({
  scopeReviews: proposalChange.array().optional(),
  id,
  title: id,
  originalRequest: request,
  projectType: category,
  objective: z.string(),
  originalObjective: z.string().optional(),
  reviewedScope: z.string().optional(),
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
});
export function dependencyOrder(p: z.infer<typeof shape>) {
  const byQuestion = new Map(p.questions.map((q) => [q.id, q]));
  const parents = new Map(p.requirements.map((r) => [r.id, new Set<string>()]));
  for (const r of p.requirements) {
    const edges = parents.get(r.id)!;
    if (r.capabilityId) {
      if (!parents.has(r.capabilityId)) return;
      edges.add(r.capabilityId);
    }
    const parent = p.decisions.find((d) => d.id === r.parentDecisionId);
    if (r.parentDecisionId && !parent?.questionId) return;
    if (parent) edges.add(parent.requirementId);
    for (const d of [
      ...r.dependencies,
      ...p.questions
        .filter((q) => q.requirementId === r.id)
        .flatMap((q) => q.dependencies),
    ]) {
      const q = byQuestion.get(d.questionId);
      if (!q) return;
      edges.add(q.requirementId);
    }
  }
  const order: string[] = [];
  while (parents.size) {
    const ready = [...parents].filter(([, edges]) => !edges.size);
    if (!ready.length) return;
    for (const [id] of ready) {
      order.push(id);
      parents.delete(id);
      for (const edges of parents.values()) edges.delete(id);
    }
  }
  return order;
}
export const project = shape.refine((p) => {
  const rs = p.requirements.map((r) => r.id),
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
    !!dependencyOrder(p) &&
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
      (q) =>
        valid(q.dependencies) &&
        rs.includes(q.requirementId) &&
        q.suggestedAnswers.every(
          (o) =>
            !o.alternativeId ||
            p.simulations.some(
              (s) =>
                s.questionId === q.id &&
                s.alternatives.some(
                  (a) =>
                    a.id === o.alternativeId && a.proposedDecision === o.label,
                ),
            ),
        ),
    ) &&
    [...p.risks, ...p.deliverables].every((d) =>
      d.relatedRequirementIds.every((i) => rs.includes(i)),
    ) &&
    p.deliverables.every(
      (d) =>
        (!d.parentDecisionId ||
          p.decisions.some(
            (parent) => parent.id === d.parentDecisionId && parent.questionId,
          )) &&
        (!d.alternativeId || alts.some((a) => a.id === d.alternativeId)),
    ) &&
    p.simulations.every(
      (s) =>
        p.questions.some(
          (q) => q.id === s.questionId && q.requirementId === s.requirementId,
        ) &&
        s.alternatives.every((a) =>
          a.proposedStateChanges.activateQuestionIds.every((i) =>
            p.questions.some(
              (q) =>
                q.id === i &&
                q.dependencies.some(
                  (dep) =>
                    dep.questionId === s.questionId &&
                    dep.alternativeId === a.id,
                ),
            ),
          ),
        ),
    ) &&
    p.decisions.every(
      (d) =>
        (!d.alternativeId ||
          p.simulations.some(
            (s) =>
              s.questionId === d.questionId &&
              s.alternatives.some((a) => a.id === d.alternativeId),
          )) &&
        rs.includes(d.requirementId) &&
        (!d.questionId ||
          p.questions.some(
            (q) => q.id === d.questionId && q.requirementId === d.requirementId,
          )) &&
        d.affectedRequirementIds.every((i) => rs.includes(i)) &&
        (!d.supersedes || p.decisions.some((x) => x.id === d.supersedes)),
    )
  );
}, "Invalid references or evidence");
export type Project = z.infer<typeof project>;
export type AnalysisMode = Project["analysisMode"];
export interface ProjectUIState {
  analysisRequestId?: string;
  retryAt?: number;
  clarification?: {
    requestId: string;
    projectId: string;
    revision: number;
    questionId: string;
    requirementId: string;
    answer: string;
    loading: boolean;
    error?: string;
    retryAt?: number;
    pending?: import("./intelligence").ClarificationResult;
  };
  activeId?: string;
  selectedRequirementId?: string;
  activeQuestionId?: string;
  activeSimulationId?: string;
  alternativeId?: string;
  activePanel: "Source" | "Brief" | "Questions";
  loading: boolean;
  currentError?: string;
}
