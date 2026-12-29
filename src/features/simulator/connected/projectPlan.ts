import type { Project, Simulation, Alternative } from "@/shared/contracts";
import { previewWorkflowImpact } from "@/shared/store";
import { validPath } from "../workflows/validate";
import { currentAlternative } from "@/shared/domain/workflowOptions";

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
  const current = currentAlternative(p, s)?.id;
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
import { plan } from "@/shared/domain/workflowPlan";
export { plan };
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
