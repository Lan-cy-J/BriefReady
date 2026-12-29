import {
  combinedSelection,
  project,
  type CombinedSelection,
  type Project,
} from "../contracts";
import { answer } from "./decisions";
import { latestConnection, reconcile } from "./dependencies";
import { followUp, normal } from "./followUp";
import { differences } from "./preview";
import { activeRequirement, includedDeliverables } from "./scope";
import { validPath } from "./validPath";
import { currentAlternative } from "./workflowOptions";
import { plan } from "./workflowPlan";

const effects = {
  before: {
    timing: "Before staff approval",
    output:
      "Track payments on pending bookings and show refund status after rejection",
    question:
      "For rejected paid bookings, does the standard refund policy apply or are there exceptions, and who authorizes any refund?",
    consequence:
      "Staff may reject a paid booking. Refund responsibility and terms remain open until clarified.",
  },
  after: {
    timing: "After staff approval",
    output:
      "Notify customers of approval, request payment and track unpaid bookings",
    question:
      "How long can an approved booking stay unpaid, and what happens next?",
    consequence:
      "Rejection leaves the customer uncharged. An accepted booking may still be unpaid.",
  },
  instant: {
    timing: "At instant confirmation",
    output:
      "Check availability and payment together before confirming a booking",
    question: "What happens to the reserved place if checkout fails?",
    consequence:
      "Failed payments must leave the booking unconfirmed. Clarify when to release availability.",
  },
};

export function savedConnection(p: Project) {
  const r = latestConnection(p);
  return r &&
    activeRequirement(r) &&
    r.dependencies.every((dep) =>
      p.simulations.some(
        (s) =>
          s.questionId === dep.questionId &&
          currentAlternative(p, s)?.id === dep.alternativeId,
      ),
    )
    ? r
    : undefined;
}

function resolve(p: Project, input: CombinedSelection) {
  const parsed = combinedSelection.safeParse(input);
  if (!parsed.success)
    throw Error(
      "Choose one booking, one payment workflow and a supported timing.",
    );
  const { projectId, baseRevision, selections, paymentTiming } = parsed.data;
  if (p.id !== projectId || p.revision !== baseRevision)
    throw Error("Draft changed. Reopen the workflows and review again.");
  const picks = selections.map((ref) => {
    const simulation = p.simulations.find(
      (s) =>
        s.id === ref.simulationId &&
        s.questionId === ref.questionId &&
        s.requirementId === ref.requirementId,
    );
    const option = simulation?.alternatives.find(
      (a) => a.id === ref.alternativeId,
    );
    const q = p.questions.find(
      (q) => q.id === ref.questionId && q.requirementId === ref.requirementId,
    );
    const r = p.requirements.find((r) => r.id === ref.requirementId);
    if (
      !simulation ||
      !option ||
      !validPath(option) ||
      !q ||
      q.status === "inactive" ||
      !r ||
      !activeRequirement(r) ||
      !r.linkedQuestionIds.includes(q.id)
    )
      throw Error("Workflow unavailable. Reopen an active question.");
    return { flow: { simulation }, option };
  });
  const booking = picks.find(
    (x) => x.flow.simulation.simulationType === "booking",
  );
  const payment = picks.find(
    (x) => x.flow.simulation.simulationType === "payment",
  );
  const route = plan(picks, paymentTiming === "before");
  if (
    !booking ||
    !payment ||
    booking.flow.simulation.requirementId ===
      payment.flow.simulation.requirementId ||
    !route ||
    route.conflict ||
    (route.before ? "before" : route.review ? "after" : "instant") !==
      paymentTiming
  )
    throw Error(
      "Incompatible workflows or timing. Check the approval and payment steps.",
    );
  return [booking, payment];
}

// The connection is itself an approved scope item. Its children are conditional
// on both workflow decisions and the latest explicit timing approval.
export function applyCombinedWorkflow(
  p: Project,
  input: CombinedSelection,
  stamp = p.updatedAt,
) {
  const next = structuredClone(p);
  const picks = resolve(next, input);
  const timing = input.paymentTiming;
  const effect = effects[timing];
  const dependencies = picks.map(({ flow, option }) => ({
    questionId: flow.simulation.questionId,
    alternativeId: option.id,
  }));
  const previous = latestConnection(next);
  let connection = next.requirements.find(
    (r) =>
      r.combinedTiming === timing &&
      JSON.stringify(r.dependencies) === JSON.stringify(dependencies),
  );
  if (connection?.status === "excluded")
    throw Error("Restore the excluded payment timing before approval.");
  if (connection && savedConnection(next) === connection) return next;
  next.revision++;
  next.updatedAt = stamp;
  const revisionId = "combined-" + next.revision;
  for (const {
    flow: { simulation: s },
    option,
  } of picks) {
    if (currentAlternative(next, s) === option) continue;
    if (
      answer(next, s.questionId, option.proposedDecision, option, undefined, {
        decisionId: revisionId + "-" + s.simulationType,
      }) !== undefined
    )
      throw Error("Cannot apply this workflow. Review the selected choices.");
  }
  reconcile(next);
  if (!connection) {
    const key = "connected-" + next.revision;
    connection = {
      id: key,
      title: "Booking payment timing",
      description: effect.timing,
      category: "Workflow",
      combinedTiming: timing,
      origin: "simulation",
      status: "approved",
      priority: "important",
      weight: 2,
      evidence: [],
      linkedQuestionIds: [],
      dependencies,
      applicability: true,
      createdAt: stamp,
      updatedAt: stamp,
    };
    next.requirements.push(connection);
    const { question, requirement } = followUp(
      key,
      "Booking payment handling",
      effect.question,
      effect.consequence,
      "critical",
      stamp,
    );
    requirement.capabilityId = key;
    requirement.generatedFollowUp = true;
    next.requirements.push(requirement);
    next.questions.push(question);
    if (
      !includedDeliverables(next).some(
        (d) => normal(d.title) === normal(effect.output),
      )
    )
      next.deliverables.push({
        id: "D-" + key,
        title: effect.output,
        description: "",
        origin: "simulation",
        relatedRequirementIds: [key],
        includedInScope: true,
        editable: true,
        checked: false,
      });
  }
  const last = next.decisions.findLast(
    (d) => d.requirementId === previous?.id && d.source === "simulation",
  );
  next.decisions.push({
    id: revisionId,
    requirementId: connection.id,
    selectedValue: effect.timing,
    previousValue: last?.selectedValue ?? "",
    source: "simulation",
    timestamp: stamp,
    revision: next.revision,
    supersedes: last?.id,
    affectedRequirementIds: [
      ...picks.map((x) => x.flow.simulation.requirementId),
      connection.id,
      ...next.requirements
        .filter((r) => r.capabilityId === connection.id)
        .map((r) => r.id),
    ],
  });
  reconcile(next);
  if (savedConnection(next) !== connection)
    throw Error(
      "These workflows deactivate each other. Review the dependencies.",
    );
  return project.parse(next);
}

export function previewCombinedWorkflowImpact(
  p: Project,
  input: CombinedSelection,
) {
  const next = applyCombinedWorkflow(p, input);
  const effect = effects[input.paymentTiming];
  const delta = differences(structuredClone(p), next);
  const picks = resolve(p, input);
  return {
    ...delta,
    unchanged: next.revision === p.revision,
    timing: effect.timing,
    interactionEffects: [effect.output, effect.consequence],
    affectedDependencies: [
      ...new Set(picks.flatMap((x) => x.option.scopeImpact.dependencies)),
    ],
  };
}
