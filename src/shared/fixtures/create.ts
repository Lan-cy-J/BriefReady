import {
  type Project,
  type Simulation,
  type Requirement,
  type Alternative,
  type Screen,
  locate,
  weights,
  project,
} from "@/shared/contracts";
import { samples } from "@/shared/constants/samples";
type Row = [
  title: string,
  quote: string,
  priority: Requirement["priority"],
  question?: string,
  why?: string,
  choices?: string[],
  depends?: string,
];
type Hazard = [index: number, title: string, impact: string, action: string];
const stamp = "2026-01-01T00:00:00Z";
export function fixture(
  key: keyof typeof samples,
  title: string,
  projectType: Project["projectType"],
  objective: string,
  rows: Row[],
  risks: Hazard[],
  flow?: [number, Simulation["simulationType"], string, Alternative[]],
): Project {
  const originalRequest = samples[key];
  const p: Project = {
    id: key,
    title,
    projectType,
    objective,
    originalRequest,
    createdAt: stamp,
    updatedAt: stamp,
    revision: 1,
    analysisMode: "mock",
    acceptanceCriteria: "",
    requirements: [],
    risks: [],
    questions: [],
    decisions: [],
    deliverables: [],
    simulations: [],
  };
  rows.forEach(
    ([title, quote, priority, question, why, choices = [], depends], i) => {
      const n = String(i + 1).padStart(2, "0"),
        id = "R-" + n,
        q = "Q-" + n;
      const dependencies =
        depends && flow
          ? [
              {
                questionId: "Q-" + String(flow[0]).padStart(2, "0"),
                alternativeId: depends,
              },
            ]
          : [];
      const status = !quote ? "missing" : question ? "unclear" : "confirmed";
      p.requirements.push({
        id,
        title,
        description: "",
        category: title === "Acceptance criteria" ? "acceptance" : projectType,
        status,
        origin: quote ? "client_request" : "system_proposal",
        priority,
        weight: weights[priority],
        evidence: quote ? [locate(originalRequest, quote)] : [],
        linkedQuestionIds: question ? [q] : [],
        dependencies,
        applicability: !depends,
        createdAt: stamp,
        updatedAt: stamp,
      });
      if (question)
        p.questions.push({
          id: q,
          requirementId: id,
          question,
          rationale: why!,
          priority,
          suggestedAnswers: choices.map((label) => ({
            id: label,
            label,
            description: "",
          })),
          allowCustomAnswer: true,
          status: depends ? "inactive" : "pending",
          dependencies,
          createdAt: stamp,
          simulatorType: flow?.[0] === i + 1 ? flow[1] : undefined,
        });
      else
        p.deliverables.push({
          id: "D-" + n,
          title,
          description: "",
          relatedRequirementIds: [id],
          origin: "client_request",
          checked: false,
          includedInScope: true,
          editable: true,
        });
    },
  );
  p.questions.sort((a, b) => weights[b.priority] - weights[a.priority]);
  risks.forEach(([i, title, impact, action]) => {
    const r = p.requirements[i - 1];
    p.risks.push({
      id: "K-" + i,
      title,
      description: impact,
      category: projectType,
      severity: r.priority === "critical" ? "high" : "medium",
      evidence: r.evidence,
      relatedRequirementIds: [r.id],
      potentialImpact: impact,
      recommendedAction: action,
      status: "open",
    });
  });
  if (flow) {
    const [i, simulationType, projectContext, alternatives] = flow,
      r = p.requirements[i - 1];
    for (const a of alternatives) {
      const follow = p.questions.filter((q) =>
        q.dependencies.some((d) => d.alternativeId === a.id),
      );
      a.proposedStateChanges.activateQuestionIds = follow.map((q) => q.id);
      a.scopeImpact.newQuestions = follow.map((q) => q.question);
      a.scopeImpact.introduced = follow.map(
        (q) => p.requirements.find((x) => x.id === q.requirementId)!.title,
      );
      a.scopeImpact.affected = [r.title];
      a.scopeImpact.removed = alternatives
        .filter((x) => x !== a)
        .flatMap((x) => x.scopeImpact.additionalDeliverables);
    }
    p.simulations.push({
      id: "S-01",
      requirementId: r.id,
      questionId: r.linkedQuestionIds[0],
      title: r.title,
      simulationType,
      projectContext,
      description: "Compare the customer journey before committing scope.",
      alternatives,
    });
  }
  return project.parse(p);
}
export function path(
  id: string,
  title: string,
  description: string,
  complexity: "low" | "medium" | "high",
  steps: [Screen["componentType"], string, string][],
  additionalDeliverables: string[],
  dependencies: string[],
  risk: string,
  assumption: string,
): Alternative {
  return {
    id,
    title,
    description,
    screens: steps.map(([componentType, title, action], i) => ({
      id: "step-" + i,
      componentType,
      title,
      props: {},
      availableActions: [action],
    })),
    scopeImpact: {
      complexity,
      additionalDeliverables,
      dependencies,
      potentialRisks: [risk],
      assumptions: [assumption],
      introduced: [],
      affected: [],
      newQuestions: [],
      removed: [],
    },
    proposedDecision: title,
    proposedStateChanges: { activateQuestionIds: [] },
  };
}
