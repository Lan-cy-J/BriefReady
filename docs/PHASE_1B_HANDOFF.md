# Phase 1B integration handoff

## Member 2 · review before approval

The existing Approve answer button calls synchronous `answerQuestion`. [Phase 2](PHASE_2_HANDOFF.md) now records obvious deferrals as notes and supplies the runtime mode prop. Use that route only for a deliberate direct decision. For custom interpretation add a separate Review answer button. Do not call both actions for the same submission.

```ts
const task = useProjectStore(s => s.ui.clarification)
const request = useProjectStore(s => s.requestClarification)
const loading = task?.loading ?? false
const error = task?.error
const result = task?.pending
const proposal = result?.proposal
// In the submit handler
await request(question.id, draft)
```

`requestClarification(questionId: string, answer: string): Promise<void>` reads the active project. Use the latest render for the response. Show the task only for its projectId and questionId. Disable duplicate submits while loading. Keep the draft on error. Call `retryClarification()` to rebuild context. Use `rejectClarification(task.requestId)` to dismiss, including during loading. Switching projects clears the task. Editing invalidates the review.

Show the raw answer separately from proposal.interpretation, assumptions, resolutionStatus, affectedRequirementIds, proposedUpdates and contradictions. List result.newQuestions, proposals, deactivate, risks and proposedDeliverables as proposed effects. Offer unchecked deliverable IDs for explicit opt-in. Use the preview for the exact projected readiness and applicable changes.

```ts
const state = useProjectStore.getState()
const pending = state.ui.clarification?.pending
const id = pending?.proposal?.proposalId
const selected: string[] = [] // Only explicitly selected deliverables
const preview = state.previewClarification(false, selected)
// In separate explicit click handlers
const approve = () => id && state.approveClarification(id, false, selected)
const reject = () => id && state.rejectClarification(id)
```

For unresolved or partially resolved answers, label approval Save note. History records the note and the question stays open. For contradictions show earlier, conflicting, reason and question side by side. Never default to replacement. Only for a conflict on the target itself offer a separate explicit Replace previous decision action with `previewClarification(true)` and `approveClarification(id, true)`. Cross-requirement conflicts block replacement. Review the earlier item separately and retry or reject. No automatic reversal of exclusions.

After approval, read `pendingQuestions(project)` again. Use `selectQuestion(id)` on an active follow-up. Inactive answers remain in history. Avoid copying UI drafts into exports. Display project.analysisMode. On the landing page use the server-provided mode prop, remove fixed demo messaging in live mode and disclose processing by Groq before submission. Never send credentials to the browser.

## Member 3 · renderer and impact

The builder attaches configurations during analysis. No inference is needed for simulation navigation. The existing SimulatorProps and onSelect(id), onClose(), onApprove() stay unchanged. Member 1 generates linear paths with one action per screen ending in Restart and constrained illustrative props. No props.nextId is needed.

| Family | Choices |
| --- | --- |
| payment | Approval then payment instructions, or integrated checkout. Only confirmed carts get a basket screen. |
| booking | Manual review or instant confirmation after choosing a slot |
| authentication | Existing provisioned member or self-registration using demo profiles |
| enquiry | Direct submission or sender review |
| content_management | Direct publication or editorial review |

The existing renderer displays template scopeImpact, including relative complexity, proposed deliverables, dependencies, assumptions, potential risks and question labels. IDs stay in proposedStateChanges.activateQuestionIds. The store owns all activation and history. For optional dynamic display, Member 2 can compute impact in the workspace and Member 3 can accept an optional display prop by agreement.

```ts
import { previewWorkflowImpact } from "@/shared/store"
const impact = previewWorkflowImpact(project, alternative)
const before = impact?.current.score
const after = impact?.projected.score
const blockers = impact?.projected.criticalBlockers
const questions = impact?.newlyApplicableQuestions
```

The store method `useProjectStore.getState().previewWorkflowImpact()` uses the selected alternative. Its result also contains addedDeliverables, removedDeliverables, newlyApplicableRequirements, resolvedRequirements and introducedRisks. A lower score can mean additional decisions became applicable. Show actual changes from the preview when switching a workflow. Static templates cannot know later reviewer edits. Keep sample controls local and always require the existing separate approval.

## Boundaries

Review the scope of the live smoke tests before release. The photography sample produced three comparisons and the member portal produced authentication. The consulting browser test verified publishing, switching, saved edits and clipboard output. Branding produced the three requested outputs. Follow-up safeguards for unspecified design formats, tentative UPI and payment verification have deterministic regression coverage. Groq rate limits interrupted earlier batches. Test short synthetic inputs first and allow time between calls.

The three mock examples remain unchanged. Additional renderer examples live in comparison.test.tsx. Contextual clarification uses the server's AI_MODE. A mock-mode demo can use Q-07 on the bakery sample with “UPI after approval”. Mock interpretation illustrates selected examples only. Dynamic questions are bounded to one generated level and three children. Follow-ups belong to the exact approving decision and retire when superseded. Static workflow answers can return when the user switches back.

Projects live only in the browser. The server checks structural consistency and quote slices, but cannot independently authenticate a browser-supplied project history. The store checks identity and revision at response and approval. Model judgments and contextual labels require human review. Existing deployment controls in the intelligence README still apply.
