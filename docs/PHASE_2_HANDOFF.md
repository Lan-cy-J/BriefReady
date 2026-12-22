# Phase 2 integration handoff

## Member 2

### Landing and disclosure

The server home page already passes `mode` at request time. Keep the prop optional for existing tests and standalone renders. In LandingPage.tsx use the following signature and place the notice before submission.

```tsx
import type { AnalysisMode } from "@/shared/contracts"

export function LandingPage({ mode = "mock" }: { mode?: AnalysisMode }) {
  const live = mode === "live"
  const notice = live
    ? "Live analysis sends the submitted request to Groq."
    : "Demo mode uses built-in examples. Other text opens a manual draft."
  // Insert this notice in the existing form.
  return <p>{notice}</p>
}
```

Keep the existing form and replace both fixed demo claims. Never import provider code in a client component. `project.analysisMode` describes how a saved project was created. Contextual review uses the current server setting. Show a disclosure for clarification even on a saved mock project.

Suggested copy

> Saved projects stay in this browser. Live analysis sends your request to Groq. Clarification may send your answer, original request and relevant project details to Groq. Avoid submitting confidential or sensitive information without permission.

### Exclusions

Import selectors and `useProjectStore` from `@/shared/store`. In Brief.tsx replace the unconditional Restore button. For a requirement `r` on project `p` use these separate handlers.

```tsx
import type { Project, Requirement } from "@/shared/contracts"
import { canRestoreRequirement, requiresReconsideration,
  reconsiderationQuestion, useProjectStore } from "@/shared/store"

export function ExclusionActions({ p, r }: { p: Project; r: Requirement }) {
  const s = useProjectStore()
  if (canRestoreRequirement(r))
    return <button onClick={() => s.restoreRequirement(r.id)}>Restore</button>
  if (!requiresReconsideration(r)) return null
  const q = reconsiderationQuestion(p, r.id)
  if (!q) return <button onClick={() => s.startReconsideration(r.id)}>Reconsider</button>
  return <button onClick={() => s.selectQuestion(q.id)}>Review exclusion</button>
}
```

In Questions.tsx handle `q.reconsideration` before the usual controls. Show the quote and question, collect a concise **positive description of the agreed new scope**, and use a dedicated explicit approval button. Call `s.approveReconsideration(q.id, revisedScope)` only after client agreement. Cancel with `s.cancelReconsideration(q.id)`. Both take the **question ID**. Re-read the selector after a click. Blank, tentative, overlong or stale approvals do nothing. Never prefill the negative title or infer a positive one. The pending question is exportable while the requirement remains excluded. Approval records reviewer scope and history. Add any new checklist item separately.

### Checklist, clarification and retries

- `includedDeliverables(p)` is the active checklist. Brief.tsx and format.ts already use it. Print uses the same brief. Raw `p.deliverables` includes dormant records. Use `pendingQuestions(p)`, `activeRisks(p)` and `readinessScore(p)`. Explicit exclusions stay in their own section. Objective and acceptance notes are editable text. Review them separately for outdated wording.
- Keep `answerQuestion(id, label)` for explicit choices. An option with `resolutionStatus: "unresolved"` or `"partially_resolved"` saves a note. For free text use only `await s.requestClarification(q.id, draft)`. Show the draft, interpretation, assumptions, conflicts and changes before approval. Use [the Phase 1B controls](PHASE_1B_HANDOFF.md) for preview, rejection, replacement and optional deliverables. Label unresolved approvals “Save note”. Do not clear drafts on error.
- `ui.retryAt` and `ui.clarification?.retryAt` are optional epoch milliseconds. Disable retry until `Date.now() >= retryAt` and update the countdown in UI state. Use `ui.currentError` or `ui.clarification?.error`. Retry analysis with the same form text via `analyseRequest(value)`. Use `retryClarification()` for the retained answer or `requestClarification(q.id, editedAnswer)` for an edit. No automatic retry loop. The action transport returns optional `retryAfterMs` on failure.

## Member 3

Keep SimulatorProps and approval callbacks compatible. In the workspace, compute `previewWorkflowImpact(p, alternative)` from `@/shared/store` for each comparison on the latest project. Pass the results via an agreed optional display prop. The store method without arguments only previews the selected alternative. An undefined result means the preview is unavailable.

Compare `current` and `projected` scores, weights and `criticalBlockers`. Use `addedDeliverables`, `removedDeliverables`, `newlyApplicableQuestions`, `newlyApplicableRequirements` and `newRisks` for actual differences. `introducedRisks` contains illustrative workflow warnings. A newly active question can lower readiness. Excluded or inactive requirements contribute no weight. Reversals retain previous answers, edited checklist titles and completion for returning static paths. Superseded adaptive children stay inactive. Keep preview isolated until explicit approval.

## Verification boundaries

Production Chrome checks used mock Bakery, browser-local reload, intercepted clipboard text, print media and PDF generation. A synthetic saved exclusion exercised the existing Restore button. Reconsideration, contextual review and provider failures were tested through the store and mocked transport. Verify the new controls after UI integration and follow [deployment checks](DEPLOYMENT.md) before going public.

Baseline was 76 passing tests. The final run passed 89 tests across 11 files, lint, typecheck and the production build on Node 24.13.1. Starting the same build in live mode with a blank key exposed the live prop, preserved the request and offered retry. No live inference or Vercel deployment was performed.

## Changed files

| Directory | Files |
| --- | --- |
| docs | ARCHITECTURE.md, DATA_CONTRACT.md, DEPLOYMENT.md, INTEGRATION.md, PHASE_1B_HANDOFF.md, PHASE_2_HANDOFF.md |
| src/app | page.tsx |
| src/features/intelligence | README.md, actions.ts, clarification.ts, comparison.ts, errors.ts, mode.ts, projectBuilder.ts, reliability.test.ts, server.ts |
| src/features/intelligence/groq | guard.ts, provider.ts |
| src/features/intelligence/prompts | analysis.ts, clarification.ts |
| src/shared/contracts | clarification.ts, intelligence.ts, project.ts |
| src/shared/domain | decisions.ts, dependencies.ts, exclusions.ts, preview.ts, proposals.ts, readiness.ts, resolution.ts, scope.ts |
| src/shared/services | intelligenceClient.ts |
| src/shared/store | selectors.ts, useProjectStore.ts |
| src/tests | exports.test.tsx, phase2.test.ts |
