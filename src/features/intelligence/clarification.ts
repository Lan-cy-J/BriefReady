import { withoutReferences } from "./references";
import { daysUntilDate, relativeEstimate } from "./timing";
import { AnalysisError } from "./errors";
import { z } from "zod";
import {
  priority,
  resolutionStatus,
  clarificationResult,
  type ClarificationInput,
  type ClarificationResult,
} from "@/shared/contracts";
import { tentativeStatus } from "@/shared/domain/resolution";
import { followUp, normal } from "@/shared/domain/followUp";

const text = z.string().refine((v) => !!v.trim() && v.length <= 500);
const interpretation = z.strictObject({
  interpretation: text,
  status: resolutionStatus,
  assumptions: z.array(text),
  deliverables: z.array(text),
  followUps: z.array(
    z.strictObject({ title: text, question: text, why: text, priority }),
  ),
  conflicts: z.array(
    z.strictObject({
      earlier: z.number(),
      quote: text,
      answerQuote: text,
      reason: text,
      question: text,
    }),
  ),
  risks: z.array(
    z.strictObject({
      title: text,
      impact: text,
      action: text,
      severity: z.enum(["low", "medium", "high", "critical"]),
    }),
  ),
});
export const clarificationFormat = {
  type: "json_schema",
  json_schema: {
    name: "interpretation",
    strict: true,
    schema: z.toJSONSchema(interpretation, { target: "draft-7" }),
  },
} as const;

function empty(value: string): z.infer<typeof interpretation> {
  return {
    interpretation: value.slice(0, 500),
    status: "resolved",
    assumptions: [],
    deliverables: [],
    followUps: [],
    conflicts: [],
    risks: [],
  };
}
export function knownAnswer(input: ClarificationInput) {
  const q = input.context?.relevantQuestions.find(
    (q) => q.id === input.questionId,
  );
  if (q?.suggestedAnswers.some((o) => o.label === input.answer))
    return buildClarification(input, empty(input.answer));
}
export function mockProposal(input: ClarificationInput) {
  const data = empty(input.answer);
  if (/upi/i.test(input.answer))
    data.followUps.push({
      title: "Payment verification",
      question: "How will you verify the UPI payment?",
      why: "Orders need a payment status.",
      priority: "critical",
    });
  if (/receptionist/i.test(input.answer))
    data.followUps.push({
      title: "Editable content",
      question: "What should the receptionist be able to change?",
      why: "Defines the editing controls.",
      priority: "important",
    });
  return buildClarification(input, data);
}

export function buildClarification(
  input: ClarificationInput,
  raw: unknown,
): ClarificationResult {
  const { context: c, questionId, requirementId, answer } = input;
  if (!c) throw Error("Context required");
  const data = interpretation.parse(raw);
  data.interpretation = withoutReferences(data.interpretation);
  data.assumptions = data.assumptions.map(withoutReferences);
  data.deliverables = data.deliverables.map(withoutReferences);
  for (const f of data.followUps) {
    f.title = withoutReferences(f.title);
    f.question = withoutReferences(f.question);
    f.why = withoutReferences(f.why);
  }
  for (const risk of data.risks) {
    risk.title = withoutReferences(risk.title);
    risk.action = withoutReferences(risk.action);
    risk.impact = withoutReferences(risk.impact);
  }
  if (Object.values(data).some((x) => Array.isArray(x) && x.length > 3))
    throw Error("Too many proposals");
  const proposalId = crypto.randomUUID(),
    stamp = new Date().toISOString();
  const current = c.relevantDecisions.findLast(
    (d) => d.questionId === questionId,
  );
  const earlier = (index: number) => {
    const r = c.relevantRequirements[index - 1];
    if (!r || !Number.isInteger(index)) throw Error("Unknown requirement");
    return (
      c.relevantDecisions.findLast((d) => d.requirementId === r.id)
        ?.selectedValue ??
      r.exclusionReason ??
      r.evidence[0]?.quote ??
      r.description
    );
  };
  // Defend explicit exclusions even when a model misses them.
  c.relevantRequirements.forEach((r, i) => {
    const prior = earlier(i + 1);
    const payment =
      /no (?:online )?payments?|without online payments/i.test(prior) &&
      /\b(integrate|add|enable|require)\b.*\b(payment gateway|online payments?)\b/i.test(
        answer,
      ) &&
      !/(don't|not |never |no )/i.test(answer);
    const login =
      /without (?:creating )?(?:an )?accounts?|guest checkout/i.test(prior) &&
      /(every|all|must|required).*(log in|sign in|login)/i.test(answer) &&
      !/(not |without )/i.test(answer);
    if ((payment || login) && !data.conflicts.some((x) => x.earlier === i + 1))
      data.conflicts.push({
        earlier: i + 1,
        quote: prior,
        answerQuote: answer,
        reason: "This changes an explicit client constraint.",
        question: payment
          ? "Keep payments excluded or allow online payment?"
          : "Keep guest ordering or require sign-in?",
      });
  });
  const contradictions = data.conflicts.map((x) => {
    const row = c.relevantRequirements[x.earlier - 1];
    const prior =
      row?.status === "approved"
        ? c.relevantDecisions.findLast((d) => d.requirementId === row.id)
            ?.selectedValue
        : row?.status === "excluded"
          ? row.exclusionReason
          : row?.evidence.find((e) => e.quote.includes(x.quote))?.quote;
    if (
      !Number.isInteger(x.earlier) ||
      !prior ||
      !prior.includes(x.quote) ||
      !answer.includes(x.answerQuote) ||
      row.status === "missing"
    )
      throw new AnalysisError("evidence");
    return {
      requirementId: c.relevantRequirements[x.earlier - 1].id,
      earlier: prior,
      conflicting: answer,
      reason: withoutReferences(x.reason),
      question: withoutReferences(x.question),
    };
  });
  const timing = /\b(date|deadline|launch|delivery|timeline|when|due)\b/i;
  const days = timing.test(c.questionText + " " + c.requirement.title)
    ? daysUntilDate(answer)
    : undefined;
  // A bare urgency phrase sets no calendar bound. Validate both spans above
  // before discarding a model's invented conflict with that phrase alone.
  const urgencyOnly =
    !current &&
    c.requirement.status === "unclear" &&
    c.requirement.evidence.length === 1 &&
    /^(?:(?:i|we) (?:need|want) (?:it|this) )?(?:pretty soon|soon|asap|quickly|urgent|as soon as possible)[.!]?$/i.test(
      c.requirement.evidence[0].quote.trim(),
    );
  if (
    days !== undefined &&
    urgencyOnly &&
    contradictions.length &&
    contradictions.every((x) => x.requirementId === requirementId) &&
    !/\b(maybe|possibly|if|or|unsure|probably|could|might|not|unless)\b/i.test(
      answer,
    )
  ) {
    contradictions.length = 0;
    data.status = "resolved";
    data.risks = [];
    data.assumptions = [];
  }
  let status = data.status;
  const tentative = tentativeStatus(
    answer,
    c.relevantQuestions.find((q) => q.id === questionId)?.suggestedAnswers,
  );
  if (tentative && (status === "resolved" || tentative === "unresolved"))
    status = tentative;
  if (contradictions.length) status = "contradictory";
  if (status === "contradictory" && !contradictions.length)
    throw Error("Missing conflict");
  const resolved = status === "resolved";
  if (
    resolved &&
    /\bupi\b/i.test(answer) &&
    !/gateway|provider|automated|integration/i.test(
      answer + " " + c.originalRequest,
    )
  ) {
    const assumesProvider = /gateway|provider|bank|stripe|razorpay/i;
    data.followUps = data.followUps.filter(
      (x) => !assumesProvider.test(x.title + " " + x.question + " " + x.why),
    );
    data.deliverables = data.deliverables.filter(
      (t) => !assumesProvider.test(t),
    );
    if (
      !data.followUps.some((x) =>
        /verif|confirm.*paid|match.*payment/i.test(x.question),
      ) &&
      !/verif|mark.*paid/i.test(answer)
    ) {
      data.followUps.unshift({
        title: "Payment verification",
        question: "How will you verify payment and mark the order as paid?",
        priority: "critical",
        why: "The payment method alone does not define how to check receipt.",
      });
      data.followUps.length = Math.min(3, data.followUps.length);
    }
  }
  const gateway = /gateway|payment provider|stripe|razorpay/i;
  const supported = gateway.test(
    [
      answer,
      ...c.relevantDecisions.map((d) => d.selectedValue),
      ...c.relevantRequirements
        .filter((r) => r.status === "confirmed")
        .map((r) => r.title),
    ].join(" "),
  );
  data.followUps = data.followUps.filter((f) => {
    const label = f.title + " " + f.question;
    return (
      !(days !== undefined && timing.test(label)) &&
      (supported || !gateway.test(label + " " + f.why)) &&
      !/\b(?:optional|nice to have|if desired)\b/i.test(label + " " + f.why) &&
      !c.relevantRequirements.some((r) => normal(r.title) === normal(f.title))
    );
  });
  if (!supported)
    data.deliverables = data.deliverables.filter((t) => !gateway.test(t));
  data.risks = data.risks.filter(
    (r) => !relativeEstimate.test([r.title, r.impact, r.action].join(" ")),
  );
  if (relativeEstimate.test(data.interpretation)) data.interpretation = answer;
  if (days !== undefined && days < 0 && resolved)
    data.assumptions = [
      "The supplied date has passed. Check the intended year before approval.",
      ...data.assumptions,
    ].slice(0, 3);
  if (days !== undefined && resolved) {
    data.interpretation = answer;
    data.assumptions = data.assumptions.filter(
      (t) =>
        !relativeEstimate.test(t) &&
        !/\b(horizon|acceptable|far|soon|quick|urgency)\b/i.test(t),
    );
    if (
      /\b(soon|asap|quickly|urgent)\b/i.test(
        c.requirement.evidence.map((e) => e.quote).join(" "),
      )
    ) {
      data.risks = data.risks.filter(
        (r) =>
          !/deadline|schedule|timing|launch|timeline|expectation|horizon|future/i.test(
            r.title + " " + r.impact,
          ),
      );
      data.risks.push({
        title: "Delivery expectations",
        severity: "medium",
        impact: "The original request expressed urgency.",
        action:
          "Check that the proposed date meets the client’s expectations before approval.",
      });
    }
    data.deliverables = data.deliverables.filter(
      (t) => !/(communicate|schedule|timeline|milestone|deadline)/i.test(t),
    );
  }
  const seen = new Set(c.relevantQuestions.map((q) => normal(q.question)));
  const old = c.relevantRequirements.filter(
    (r) => current && r.parentDecisionId === current.id,
  );
  const children =
    resolved && !c.requirement.parentDecisionId
      ? data.followUps.flatMap((f, i) => {
          const key = normal(f.question);
          if (seen.has(key)) return [];
          seen.add(key);
          return [
            followUp(
              proposalId + "-" + i,
              f.title,
              f.question,
              f.why,
              f.priority,
              stamp,
            ),
          ];
        })
      : [];
  const relatedRequirementIds = [
    requirementId,
    ...children.map((x) => x.requirement.id),
  ];
  return clarificationResult.parse({
    questionId,
    requirementId,
    answer,
    proposal: {
      projectId: c.projectId,
      baseRevision: c.revision,
      proposalId,
      interpretation: data.interpretation,
      resolutionStatus: status,
      affectedRequirementIds: [
        ...new Set([
          ...relatedRequirementIds,
          ...old.map((r) => r.id),
          ...contradictions.map((x) => x.requirementId),
        ]),
      ],
      proposedUpdates: resolved ? [{ requirementId, value: answer }] : [],
      assumptions: data.assumptions,
      contradictions,
    },
    deactivate: resolved ? old.flatMap((r) => r.linkedQuestionIds) : [],
    newQuestions: children.map((x) => x.question),
    proposals: children.map((x) => x.requirement),
    proposedDeliverables: resolved
      ? [...new Set(data.deliverables)].map((title, i) => ({
          id: "D-" + proposalId + i,
          title,
          description: "Proposed from clarification",
          relatedRequirementIds: [requirementId],
          origin: "system_proposal",
          includedInScope: false,
          checked: false,
          editable: true,
        }))
      : [],
    risks: data.risks.map((x, i) => ({
      id: "K-" + proposalId + i,
      title: x.title,
      category: "scope",
      description: x.impact,
      severity: x.severity,
      evidence: c.requirement.evidence,
      relatedRequirementIds,
      potentialImpact: x.impact,
      recommendedAction: x.action,
      status: "open",
    })),
  });
}
