import { project, type Project } from "../contracts";
import {
  proposalChange,
  rows,
  type Baseline,
  type ChangeSet,
} from "../contracts/scopeChange";
import { answer } from "./decisions";
import { reconcile } from "./dependencies";
import { differences } from "./preview";
import { currentScope, includedDeliverables } from "./scope";
export type Agreement = { brief: Baseline; at: string; id: string };
export function revise(p: Project, input: ChangeSet, a: Agreement) {
  const s = proposalChange.parse(input);
  if (
    s.finished ||
    s.projectId !== p.id ||
    s.revision !== p.revision ||
    s.share !== a.id ||
    s.agreed !== a.at ||
    s.baseline !== a.brief.revision ||
    p.scopeReviews?.some((x) => x.id === s.id && x.finished)
  )
    throw Error("Review expired. Analyse again.");
  const d = structuredClone(p),
    stamp = new Date().toISOString();
  const selected = s.changes.filter(
    (c) => c.choice === "accepted" && c.kind !== "no_change",
  );
  if (selected.length) {
    d.revision++;
    d.updatedAt = stamp;
  }
  const workflowRisks = new Set<string>();
  const used = new Set<string>(),
    dependencies = new Set<string>(),
    targets: string[] = [];
  const active = includedDeliverables(d);
  for (const c of selected) {
    const old = rows(a.brief).find((x) => x.id === c.target);
    if (
      !s.message.includes(c.quote) ||
      (c.kind === "addition" ? !!c.target : !old || old.text !== c.before)
    )
      throw Error("Invalid evidence or baseline reference.");
    const key = c.target || c.value.trim().toLowerCase();
    if (used.has(key)) throw Error("Choose one change per item.");
    used.add(key);
    if (c.kind === "addition" && c.workflow)
      throw Error("Invalid workflow association.");
    const remove = c.kind === "removal";
    if (c.target === "criteria") {
      d.acceptanceCriteria = remove ? "" : c.value;
      continue;
    }
    if (c.target === "objective") {
      d.objective = remove ? "" : c.value;
      d.reviewedScope = "";
      continue;
    }
    if (c.target.startsWith("d/")) {
      const matches = active.filter(
        (x) => x.title === c.before && (!c.mapped || x.id === c.mapped),
      );
      if (
        matches.length !== 1 ||
        (!c.mapped &&
          a.brief.deliverables.filter((x) => x === c.before).length !== 1) ||
        matches[0].alternativeId ||
        matches[0].parentDecisionId
      )
        throw Error(
          "Ambiguous or dependent deliverable. Resolve its requirement first.",
        );
      if (used.has(matches[0].id))
        throw Error("Choose one change per deliverable.");
      used.add(matches[0].id);
      if (remove) matches[0].includedInScope = false;
      else matches[0].title = c.value;
      continue;
    }
    const id = c.target.slice(2);
    const q = c.target.startsWith("q/")
      ? d.questions.find((x) => x.id === id)
      : undefined;
    let r = d.requirements.find((x) => x.id === (q?.requirementId ?? id));
    if (c.kind === "addition") {
      if (
        d.requirements.some(
          (x) => x.title.toLowerCase() === c.title.toLowerCase(),
        )
      )
        throw Error("This requirement already exists.");
      r = {
        id: crypto.randomUUID(),
        title: c.title,
        description: c.value,
        category: "Scope change",
        status: "approved",
        origin: "reviewer",
        priority: "important",
        weight: 2,
        createdAt: stamp,
        updatedAt: stamp,
        linkedQuestionIds: [],
        dependencies: [],
        applicability: true,
        evidence: [],
      };
      d.requirements.push(r);
      d.deliverables.push({
        id: crypto.randomUUID(),
        title: c.title,
        description: c.value,
        origin: "reviewer",
        includedInScope: true,
        editable: true,
        checked: false,
        relatedRequirementIds: [r.id],
      });
    }
    if (
      !r ||
      !r.applicability ||
      targets.includes(r.id) ||
      (c.target.startsWith("q/") && !q)
    )
      throw Error(
        "Missing or conflicting requirement. Reconcile the draft first.",
      );
    targets.push(r.id);
    if (remove) {
      r.previousStatus = r.status;
      r.status = "excluded";
      r.exclusionReason = c.quote;
      r.updatedAt = stamp;
    } else if (q) {
      const sim = d.simulations.find((x) => x.questionId === q.id);
      const options =
        sim?.alternatives.filter((x) =>
          c.workflow === "checkout"
            ? x.screens.some((y) => y.componentType === "payment_screen")
            : c.workflow === "link" &&
              x.screens.some((y) => y.componentType === "approval_pending"),
        ) ?? [];
      if (
        c.workflow &&
        (sim?.simulationType !== "payment" || options.length !== 1)
      )
        throw Error("No unique supported payment workflow.");
      const option = options[0];
      if (sim && !option)
        throw Error(
          "Clarify this workflow through Questions before replacing it.",
        );
      if (
        answer(d, q.id, option?.proposedDecision ?? c.value, option) !==
        undefined
      )
        throw Error("Already applied or unresolved decision.");
      option?.scopeImpact.potentialRisks.forEach((x) => workflowRisks.add(x));
      option?.scopeImpact.dependencies.forEach((x) => dependencies.add(x));
    } else {
      if (
        d.questions.some(
          (x) => x.requirementId === r!.id && x.status === "answered",
        )
      )
        throw Error("Reconcile this existing decision first.");
      r.status = "approved";
      r.description = c.value;
      r.origin = "reviewer";
      r.updatedAt = stamp;
      delete r.exclusionReason;
    }
    if (!remove && !c.workflow)
      for (const question of c.questions) {
        if (d.questions.some((x) => x.question === question)) continue;
        const rid = crypto.randomUUID(),
          qid = crypto.randomUUID();
        d.requirements.push({
          id: rid,
          title: question,
          description: question,
          status: "missing",
          category: "Scope change",
          origin: "system_proposal",
          priority: "important",
          weight: 2,
          applicability: true,
          linkedQuestionIds: [qid],
          capabilityId: r.id,
          dependencies: [],
          createdAt: stamp,
          updatedAt: stamp,
          evidence: [],
        });
        d.questions.push({
          id: qid,
          requirementId: rid,
          question,
          rationale: c.reason,
          priority: "important",
          allowCustomAnswer: true,
          suggestedAnswers: [],
          status: "pending",
          dependencies: [],
          createdAt: stamp,
        });
      }
  }
  if (selected.length) reconcile(d);
  if (selected.some((c) => c.target === "objective"))
    d.reviewedScope = currentScope(d);
  if (
    targets.some(
      (id) => !d.requirements.find((r) => r.id === id)?.applicability,
    )
  )
    throw Error("Selected changes deactivate each other.");
  s.finished = stamp;
  s.result = d.revision;
  d.scopeReviews = [...(d.scopeReviews ?? []).filter((x) => x.id !== s.id), s];
  const next = project.parse(d);
  const off = p.requirements.filter(
    (r) =>
      r.applicability &&
      !next.requirements.find((x) => x.id === r.id)?.applicability,
  );
  return {
    next,
    workflowRisks: [...workflowRisks],
    dependencies: [...dependencies],
    off,
    ...differences(p, next),
  };
}
