import { z } from "zod";
import { project, request } from "./project";
import { id, requirement, deliverable } from "./requirement";
import { question } from "./clarification";
import { risk } from "./risk";
import { simulation } from "./simulator";
export const analysisInput = z.object({ originalRequest: request });
export const analysisResult = project;
export const clarificationInput = z.object({
  questionId: id,
  requirementId: id,
  answer: id.max(2000),
});
export const clarificationResult = clarificationInput.extend({
  newQuestions: question.array(),
  deactivate: id.array(),
  proposals: requirement.array(),
  risks: risk.array(),
  proposedDeliverables: deliverable.array(),
});
export const simulationInput = z.object({
  originalRequest: request,
  questionId: id,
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
