import { locate, project, weights, type Project } from "@/shared/contracts";
import { extraction } from "./extraction";
import { comparison } from "./comparison";

function check(valid: unknown, reason: string): asserts valid {
  if (!valid) throw new Error(reason);
}
export function buildProject(originalRequest: string, raw: unknown): Project {
  const data = extraction.parse(raw);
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
    check(
      missing
        ? quote === null && occurrence === 0
        : quote !== null && Number.isSafeInteger(occurrence) && occurrence > 0,
      "Invalid evidence",
    );
    const evidence =
      quote === null ? [] : [locate(originalRequest, quote, occurrence - 1)];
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
      if (row.deliverable)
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
      const sim = comparison(p, question.simulation, id, qid, question.text);
      if (sim) p.simulations.push(sim);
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
        simulatorType: sim?.simulationType,
      });
    }
  });
  p.questions.sort((a, b) => weights[b.priority] - weights[a.priority]);
  data.requirements.forEach(({ question }, i) => {
    if (!question?.risk) return;
    const { related, impact, action, ...fields } = question.risk;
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
  return project.parse(p);
}
