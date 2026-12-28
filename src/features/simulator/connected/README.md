# Connected workflows

BriefReady lets a freelancer and a client try both sides of one request before choosing a policy. For example, if a trainer rejects a paid class, the customer needs a refund. Moving payment after approval avoids that refund but introduces a new decision about how long to hold the place.

## Run the examples

Use Node.js 24 and npm 11. In PowerShell, start with a checkout of the branch containing this folder. After merge, skip the git switch step and use main.

```powershell
git clone https://github.com/anadhikag/BriefReady.git
Set-Location BriefReady
git switch feature/connected-simulator
npm install
$env:AI_MODE = "mock"
npm run dev
```

Open the local address printed by Next.js. This path uses built-in examples and needs no provider key. If testing a local-only branch, start in that checkout at the npm install step.

1. Select **Fitness booking app** and **Analyse request**.
2. Open **Questions**, choose **Booking rules**, then **Explore visually**.
3. Choose **Explore connected workflows** above the single workflow options.
4. Choose **Try sample scenarios**. Choose a time, continue, and pay with the demo card. Switch to Trainer. Reject because the class is full. Start and complete the refund, then view the result as Customer.
5. Try the other outcome and accept. The booking is confirmed with the payment retained.
6. Open **Review demo scope** and select **Refunds are unavailable**. Saving is blocked. **Review conflict** moves focus to the rule so you can change it. Restart with payment after approval. Repeat the rejection and check that no charge or refund is needed.
7. Change **Scenario** to Bakery order or Membership for stock and access examples. Changing scenario or payment timing restarts the journey.

## Project preview

**Explore connected workflows** opens the active brief first. Select an alternative to see projected readiness, the blocker count, checklist changes, dependencies and follow-up questions. Expand **Why readiness changes** for details. **Review this choice** hands a single option to the existing comparison. Only its explicit approval changes the brief.

When both booking and payment are active and unambiguous, select **Try together**. These are proposed connections. Try reviewed booking and integrated checkout, then switch payment timing and compare rejection outcomes. Instant booking with approval-dependent payment is flagged for clarification. A project with only one family uses its own options. Other workflow families use the existing screen renderer. Separate sample scenarios are always labelled.

ProjectFlow.tsx reads the canonical project. projectPlan.ts checks active IDs and maps screen types to a proposed sequence. ProjectRun.tsx runs local example actions. The project preview resets on exit or revision changes. Only the separate sample mode resumes after refresh. Each impact uses the shared previewWorkflowImpact against the same revision. Combined scoring and approval require a shared transition. No project text is sent to an external service by this view.

ProjectFlow.test.tsx exercises real store actions, a synthetic dual-workflow project marked live, changed deliverables and invalid references. It does not call Groq.

## Design and boundaries

- Simulator.tsx hosts both experiences. A project with no matching connected example can still use a labelled sample when the single simulator is available. The workspace owns whether that simulator is offered.
- journey.ts defines the sample catalog, allowed events, progress map and derived status. Controls and transitions check the actor and current step. Invalid and repeated events leave the journey unchanged.
- Connected.tsx tracks a local sequence for undo and replay. Scope.tsx and policies.ts explain dependencies, questions and deliverables. Each policy tests one explicit example constraint. These checks do not analyse arbitrary client text.
- checkpoint.ts records only fixed sample selections and completed steps under a versioned project and simulation key in sessionStorage. On refresh, reopen the same question and connected demo in the same tab. Valid steps replay to the next actor. The workspace and dialog are not automatically reopened. Restart or Single workflow clears the run. Corrupt or unavailable storage cannot block a new run. Constraints and saved demo choices are temporary.
- No real payments, messages, approvals or project changes occur. Existing single workflow callbacks remain separate. The connected demo never adds readiness percentages together.

## Verification

Run from the repository root.

```sh
npm run lint
npm run typecheck
npm test -- --maxWorkers=2 --testTimeout=60000 --teardownTimeout=30000
npm run build
```

Connected.test.tsx covers paid rejection, refund and replay, failure and retry, approval before payment, bakery and membership paths, invalid events, remount, storage failure, project isolation and conflict resolution. The transition test walks 92 combinations of scenarios, choices, reasons and outcomes, including failed-payment retries. It checks that every reachable step has a valid place on the timeline and that repeating an event cannot advance twice. Check the following in a browser as well.

| Action                                               | Expected result                                           |
| ---------------------------------------------------- | --------------------------------------------------------- |
| Refresh after payment and reopen the same demo       | Staff review resumes without a second charge              |
| Change payment timing                                | A new draft uses the new step order                       |
| Close scope and reopen it with a constraint selected | The conflict remains until resolved or the policy changes |
| Try the other outcome                                | Returns to the review decision with the earlier selection |
| Use a narrow phone screen or keyboard                | Controls remain reachable and the table wraps             |
| Close the connected demo                             | The project brief and readiness remain unchanged          |

## Remaining team integration

Expose a direct entry in the workspace, supply verified links between real project decisions, and use a shared preview for combined effects. Route explicit approval through the project revision and client review history. Test with live projects and conflicting revisions before describing these as shipped capabilities.

## Client feedback in the project preview

From the browser that created the review link, open Questions → Explore visually → Explore connected workflows → Client feedback. Select the shared version and refresh after the client responds. The panel reads the existing review API only on demand. It never creates a share, casts a vote or edits the project. It shows the latest item vote and answers to the main or option-linked questions. Names are self-reported.

The workspace owns the browser link index and the review API owns the snapshot. The adapter reads the existing owner entry for the project and issues a same-origin read. It keeps credentials out of rendered controls and sends no project body. A current decision requires an active share, matching revision, approved requirement, answered question, matching saved alternative and matching shared text. Older versions, revoked links and requirement-only votes cannot confirm a preview. Separate links at the same revision remain separate.

ClientFeedback.test.tsx uses the review POST handler with in-memory storage and synthetic reviews. The workspace suite tests the storage layer separately. For a local check, use synthetic data, share a revision, respond in the client view and refresh feedback. Changing an option should never transfer a vote. To support replay on the client page, coordinate an optional client-safe workflow description in the snapshot and a renderer entry point with the workspace owner. Never pass the raw project or owner key to the client.
