import {
  weights,
  type Requirement,
  type ClarificationQuestion,
} from "@/shared/contracts";
export const normal = (text: string) =>
  text
    .trim()
    .toLowerCase()
    .replace(/[?.!]+$/, "")
    .replace(/\s+/g, " ");
export function followUp(
  key: string,
  title: string,
  text: string,
  rationale: string,
  priority: Requirement["priority"],
  stamp: string,
) {
  const requirement: Requirement = {
    id: "R-" + key,
    title,
    description: "",
    category: "scope",
    status: "missing",
    origin: "system_proposal",
    priority,
    weight: weights[priority],
    evidence: [],
    applicability: true,
    dependencies: [],
    createdAt: stamp,
    updatedAt: stamp,
    linkedQuestionIds: ["Q-" + key],
  };
  const question: ClarificationQuestion = {
    id: "Q-" + key,
    requirementId: requirement.id,
    question: text,
    rationale,
    priority,
    suggestedAnswers: [],
    allowCustomAnswer: true,
    status: "pending",
    dependencies: [],
    createdAt: stamp,
  };
  return { requirement, question };
}
