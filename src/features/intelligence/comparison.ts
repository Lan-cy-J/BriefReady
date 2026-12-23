import { answerOptions } from "@/shared/domain/workflowOptions";
import { includedDeliverables } from "@/shared/domain/scope";
import {
  simulation,
  type Project,
  type Simulation,
  type ClarificationQuestion,
} from "@/shared/contracts";
import { templates, labelScreens } from "./templates";
import { followUp, normal } from "@/shared/domain/followUp";

type Family = Simulation["simulationType"];
const signals: Record<Family, RegExp> = {
  payment: /pay|checkout|upi|gateway/i,
  booking: /book|reserv|appointment|slot/i,
  authentication:
    /account|register|registration|join|login|log in|sign[ -]?up|sign in|invitation/i,
  enquiry: /enquir|inquir|contact|message|send|submi/i,
  content_management:
    /publish|edit|update|content|portfolio|article|blog|manage/i,
};

export function attachComparison(
  p: Project,
  q: ClarificationQuestion,
  type: Family,
) {
  const source = p.originalRequest;
  if (
    !["website", "ecommerce", "mobile_app", "booking", "saas"].includes(
      p.projectType,
    ) ||
    !signals[type].test(source) ||
    !signals[type].test(
      q.question +
        " " +
        p.requirements.find((r) => r.id === q.requirementId)?.title,
    ) ||
    p.simulations.some((s) => s.simulationType === type) ||
    p.requirements.some(
      (r) =>
        r.status === "excluded" &&
        signals[type].test(r.title + " " + r.exclusionReason),
    ) ||
    (type === "payment" && /\bno (?:online )?payments?\b/i.test(source))
  )
    return;
  const choices = templates(type, p);
  const children: ReturnType<typeof followUp>[] = [];
  for (const { option: a, follow } of choices) {
    a.id = q.id + "-" + a.id;
    labelScreens(a, p, type);
    const impact = a.scopeImpact;
    impact.affected = [q.question];
    impact.additionalDeliverables = impact.additionalDeliverables.filter(
      (t) =>
        !includedDeliverables(p).some((d) => normal(d.title) === normal(t)),
    );
    for (const [title, text] of follow) {
      if (
        p.questions.some((x) => normal(x.question) === normal(text)) ||
        p.requirements.some((r) => normal(r.title) === normal(title))
      )
        continue;
      const child = followUp(
        q.id.replace(/^Q-/, "") + "." + (children.length + 1),
        title,
        text,
        impact.potentialRisks[0],
        "important",
        p.createdAt,
      );
      const deps = [{ questionId: q.id, alternativeId: a.id }];
      child.requirement.dependencies = deps;
      child.requirement.applicability = false;
      child.question.dependencies = deps;
      child.question.status = "inactive";
      children.push(child);
      impact.introduced.push(title);
      impact.newQuestions.push(text);
      a.proposedStateChanges.activateQuestionIds.push(child.question.id);
    }
  }
  const alternatives = choices.map((c) => c.option);
  const parsed = simulation.safeParse({
    id: "S-" + q.id.replace(/^Q-/, ""),
    requirementId: q.requirementId,
    questionId: q.id,
    simulationType: type,
    title: q.question,
    description:
      "Illustrative examples only. Review the proposed changes before approval.",
    projectContext: "Example: " + p.title.slice(0, 180),
    alternatives,
  });
  if (
    !parsed.success ||
    alternatives.some(
      (a) =>
        new Set(a.screens.map((s) => s.id)).size !== a.screens.length ||
        a.screens.at(-1)?.availableActions[0] !== "Restart" ||
        a.screens.some(
          (s) =>
            s.availableActions.length !== 1 ||
            !s.availableActions[0].trim() ||
            Object.values(s.props).some((v) => !v.trim() || v.length > 200),
        ),
    )
  )
    return;
  q.simulatorType = type;
  p.simulations.push(parsed.data);
  q.suggestedAnswers = answerOptions(p, q);
  for (const child of children) {
    p.requirements.push(child.requirement);
    p.questions.push(child.question);
  }
}
