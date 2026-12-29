import { project, type Project } from "../contracts";
import {
  proposalChange,
  rows,
  type Baseline,
  type ChangeSet,
} from "../contracts/scopeChange";
import { answer } from "./decisions";
import { normal } from "./followUp";
import { paymentMethod } from "./workflowOptions";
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
  // A proposal may require accounts even if the reviewer declined their introduction.
  const accountExclusions = a.brief.items.filter(
    (i) =>
      i.detail.startsWith("Excluded ·") &&
      /\b(customer|client|user) accounts?\b/i.test(i.title + " " + i.detail),
  );
  for (const item of accountExclusions) {
    if (
      selected.some((c) => c.target === item.id && c.kind === "contradiction")
    )
      continue;
    if (
      selected.some(
        (c) =>
          c.kind !== "removal" &&
          /\b(?:in|through|via|using|with|requires?) (?:their |a |an |customer |user )*accounts?\b/i.test(
            c.value,
          ),
      )
    )
      throw Error(
        "This change relies on excluded accounts. Confirm the account reversal or clarify access first.",
      );
  }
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
    if (
      c.workflow &&
      (!c.target.startsWith("q/") ||
        c.kind === "removal" ||
        [c.value, c.quote].some(
          (text) => paymentMethod(text) && paymentMethod(text) !== c.workflow,
        ))
    )
      throw Error("Ambiguous or invalid workflow association.");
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
    if (r.status === "excluded" && c.kind !== "contradiction")
      throw Error(
        "Confirm the exclusion reversal before changing this requirement.",
      );
    if (r.combinedTiming && !remove)
      throw Error(
        "Change payment timing in the connected workflow to review its effects.",
      );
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
      if (!sim && c.title.trim()) r.title = c.title;
      option?.scopeImpact.potentialRisks.forEach((x) => workflowRisks.add(x));
      option?.scopeImpact.dependencies.forEach((x) => dependencies.add(x));
    } else {
      if (
        d.questions.some(
          (x) => x.requirementId === r!.id && x.status === "answered",
        )
      )
        throw Error("Reconcile this existing decision first.");
      if (c.kind === "modification" || c.kind === "contradiction") {
        const original = a.brief.items.find((i) => i.id === c.target);
        if (!original || original.title !== r.title)
          throw Error(
            "Requirement wording changed. Reconcile with the agreement first.",
          );
        const derived = d.deliverables.filter(
          (x) =>
            x.relatedRequirementIds.length === 1 &&
            x.relatedRequirementIds[0] === r!.id &&
            !x.parentDecisionId &&
            !x.alternativeId &&
            x.title === original.title,
        );
        if (derived.length > 1)
          throw Error(
            "Multiple matching checklist items. Resolve the mapping first.",
          );
        for (const item of derived) {
          item.title = c.value;
          if (item.description === r.description) item.description = c.value;
        }
        const previous = d.decisions.findLast(
          (x) =>
            x.requirementId === r!.id &&
            !x.questionId &&
            x.source === "reviewer",
        );
        d.decisions.push({
          id: crypto.randomUUID(),
          requirementId: r.id,
          previousValue: r.description || r.title,
          selectedValue: c.value,
          source: "reviewer",
          timestamp: stamp,
          revision: d.revision,
          affectedRequirementIds: [r.id],
          supersedes: previous?.id,
        });
        r.title = c.value;
      }
      r.status = "approved";
      r.description = c.value;
      r.origin = "reviewer";
      r.updatedAt = stamp;
      delete r.exclusionReason;
    }
    if (!remove)
      for (const question of c.questions) {
        const dependencies =
          c.workflow && q
            ? [
                {
                  questionId: q.id,
                  alternativeId: d.decisions.findLast(
                    (x) => x.questionId === q.id,
                  )!.alternativeId!,
                },
              ]
            : [];
        if (
          d.questions.some(
            (x) =>
              x.status !== "inactive" &&
              normal(x.question) === normal(question),
          )
        )
          continue;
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
          generatedFollowUp: true,
          dependencies,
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
          dependencies,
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
    renamed: includedDeliverables(next).flatMap((x) => {
      const prior = p.deliverables.find((y) => y.id === x.id);
      return prior && prior.title !== x.title
        ? [prior.title + " → " + x.title]
        : [];
    }),
    workflowRisks: [...workflowRisks],
    dependencies: [...dependencies],
    off,
    ...differences(p, next),
  };
}
