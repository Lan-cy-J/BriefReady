import type { Project, Screen } from "@/shared/contracts";
import { savedConnection } from "@/shared/domain/combined";
import { revisedQuestion } from "@/shared/domain/scope";
import { currentAlternative } from "@/shared/domain/workflowOptions";

// Resolve only decisions already exposed as individual client review items.
export function selectedWorkflows(
  project: Project,
  items: { id: string; detail: string }[],
) {
  const connection = savedConnection(project);
  return project.simulations.flatMap((sim) => {
    const { questionId, requirementId, simulationType } = sim;
    const itemId = "q/" + questionId;
    const question = project.questions.find(
      (q) => q.id === questionId && q.requirementId === requirementId,
    );
    const decision = project.decisions.findLast(
      (d) => d.questionId === questionId,
    );
    const option = currentAlternative(project, sim);
    if (
      !question?.answer ||
      !decision ||
      decision.requirementId !== requirementId ||
      !option ||
      decision.selectedValue !== option.proposedDecision ||
      !items.some(
        (i) =>
          i.id === itemId &&
          i.detail ===
            (revisedQuestion(project, questionId)
              ? ""
              : question.question + " — ") +
              option.proposedDecision,
      ) ||
      project.simulations
        .flatMap((s) => s.alternatives)
        .filter((a) => a.id === option.id).length !== 1
    )
      return [];

    const steps: Pick<
      Screen,
      "id" | "componentType" | "title" | "availableActions"
    >[] = [];
    const screens = option.screens;
    if (new Set(screens.map((s) => s.id)).size !== screens.length) return [];
    for (let i = 0; i < screens.length;) {
      const { id, componentType, title, availableActions, props } = screens[i];
      if (
        availableActions.length !== 1 ||
        !availableActions[0].trim() ||
        !title.trim()
      )
        return [];
      steps.push({
        id,
        componentType,
        title,
        availableActions: [availableActions[0]],
      });
      const next =
        props.nextId === undefined
          ? i + 1
          : screens.findIndex((s) => s.id === props.nextId);
      if (next <= i) return [];
      i = next;
    }
    return [
      {
        simulationId: sim.id,
        ...(connection?.dependencies.some((d) => d.questionId === questionId)
          ? { paymentTiming: connection.combinedTiming }
          : {}),
        alternativeId: option.id,
        simulationType,
        questionId,
        requirementId,
        itemId,
        title: option.title,
        steps,
      },
    ];
  });
}
export type SharedWorkflow = ReturnType<typeof selectedWorkflows>[number];
