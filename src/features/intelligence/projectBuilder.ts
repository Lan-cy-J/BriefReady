import { AnalysisError } from "./errors";
import { locate, project, weights, type Project } from "@/shared/contracts";
import { extraction, type Extraction } from "./extraction";
import { syncObjective } from "@/shared/domain/scope";
import { relativeEstimate } from "./timing";
import { validateMeaning } from "./meaning";
import { attachComparison } from "./comparison";

function check(valid: unknown, reason: string): asserts valid {
  if (!valid) throw new Error(reason);
}
export function buildProject(originalRequest: string, raw: unknown): Project {
  const data = extraction.parse(raw);
  protectConstraints(originalRequest, data);
  validateMeaning(data, originalRequest);
  const stamp = new Date().toISOString();
  const p: Project = {
    id: crypto.randomUUID(),
    title: data.title,
    projectType: data.category,
    originalRequest,
    objective: data.objective,
    analysisMode: "live",
    revision: 1,
    createdAt: stamp,
    updatedAt: stamp,
    requirements: [],
    questions: [],
    risks: [],
    decisions: [],
    simulations: [],
    deliverables: [],
    acceptanceCriteria: "",
  };
  check(data.requirements.length, "No requirements");
  const seen = new Set<string>();
  data.requirements.forEach((row, i) => {
    const {
      title,
      description,
      category,
      status: classification,
      priority,
      quote,
      occurrence,
      question,
    } = row;
    const n = String(i + 1).padStart(2, "0"),
      id = "R-" + n,
      qid = "Q-" + n;
    const missing = classification === "open" && quote === null;
    const status =
      classification === "open"
        ? missing
          ? "missing"
          : "unclear"
        : classification;
    let evidence;
    try {
      check(
        missing
          ? occurrence === 0
          : quote !== null &&
              Number.isSafeInteger(occurrence) &&
              occurrence > 0,
        "Invalid evidence",
      );
      evidence =
        quote === null ? [] : [locate(originalRequest, quote, occurrence - 1)];
    } catch {
      throw new AnalysisError("evidence");
    }
    check(
      Boolean(question) === (missing || status === "unclear"),
      "Invalid question relationship",
    );
    p.requirements.push({
      id,
      title,
      description,
      category,
      status,
      priority,
      weight: weights[priority],
      ...(row.capability
        ? { capabilityId: "R-" + String(row.capability).padStart(2, "0") }
        : {}),
      evidence,
      origin: missing ? "system_proposal" : "client_request",
      applicability: true,
      ...(status === "excluded" ? { exclusionReason: quote ?? undefined } : {}),
      createdAt: stamp,
      updatedAt: stamp,
      dependencies: [],
      linkedQuestionIds: question ? [qid] : [],
    });
    if (status === "confirmed") {
      if (category === "acceptance")
        p.acceptanceCriteria = [p.acceptanceCriteria, quote]
          .filter(Boolean)
          .join("\n");
      if (
        row.deliverable ||
        category === "capability" ||
        data.requirements.some((x) => x.capability === i + 1)
      )
        p.deliverables.push({
          id: "D-" + n,
          title,
          description,
          origin: "client_request",
          relatedRequirementIds: [id],
          includedInScope: true,
          editable: true,
          checked: false,
        });
    }
    if (question) {
      const key = question.text.trim().toLowerCase();
      check(!seen.has(key), "Duplicate question");
      seen.add(key);
      p.questions.push({
        id: qid,
        requirementId: id,
        question: question.text,
        rationale: question.why,
        priority,
        suggestedAnswers: [...new Set(question.options)].map((label, j) => ({
          id: qid + "-" + j,
          label,
          description: "",
        })),
        allowCustomAnswer: true,
        status: "pending",
        dependencies: [],
        createdAt: stamp,
      });
    }
  });
  p.questions.sort((a, b) => weights[b.priority] - weights[a.priority]);
  data.requirements.forEach(({ question }, i) => {
    if (!question?.risk) return;
    const { related, impact, action, ...fields } = question.risk;
    if (
      relativeEstimate.test(
        [fields.title, fields.description, impact, action].join(" "),
      )
    )
      return;
    const rows = [...new Set([i + 1, ...related])].map((index) => {
      const row = p.requirements[index - 1];
      check(Number.isInteger(index) && row, "Unknown risk reference");
      return row;
    });
    p.risks.push({
      ...fields,
      id: "K-" + String(i + 1).padStart(2, "0"),
      status: "open",
      relatedRequirementIds: rows.map((r) => r.id),
      evidence: rows.flatMap((r) => r.evidence),
      potentialImpact: impact,
      recommendedAction: action,
    });
  });
  data.requirements.forEach(({ question }, index) => {
    const type = question?.simulation;
    const q = p.questions.find(
      (x) => x.requirementId === p.requirements[index].id,
    );
    if (type && q && data.requirements[index].category !== "contradiction")
      attachComparison(p, q, type);
  });
  syncObjective(p);
  return project.parse(p);
}

function protectConstraints(source: string, data: Extraction) {
  if (
    ["branding", "design"].includes(data.category) &&
    /\b(logo|templates?|business cards?)\b/i.test(source) &&
    !data.requirements.some((r) => r.question) &&
    !/(format|svg|png|pdf|jpeg|jpg|psd|eps|figma|vector|canva|editable|print.ready)/i.test(
      source,
    )
  ) {
    data.requirements.push({
      title: "Final file formats",
      description: "Delivery formats have not been specified.",
      category: "delivery",
      status: "open",
      quote: null,
      occurrence: 0,
      priority: "important",
      deliverable: false,
      question: {
        text: "Which file formats do you need for each design?",
        why: "The final files depend on where the designs will be used.",
        options: [],
        simulation: null,
        risk: null,
      },
    });
  }
  const addExclusion = (quote: string, title: string) => {
    if (
      !data.requirements.some(
        (r) =>
          r.status === "excluded" &&
          r.quote?.toLowerCase().includes(quote.toLowerCase()),
      )
    )
      data.requirements.push({
        title,
        description: quote,
        quote,
        occurrence: 1,
        category: "constraint",
        priority: "critical",
        status: "excluded",
        question: null,
        deliverable: false,
      });
  };
  const delivery = source.match(/(?:^|[.!?]\s+)\s*(no delivery)(?=[.!?]|$)/i);
  if (delivery) addExclusion(delivery[1], "No delivery");
  const noPayment = source.match(/\bno online payments?\b(?=[.!?]|$)/i);
  const required = source.match(
    /\b(?:customers? must pay online|online payments? (?:are|is) required)\b/i,
  );
  if (noPayment && !required) addExclusion(noPayment[0], "No online payments");
  if (noPayment && required) {
    const related = data.requirements.filter((r) =>
      /payment|pay online/i.test(r.title + " " + r.quote),
    );
    const first = related[0];
    const conflict: Extraction["requirements"][number] = {
      title: "Conflicting online payment instructions",
      category: "contradiction",
      status: "open",
      quote: source,
      occurrence: 1,
      description: "Online payment is both excluded and required.",
      priority: "critical",
      deliverable: false,
      question: {
        text: "Should online payment be required or excluded?",
        why: "The two payment instructions conflict.",
        options: [],
        simulation: null,
        risk: {
          title: "Conflicting payment scope",
          category: "scope",
          severity: "high",
          description: "Payment instructions disagree.",
          impact: "Checkout scope is undecided.",
          action: "Confirm which instruction applies.",
          related: [],
        },
      },
    };
    if (first) {
      const keep = data.requirements.filter(
        (r) => !related.includes(r) || r === first,
      );
      // Remap risk links when collapsing the two sides of the conflict.
      for (const row of keep)
        if (row.question?.risk)
          row.question.risk.related = row.question.risk.related.map((i) => {
            const old = data.requirements[i - 1];
            check(Number.isInteger(i) && old, "Unknown risk reference");
            return keep.indexOf(related.includes(old) ? first : old) + 1;
          });
      Object.assign(first, conflict);
      data.requirements = keep;
    } else data.requirements.push(conflict);
  }
  const tentative = source.match(
    /\b(?:maybe|possibly) (?:upi|online payments?)\b[^.!?]*/i,
  )?.[0];
  if (tentative && !/\bpay online\b/i.test(source)) {
    const r = data.requirements.find(
      (r) =>
        r.question?.simulation === "payment" ||
        /\bupi\b/i.test(r.title + " " + r.quote),
    );
    if (r && r.status !== "excluded") {
      r.status = "open";
      r.title = "Optional online payment";
      r.description = "Payment has been suggested but is undecided.";
      r.quote = tentative;
      r.occurrence = 1;
      r.deliverable = false;
      r.question = {
        simulation: null,
        text: "Should online payment be included at all?",
        why: "This determines whether a payment workflow is needed.",
        options: ["Include online payment", "Leave it out"],
        risk: null,
      };
    }
  }
  const pickup = source.match(
    /\b(?:students|customers|users) (?:should|must|can) order [^.!?]*?and (?:collect|pick up) [^.!?]+/i,
  )?.[0];
  if (
    pickup &&
    !data.requirements.some((r) =>
      /collect|pick[ -]?up/i.test(r.title + " " + r.description),
    )
  ) {
    data.requirements.push({
      title: "Order collection",
      description: pickup,
      status: "confirmed",
      category: "fulfilment",
      priority: "critical",
      quote: pickup,
      occurrence: 1,
      question: null,
      deliverable: false,
    });
  }
}
