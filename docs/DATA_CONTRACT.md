# Shared reference
The appendix is a Phase 1B snapshot. Current definitions live in src/shared/contracts and src/shared/store. [Phase 2](PHASE_2_HANDOFF.md) adds optional option.resolutionStatus, question.reconsideration, transient request identity and retry deadlines, and the startReconsideration, cancelReconsideration and approveReconsideration actions. Storage stays at version 1. Use includedDeliverables(project) for active scope because raw inclusion alone does not check requirement support. Fields are required unless optional() or ? appears. Timestamps are ISO strings, IDs are project-local except project IDs, and relations use IDs. Store signatures use Select for one ID or string, Edit for ID plus value, and return void unless indicated. Read selectors from src/shared/store/selectors.ts.

## Examples
- analyseRequest({originalRequest: samples.bakery}) → Promise<Project>. In mock mode unrelated requests return empty manual projects. Live mode analyses all input with Groq. The store allocates a fresh UUID on insertion in both modes.
- locate("cake cake","cake",1) → {source:"originalRequest",quote:"cake",startIndex:5,endIndex:9}. Offsets are UTF-16, start inclusive and end exclusive. Preserve source and evidence across reviewer edits.
- clarifyRequirement({questionId:"Q-06",requirementId:"R-06",answer:"Flexible launch"}) → the same fields with newQuestions, deactivate, proposals, risks and proposedDeliverables arrays. The mock returns empty arrays. Apply only after user confirmation. Proposed deliverables stay outside scope.
- generateSimulation({originalRequest:samples.bakery,questionId:"Q-07"}) → payment configuration S-01. See src/shared/fixtures/bakery.ts for full examples.
- openSimulator("S-01"), selectSimulationAlternative("cart"), previewWorkflowImpact() change no domain data. approveWorkflow() uses the active selection. answer() logs a revision, supersedes the earlier decision and reconcile() applies all dependency conditions. Stable per-option checklist IDs retain edits. Inactive answers remain on the question and in the log. A custom answer supersedes the option. Workflow conditions are evaluated in dependency order. Cycles are invalid. Adaptive children reference the approving decision with parentDecisionId.
- updateRequirement(id,title) records a reviewer edit. excludeRequirement(id,reason) requires a reason. updateDeliverable(id,title) is independent of toggleDeliverable(id). updateBriefSection accepts objective or acceptanceCriteria. loadProject selects an existing local ID. createProject and applyAnalysis accept a full validated template. hydrate restores version 1 projects only.

Readiness counts confirmed and approved weight over applicable weight, excluding reasoned exclusions. Empty sets return zero. The result includes score, resolvedWeight, totalWeight, resolvedCount, totalCount, criticalBlockers and explanation. Use pendingQuestions for skipped and pending items. activeRisks returns open risks attached to unresolved applicable requirements.

## Contextual review

Use clarificationFor(project, questionId, answer) to select the target first and include at most 30 applicable requirement summaries, 30 question summaries and 20 current decisions. Serialized context is limited to 40,000 characters. The original three fields still work for legacy mock answers. New results include an optional proposal envelope alongside the existing arrays. Only the matching pending proposal can be approved. See [Phase 1B](PHASE_1B_HANDOFF.md).

## Schema appendix

### clarification.ts
~~~ts
import { z } from "zod";
import { id, priority, condition } from "./requirement";
import { simulationType } from "./simulator";
export const option = z.object({ id, label: id, description: z.string() });
export const question = z.object({
  id,
  requirementId: id,
  question: id,
  rationale: id,
  priority,
  suggestedAnswers: option.array(),
  allowCustomAnswer: z.boolean(),
  status: z.enum(["pending", "answered", "skipped", "inactive"]),
  answer: id.optional(),
  simulatorType: simulationType.optional(),
  dependencies: condition.array(),
  createdAt: id,
});
export type ClarificationQuestion = z.infer<typeof question>;
export type ClarificationOption = z.infer<typeof option>;

~~~

### intelligence.ts
~~~ts
import { z } from "zod";
import { project, request, category } from "./project";
import {
  id,
  requirement,
  deliverable,
  decision,
  verifyEvidence,
} from "./requirement";
import { question } from "./clarification";
import { risk } from "./risk";
import { simulation } from "./simulator";
export const analysisInput = z.object({ originalRequest: request });
export const analysisResult = project;
const bounded = id.max(200);
const summary = z.object(requirement.shape).pick({
  id: true,
  title: true,
  description: true,
  status: true,
  origin: true,
  evidence: true,
  applicability: true,
  linkedQuestionIds: true,
  exclusionReason: true,
  parentDecisionId: true,
});
const context = z
  .object({
    projectId: bounded,
    revision: z.int().positive(),
    projectType: category,
    objective: z.string().max(5000),
    originalRequest: request,
    questionText: id.max(2000),
    requirement: summary,
    relevantRequirements: summary.array().min(1).max(30),
    relevantQuestions: question
      .pick({
        id: true,
        requirementId: true,
        question: true,
        status: true,
        answer: true,
        suggestedAnswers: true,
      })
      .array()
      .max(30),
    relevantDecisions: decision
      .pick({
        id: true,
        questionId: true,
        requirementId: true,
        selectedValue: true,
        revision: true,
      })
      .array()
      .max(20),
  })
  .refine((c) => JSON.stringify(c).length <= 40000);
const base = z.object({
  questionId: bounded,
  requirementId: bounded,
  answer: id.max(2000).refine((v) => !!v.trim()),
});
export const clarificationInput = base
  .extend({ context: context.optional() })
  .refine((input) => {
    const c = input.context;
    if (!c) return true;
    const rs = c.relevantRequirements,
      qs = c.relevantQuestions;
    const target = qs.find((q) => q.id === input.questionId);
    return (
      target &&
      target.requirementId === input.requirementId &&
      target.question === c.questionText &&
      target.status !== "inactive" &&
      c.requirement.id === input.requirementId &&
      c.requirement.applicability &&
      c.requirement.status !== "excluded" &&
      JSON.stringify(rs[0]) === JSON.stringify(c.requirement) &&
      [rs, qs, c.relevantDecisions].every(
        (list) => new Set(list.map((x) => x.id)).size === list.length,
      ) &&
      rs.every((r) =>
        r.evidence.every((e) => verifyEvidence(c.originalRequest, e)),
      ) &&
      qs.every((q) =>
        rs.some(
          (r) => r.id === q.requirementId && r.linkedQuestionIds.includes(q.id),
        ),
      ) &&
      c.relevantDecisions.every(
        (d) =>
          d.revision <= c.revision &&
          rs.some(
            (r) =>
              r.id === d.requirementId &&
              (!d.questionId || r.linkedQuestionIds.includes(d.questionId)),
          ),
      )
    );
  });
export type ClarificationInput = z.infer<typeof clarificationInput>;
export const resolutionStatus = z.enum([
  "resolved",
  "partially_resolved",
  "unresolved",
  "contradictory",
]);
export const proposal = z.object({
  projectId: bounded,
  baseRevision: z.int().positive(),
  proposalId: bounded,
  interpretation: id.max(2000),
  resolutionStatus,
  affectedRequirementIds: bounded.array().max(40),
  proposedUpdates: z
    .array(z.object({ requirementId: bounded, value: id.max(2000) }))
    .max(1),
  assumptions: id.max(500).array().max(3),
  contradictions: z
    .array(
      z.object({
        requirementId: bounded,
        earlier: id,
        conflicting: id,
        reason: id,
        question: id,
      }),
    )
    .max(3),
});
export const clarificationResult = base.extend({
  proposal: proposal.optional(),
  newQuestions: question.array(),
  deactivate: id.array(),
  proposals: requirement.array(),
  risks: risk.array(),
  proposedDeliverables: deliverable.array(),
});
export const simulationInput = z.object({
  originalRequest: request,
  questionId: id,
});
export const simulationResult = simulation;
export type AnalysisResult = z.infer<typeof analysisResult>;
export type ClarificationResult = z.infer<typeof clarificationResult>;
export type SimulationResult = z.infer<typeof simulationResult>;
export interface IntelligenceClient {
  analyseRequest(input: z.infer<typeof analysisInput>): Promise<AnalysisResult>;
  clarifyRequirement(
    input: z.infer<typeof clarificationInput>,
  ): Promise<ClarificationResult>;
  generateSimulation(
    input: z.infer<typeof simulationInput>,
  ): Promise<SimulationResult>;
}

~~~

### project.ts
~~~ts
import { z } from "zod";
import {
  id,
  requirement,
  deliverable,
  decision,
  verifyEvidence,
} from "./requirement";
import { question } from "./clarification";
import { risk } from "./risk";
import { simulation } from "./simulator";
export const limit = 5000;
export const request = id
  .max(limit)
  .refine((s) => !!s.trim(), "Paste a request first");
export const category = z.enum([
  "website",
  "ecommerce",
  "mobile_app",
  "saas",
  "booking",
  "data_analytics",
  "branding",
  "design",
  "marketing",
  "writing",
  "other",
]);
const shape = z.object({
  id,
  title: id,
  originalRequest: request,
  projectType: category,
  objective: z.string(),
  requirements: requirement.array(),
  questions: question.array(),
  risks: risk.array(),
  deliverables: deliverable.array(),
  decisions: decision.array(),
  simulations: simulation.array(),
  acceptanceCriteria: z.string(),
  createdAt: id,
  updatedAt: id,
  revision: z.int().positive(),
  analysisMode: z.enum(["mock", "live"]),
});
export function dependencyOrder(p: z.infer<typeof shape>) {
  const byQuestion = new Map(p.questions.map((q) => [q.id, q]));
  const parents = new Map(p.requirements.map((r) => [r.id, new Set<string>()]));
  for (const r of p.requirements) {
    const edges = parents.get(r.id)!;
    const parent = p.decisions.find((d) => d.id === r.parentDecisionId);
    if (r.parentDecisionId && !parent?.questionId) return;
    if (parent) edges.add(parent.requirementId);
    for (const d of [
      ...r.dependencies,
      ...p.questions
        .filter((q) => q.requirementId === r.id)
        .flatMap((q) => q.dependencies),
    ]) {
      const q = byQuestion.get(d.questionId);
      if (!q) return;
      edges.add(q.requirementId);
    }
  }
  const order: string[] = [];
  while (parents.size) {
    const ready = [...parents].filter(([, edges]) => !edges.size);
    if (!ready.length) return;
    for (const [id] of ready) {
      order.push(id);
      parents.delete(id);
      for (const edges of parents.values()) edges.delete(id);
    }
  }
  return order;
}
export const project = shape.refine((p) => {
  const rs = p.requirements.map((r) => r.id),
    alts = p.simulations.flatMap((s) => s.alternatives);
  const valid = (deps: { questionId: string; alternativeId: string }[]) =>
    deps.every((d) =>
      p.simulations.some(
        (s) =>
          s.questionId === d.questionId &&
          s.alternatives.some((a) => a.id === d.alternativeId),
      ),
    );
  return (
    !!dependencyOrder(p) &&
    [
      p.requirements,
      p.questions,
      p.risks,
      p.deliverables,
      p.decisions,
      p.simulations,
      alts,
    ].every((list) => new Set(list.map((i) => i.id)).size === list.length) &&
    [...p.requirements, ...p.risks].every((r) =>
      r.evidence.every((e) => verifyEvidence(p.originalRequest, e)),
    ) &&
    p.requirements.every(
      (r) =>
        valid(r.dependencies) &&
        r.linkedQuestionIds.every((i) =>
          p.questions.some((q) => q.id === i && q.requirementId === r.id),
        ),
    ) &&
    p.questions.every(
      (q) => valid(q.dependencies) && rs.includes(q.requirementId),
    ) &&
    [...p.risks, ...p.deliverables].every((d) =>
      d.relatedRequirementIds.every((i) => rs.includes(i)),
    ) &&
    p.deliverables.every(
      (d) =>
        (!d.parentDecisionId ||
          p.decisions.some(
            (parent) => parent.id === d.parentDecisionId && parent.questionId,
          )) &&
        (!d.alternativeId || alts.some((a) => a.id === d.alternativeId)),
    ) &&
    p.simulations.every(
      (s) =>
        p.questions.some(
          (q) => q.id === s.questionId && q.requirementId === s.requirementId,
        ) &&
        s.alternatives.every((a) =>
          a.proposedStateChanges.activateQuestionIds.every((i) =>
            p.questions.some(
              (q) =>
                q.id === i &&
                q.dependencies.some(
                  (dep) =>
                    dep.questionId === s.questionId &&
                    dep.alternativeId === a.id,
                ),
            ),
          ),
        ),
    ) &&
    p.decisions.every(
      (d) =>
        (!d.alternativeId ||
          p.simulations.some(
            (s) =>
              s.questionId === d.questionId &&
              s.alternatives.some((a) => a.id === d.alternativeId),
          )) &&
        rs.includes(d.requirementId) &&
        (!d.questionId ||
          p.questions.some(
            (q) => q.id === d.questionId && q.requirementId === d.requirementId,
          )) &&
        d.affectedRequirementIds.every((i) => rs.includes(i)) &&
        (!d.supersedes || p.decisions.some((x) => x.id === d.supersedes)),
    )
  );
}, "Invalid references or evidence");
export type Project = z.infer<typeof project>;
export interface ProjectUIState {
  clarification?: {
    requestId: string;
    projectId: string;
    revision: number;
    questionId: string;
    requirementId: string;
    answer: string;
    loading: boolean;
    error?: string;
    pending?: import("./intelligence").ClarificationResult;
  };
  activeId?: string;
  selectedRequirementId?: string;
  activeQuestionId?: string;
  activeSimulationId?: string;
  alternativeId?: string;
  activePanel: "Source" | "Brief" | "Questions";
  loading: boolean;
  currentError?: string;
}

~~~

### requirement.ts
~~~ts
import { z } from "zod";
export const id = z.string().min(1);
export const priority = z.enum(["critical", "important", "minor"]);
export const origin = z.enum([
  "client_request",
  "reviewer",
  "clarification",
  "simulation",
  "system_proposal",
]);
export const evidence = z.object({
  source: z.literal("originalRequest"),
  quote: id,
  startIndex: z.int().nonnegative(),
  endIndex: z.int().positive(),
});
export type Evidence = z.infer<typeof evidence>;
export function verifyEvidence(source: string, e: Evidence) {
  return (
    e.startIndex >= 0 &&
    e.endIndex <= source.length &&
    e.endIndex > e.startIndex &&
    source.slice(e.startIndex, e.endIndex) === e.quote
  );
}
export function locate(
  source: string,
  quote: string,
  occurrence = 0,
): Evidence {
  let startIndex = -1;
  for (let n = 0; n <= occurrence; n++) {
    startIndex = source.indexOf(quote, startIndex + 1);
    if (!quote || startIndex < 0) throw Error("Missing source quote");
  }
  return {
    source: "originalRequest",
    quote,
    startIndex,
    endIndex: startIndex + quote.length,
  };
}
export const condition = z.object({ questionId: id, alternativeId: id });
const status = z.enum([
  "confirmed",
  "approved",
  "missing",
  "unclear",
  "excluded",
]);
export const weights = { critical: 3, important: 2, minor: 1 } as const;
export const requirement = z
  .object({
    id,
    title: id,
    description: z.string(),
    category: id,
    status,
    origin,
    evidence: evidence.array(),
    priority,
    weight: z.int(),
    linkedQuestionIds: id.array(),
    dependencies: condition.array(),
    applicability: z.boolean(),
    exclusionReason: id.optional(),
    parentDecisionId: id.optional(),
    previousStatus: status.optional(),
    createdAt: id,
    updatedAt: id,
  })
  .refine(
    (r) =>
      r.weight === weights[r.priority] &&
      (!(r.status === "confirmed" || r.status === "unclear") ||
        r.evidence.length > 0) &&
      (r.status !== "missing" || !r.evidence.length) &&
      (r.status !== "excluded" || !!r.exclusionReason?.trim()),
  );
export type Requirement = z.infer<typeof requirement>;
export const deliverable = z.object({
  id,
  title: id,
  description: z.string(),
  relatedRequirementIds: id.array(),
  origin,
  parentDecisionId: id.optional(),
  includedInScope: z.boolean(),
  checked: z.boolean(),
  editable: z.boolean(),
  alternativeId: id.optional(),
});
export type Deliverable = z.infer<typeof deliverable>;
export const decision = z.object({
  id,
  requirementId: id,
  questionId: id.optional(),
  resolutionStatus: z
    .enum(["resolved", "partially_resolved", "unresolved", "contradictory"])
    .optional(),
  interpretation: id.optional(),
  previousValue: z.string(),
  selectedValue: id,
  source: origin,
  timestamp: id,
  revision: z.int(),
  affectedRequirementIds: id.array(),
  supersedes: id.optional(),
  alternativeId: id.optional(),
});
export type Decision = z.infer<typeof decision>;

~~~

### risk.ts
~~~ts
import { z } from "zod";
import { id, evidence } from "./requirement";
export const risk = z.object({
  id,
  title: id,
  description: id,
  category: id,
  severity: z.enum(["low", "medium", "high", "critical"]),
  evidence: evidence.array(),
  relatedRequirementIds: id.array(),
  potentialImpact: id,
  recommendedAction: id,
  status: z.enum(["open", "resolved"]),
});
export type Risk = z.infer<typeof risk>;

~~~

### simulator.ts
~~~ts
import { z } from "zod";
import { id } from "./requirement";
export const simulationType = z.enum([
  "payment",
  "booking",
  "authentication",
  "enquiry",
  "content_management",
]);
export const screen = z.object({
  id,
  componentType: z.enum([
    "product_listing",
    "product_details",
    "shopping_cart",
    "checkout_form",
    "payment_screen",
    "confirmation",
    "calendar",
    "time_slot_picker",
    "booking_form",
    "approval_pending",
    "login_form",
    "signup_form",
    "contact_form",
    "message_preview",
    "admin_dashboard",
    "content_editor",
  ]),
  title: id,
  props: z.record(z.string(), z.string()),
  availableActions: id.array(),
});
export const scopeImpact = z.object({
  complexity: z.enum(["low", "medium", "high"]),
  additionalDeliverables: id.array(),
  introduced: id.array(),
  affected: id.array(),
  newQuestions: id.array(),
  dependencies: id.array(),
  potentialRisks: id.array(),
  assumptions: id.array(),
  removed: id.array(),
});
export const alternative = z.object({
  id,
  title: id,
  description: id,
  screens: screen.array().min(1),
  scopeImpact,
  proposedDecision: id,
  proposedStateChanges: z.object({ activateQuestionIds: id.array() }),
});
export const simulation = z.object({
  id,
  requirementId: id,
  questionId: id,
  simulationType,
  title: id,
  description: id,
  projectContext: id,
  alternatives: alternative.array().min(1),
});
export type Simulation = z.infer<typeof simulation>;
export type Alternative = z.infer<typeof alternative>;
export type Screen = z.infer<typeof screen>;
export type ScopeImpact = z.infer<typeof scopeImpact>;

~~~
### Store
~~~ts
type Edit = (id: string, value: string) => void;
type Select = (id: string) => void;
interface Store {
  projects: Project[];
  ui: ProjectUIState;
  hydrated: boolean;
  storageError: boolean;
  hydrate: () => void;
  createProject: (p: Project) => string;
  applyAnalysis: (p: Project) => string;
  loadProject: Select;
  setActiveProject: Select;
  renameProject: Edit;
  duplicateProject: (id: string) => string;
  deleteProject: Select;
  getRecentProjects: () => Project[];
  analyseRequest: (source: string) => Promise<string | undefined>;
  setAnalysisError: Select;
  clearAnalysisError: () => void;
  selectRequirement: Select;
  updateRequirement: Edit;
  addRequirement: (r: Requirement) => void;
  excludeRequirement: Edit;
  restoreRequirement: Select;
  selectQuestion: Select;
  answerQuestion: Edit;
  skipQuestion: Select;
  reopenQuestion: Select;
  requestClarification: (questionId: string, answer: string) => Promise<void>;
  retryClarification: () => Promise<void>;
  previewClarification: (
    replace?: boolean,
    include?: string[],
  ) => ReturnType<typeof previewProposal> | undefined;
  rejectClarification: Select;
  approveClarification: (
    proposalId: string,
    replace?: boolean,
    include?: string[],
  ) => void;
  applyClarificationResult: (result: ClarificationResult) => void;
  openSimulator: Select;
  closeSimulator: () => void;
  selectSimulationAlternative: Select;
  previewWorkflowImpact: () => ReturnType<typeof projectImpact>;
  approveWorkflow: () => void;
  addDeliverable: (d: Deliverable) => void;
  updateDeliverable: Edit;
  toggleDeliverable: Select;
  removeDeliverable: Select;
  updateObjective: Select;
  updateProjectTitle: Select;
  updateBriefSection: (
    key: "objective" | "acceptanceCriteria",
    value: string,
  ) => void;
  setPanel: (panel: ProjectUIState["activePanel"]) => void;
}
~~~

## Current scope and evidence

Version 1 remains readable. A requirement may have a capabilityId linking an implementation or acceptance decision to the confirmed output it depends on. Dependency ordering rejects cycles. Excluding the capability deactivates the dependent branch without deleting decisions. Use includedDeliverables for the current checklist. Approved details replace the unedited parent item.

For new projects originalObjective stores the generated text, objective is the current wording and reviewedScope records the scope at the last manual save. A missing reviewedScope means automatic updates. Older saved wording with unknown provenance requires review. Use resetObjective for explicit reconciliation. Review status is separate from weighted clarity.

Original evidence offsets always index originalRequest. Conflict proposals use separate verbatim spans for prior evidence and the submitted answer. Display numbers are project-local labels only. Never use them for lookups or writes.
