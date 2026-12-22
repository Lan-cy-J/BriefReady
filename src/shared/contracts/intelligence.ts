import { z } from "zod";
import { project, request, category } from "./project";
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
export const analysisInput = z.strictObject({ originalRequest: request });
export const analysisResult = project;
const bounded = id.max(200).refine((v) => !!v.trim());
const summary = z.object(requirement.shape).pick({
  id: true,
  title: true,
  description: true,
  status: true,
  origin: true,
  evidence: true,
  applicability: true,
  linkedQuestionIds: true,
  exclusionReason: true,
  parentDecisionId: true,
});
const context = z
  .object({
    projectId: bounded,
    revision: z.int().positive(),
    projectType: category,
    objective: z.string().max(5000),
    originalRequest: request,
    questionText: id.max(2000).refine((v) => !!v.trim()),
    requirement: summary,
    relevantRequirements: summary.array().min(1).max(30),
    relevantQuestions: question
      .pick({
        id: true,
        requirementId: true,
        question: true,
        status: true,
        answer: true,
        suggestedAnswers: true,
      })
      .array()
      .max(30),
    relevantDecisions: decision
      .pick({
        id: true,
        questionId: true,
        requirementId: true,
        selectedValue: true,
        revision: true,
      })
      .array()
      .max(20),
  })
  .refine((c) => JSON.stringify(c).length <= 40000);
const base = z.object({
  questionId: bounded,
  requirementId: bounded,
  answer: id.max(2000).refine((v) => !!v.trim()),
});
export const clarificationInput = base
  .strict()
  .extend({ context: context.optional() })
  .refine((input) => {
    const c = input.context;
    if (!c) return true;
    const rs = c.relevantRequirements,
      qs = c.relevantQuestions;
    const target = qs.find((q) => q.id === input.questionId);
    return (
      target &&
      target.requirementId === input.requirementId &&
      target.question === c.questionText &&
      target.status !== "inactive" &&
      c.requirement.id === input.requirementId &&
      c.requirement.applicability &&
      c.requirement.status !== "excluded" &&
      JSON.stringify(rs[0]) === JSON.stringify(c.requirement) &&
      [rs, qs, c.relevantDecisions].every(
        (list) => new Set(list.map((x) => x.id)).size === list.length,
      ) &&
      rs.every((r) =>
        r.evidence.every((e) => verifyEvidence(c.originalRequest, e)),
      ) &&
      qs.every((q) =>
        rs.some(
          (r) => r.id === q.requirementId && r.linkedQuestionIds.includes(q.id),
        ),
      ) &&
      c.relevantDecisions.every(
        (d) =>
          d.revision <= c.revision &&
          rs.some(
            (r) =>
              r.id === d.requirementId &&
              (!d.questionId || r.linkedQuestionIds.includes(d.questionId)),
          ),
      )
    );
  });
export type ClarificationInput = z.infer<typeof clarificationInput>;
export const resolutionStatus = z.enum([
  "resolved",
  "partially_resolved",
  "unresolved",
  "contradictory",
]);
export const proposal = z.object({
  projectId: bounded,
  baseRevision: z.int().positive(),
  proposalId: bounded,
  interpretation: id.max(2000),
  resolutionStatus,
  affectedRequirementIds: bounded.array().max(40),
  proposedUpdates: z
    .array(z.object({ requirementId: bounded, value: id.max(2000) }))
    .max(1),
  assumptions: id.max(500).array().max(3),
  contradictions: z
    .array(
      z.object({
        requirementId: bounded,
        earlier: id,
        conflicting: id,
        reason: id,
        question: id,
      }),
    )
    .max(3),
});
export const clarificationResult = base.extend({
  proposal: proposal.optional(),
  newQuestions: question.array(),
  deactivate: id.array(),
  proposals: requirement.array(),
  risks: risk.array(),
  proposedDeliverables: deliverable.array(),
});
export const simulationInput = z.strictObject({
  originalRequest: request,
  questionId: bounded,
});
export const simulationResult = simulation;
export type AnalysisResult = z.infer<typeof analysisResult>;
export type ClarificationResult = z.infer<typeof clarificationResult>;
export type SimulationResult = z.infer<typeof simulationResult>;
export interface IntelligenceClient {
  analyseRequest(input: z.infer<typeof analysisInput>): Promise<AnalysisResult>;
  clarifyRequirement(
    input: z.infer<typeof clarificationInput>,
  ): Promise<ClarificationResult>;
  generateSimulation(
    input: z.infer<typeof simulationInput>,
  ): Promise<SimulationResult>;
}
