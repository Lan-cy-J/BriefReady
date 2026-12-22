import { mockProposal } from "../clarification";
import { fixtures } from "@/shared/fixtures";
import { project, type IntelligenceClient } from "@/shared/contracts";
export const mock: IntelligenceClient = {
  async analyseRequest({ originalRequest }) {
    const sample = fixtures.find((f) => f.originalRequest === originalRequest);
    if (sample) return structuredClone(sample);
    const stamp = new Date().toISOString();
    return project.parse({
      id: "custom",
      originalRequest,
      title: "Custom request",
      projectType: "other",
      analysisMode: "mock",
      objective: "",
      requirements: [],
      questions: [],
      decisions: [],
      risks: [],
      deliverables: [],
      simulations: [],
      acceptanceCriteria: "",
      createdAt: stamp,
      updatedAt: stamp,
      revision: 1,
    });
  },
  async clarifyRequirement(input) {
    if (input.context) return mockProposal(input);
    return {
      ...input,
      newQuestions: [],
      deactivate: [],
      proposals: [],
      risks: [],
      proposedDeliverables: [],
    };
  },
  async generateSimulation(input) {
    const s = fixtures
      .find((f) => f.originalRequest === input.originalRequest)
      ?.simulations.find((s) => s.questionId === input.questionId);
    if (!s) throw Error("No demo workflow");
    return structuredClone(s);
  },
};
