import { project } from "../contracts";
import { bakery } from "./bakery";
import { fitness } from "./fitness";
export function paired() {
  const p = structuredClone(bakery);
  p.analysisMode = "live";
  p.title = "Workshop studio";
  const b = structuredClone(fitness.simulations[0]);
  const q = structuredClone(
    fitness.questions.find((q) => q.id === b.questionId)!,
  );
  const r = structuredClone(
    fitness.requirements.find((r) => r.id === b.requirementId)!,
  );
  b.id = "S-20";
  b.requirementId = r.id = q.requirementId = "R-20";
  b.questionId = q.id = "Q-20";
  r.linkedQuestionIds = [q.id];
  b.projectContext = "Workshop session";
  p.simulations.push(b);
  p.questions.push(q);
  p.requirements.push(r);
  return project.parse(p);
}
