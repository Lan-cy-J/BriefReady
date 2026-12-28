import type { Project, Simulation, Alternative } from "@/shared/contracts";
import { previewWorkflowImpact } from "@/shared/store";
import { validPath } from "../workflows/validate";

export function workflow(p: Project, s: Simulation) {
  if (!p.simulations.includes(s)) return;
  const requirement = p.requirements.find(
    (r) =>
      r.id === s.requirementId && r.applicability && r.status !== "excluded",
  );
  const question = p.questions.find(
    (q) =>
      q.id === s.questionId &&
      q.requirementId === requirement?.id &&
      q.status !== "inactive",
  );
  if (!requirement || !question) return;
  const options = s.alternatives.filter(
    (a) =>
      validPath(a) &&
      p.simulations.flatMap((x) => x.alternatives).filter((x) => x.id === a.id)
        .length === 1,
  );
  if (!options.length) return;
  const current = question.answer
    ? p.decisions.findLast((d) => d.questionId === question.id)?.alternativeId
    : undefined;
  return { simulation: s, requirement, question, options, current };
}
export type Workflow = NonNullable<ReturnType<typeof workflow>>;
export function partner(p: Project, w: Workflow) {
  const family = w.simulation.simulationType;
  if (family !== "booking" && family !== "payment") return;
  const candidates = p.simulations
    .filter(
      (s) =>
        s.simulationType === (family === "booking" ? "payment" : "booking"),
    )
    .map((s) => workflow(p, s))
    .filter((x): x is Workflow => !!x);
  // Multiple payment/booking contexts require an explicit shared relationship.
  if (candidates.length === 1) return candidates[0];
}
export function selectOption(w: Workflow, id?: string) {
  return (
    w.options.find((a) => a.id === id) ??
    w.options.find((a) => a.id === w.current) ??
    w.options[0]
  );
}
export function preview(p: Project, option: Alternative) {
  try {
    return previewWorkflowImpact(p, option);
  } catch {
    return undefined;
  }
}
export type Picked = { flow: Workflow; option: Alternative };
type ReplayPick = {
  flow: { simulation: Pick<Simulation, "simulationType" | "projectContext"> };
  option: {
    screens: Pick<Alternative["screens"][number], "componentType" | "props">[];
  };
};
// Follow the same forward jumps as the single-workflow renderer. Client
// snapshots already contain only reachable steps and have no screen props.
function reachable(pick: ReplayPick) {
  const screens = pick.option.screens;
  const path: typeof screens = [];
  for (let i = 0; i < screens.length;) {
    const current = screens[i];
    path.push(current);
    const target = current.props.nextId;
    if (target === undefined) i++;
    else {
      const next = screens.findIndex((s) => "id" in s && s.id === target);
      if (next <= i) return [];
      i = next;
    }
  }
  return path;
}
export function plan(picks: ReplayPick[], payFirst: boolean) {
  const booking = picks.find(
    (x) => x.flow.simulation.simulationType === "booking",
  );
  const payment = picks.find(
    (x) => x.flow.simulation.simulationType === "payment",
  );
  const bookingPath = booking && reachable(booking);
  const paymentPath = payment && reachable(payment);
  const approval = bookingPath?.find(
    (s) => s.componentType === "approval_pending",
  );
  const linkReview = paymentPath?.find(
    (s) => s.componentType === "approval_pending",
  );
  const checkout = paymentPath?.some(
    (s) => s.componentType === "payment_screen",
  );
  if (!booking && !payment) return;
  if (payment && !checkout && !linkReview) return;
  if (
    booking &&
    !approval &&
    !bookingPath?.some((s) => s.componentType === "confirmation")
  )
    return;
  const base = booking ?? payment!;
  const item =
    (bookingPath ?? paymentPath ?? [])
      .map((s) => s.props.session || s.props.item)
      .find(Boolean) ?? base.flow.simulation.projectContext;
  return {
    item,
    booking: !!booking,
    review: !!(approval || linkReview),
    reviewer: approval?.props.reviewer ?? linkReview?.props.reviewer ?? "Staff",
    pay: !!payment,
    canChooseTiming: !!(approval && checkout && !linkReview),
    before: !!(approval && checkout && !linkReview && payFirst),
    conflict: !!(booking && !approval && linkReview),
  };
}
export type Plan = NonNullable<ReturnType<typeof plan>>;
export function steps(p: Plan, rejected: boolean) {
  const list = ["request"];
  if (p.before) list.push("payment");
  if (p.review) list.push("review");
  if (p.review && rejected) {
    if (p.before) list.push("refund", "processing");
    return [...list, "cancelled"];
  }
  if (p.pay && !p.before) list.push("payment");
  return [...list, "confirmed"];
}
