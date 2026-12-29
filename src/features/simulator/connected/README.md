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

ProjectFlow reads the canonical project. The shared workflow plan follows reachable screens. ProjectRun rehearses sample actions locally. **Approve combined workflow** saves both choices and payment timing in one draft revision. Preview and approval reconcile the same dependencies before calculating weighted readiness. Reopening restores the approved choices. A new client review is required for agreement.

ProjectFlow.test.tsx exercises real store actions, a synthetic dual-workflow project marked live, changed deliverables and invalid references. It does not call Groq.

## Design and boundaries

- Simulator.tsx hosts both experiences. A project with no matching connected example can still use a labelled sample when the single simulator is available. The workspace owns whether that simulator is offered.
- journey.ts defines the sample catalog, allowed events, progress map and derived status. Controls and transitions check the actor and current step. Invalid and repeated events leave the journey unchanged.
- Connected.tsx tracks a local sequence for undo and replay. Scope.tsx and policies.ts explain dependencies, questions and deliverables. Each policy tests one explicit example constraint. These checks do not analyse arbitrary client text.
- checkpoint.ts records only fixed sample selections and completed steps under a versioned project and simulation key in sessionStorage. On refresh, reopen the same question and connected demo in the same tab. Valid steps replay to the next actor. The workspace and dialog are not automatically reopened. Restart or Single workflow clears the run. Corrupt or unavailable storage cannot block a new run. Constraints and saved demo choices are temporary.
- Sample actions never charge customers or change a project. Existing single workflow callbacks remain separate.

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

## Payment timing

Manual approval with checkout supports payment before or after staff review. Payment links require review first. Instant booking needs checkout at confirmation. Rejected paid bookings raise a refund question. The rehearsal does not decide refund terms. Independent checkout questions remain in scope even when unpaid rejection needs no refund.

## Client feedback in the project preview

From the browser that created the review link, open Questions → Explore visually → Explore connected workflows → Client feedback. Select the shared version and refresh after the client responds. The panel reads the existing review API only on demand. It never creates a share, casts a vote or edits the project. It shows the latest item vote and answers to the main or option-linked questions. Names are self-reported.

The workspace owns the browser link index and the review API owns the snapshot. The adapter reads the existing owner entry for the project and issues a same-origin read. It keeps credentials out of rendered controls and sends no project body. A current decision requires an active share, matching revision, approved requirement, answered question, matching saved alternative and matching shared text. Older versions, revoked links and requirement-only votes cannot confirm a preview. Separate links at the same revision remain separate.

ClientFeedback.test.tsx uses the review POST handler with in-memory storage and synthetic reviews. The workspace suite tests the storage layer separately. For a local check, use synthetic data, share a revision, respond in the client view and refresh feedback. Changing an option should never transfer a vote. When review snapshots include workflow IDs, approval matching also requires the same simulation, option, question, requirement and review item. Earlier snapshots use revision, saved choice and exact shared text. Never pass the raw project or owner key to the client.

## Private review walkthrough

Use a checkout containing the review replay changes from PR #13. For local development, leave both Supabase variables unset to use the development file store. Keep local review files and private URLs out of Git, logs and screenshots. Hosted reviews require the team’s database configuration.

1. Use a brief with both booking and payment. Open **Explore connected workflows** and check **Try together**. In **Choices**, select staff review, integrated checkout and payment before approval. Use **Preview** to try a paid rejection and refund. Open **Scope impact**, read the combined estimate, and select **Approve combined workflow**. Reopen the saved draft and check that both choices and payment timing were saved in one revision. Use **Share brief** and create a new private link. Old links retain the snapshot they were created with.
2. In the client view, expand **Preview selected workflows** directly below the title. Only saved options with matching decisions and supported steps appear. The built-in fitness and bakery examples are separate. For a quick combined example without AI use **Try sample scenarios** instead.
3. Confirm **Try payment before staff review** starts checked, then turn it off. Send for review and reject. Look for **No charge**. Turn it on, pay with the demo card and reject again. Start and complete the refund. Try the other outcome and accept.
4. Check that the approval count has not changed. Use a demo name on a disposable test link to approve a decision separately under **Scope & decisions**. In the original browser refresh **Client feedback** on the saved option. Try another option and verify the vote stays with the original.
5. Revoke the disposable link and reload its client page. The client should lose access and the owner should retain history.

The role label and booking and payment statuses show which action is next. Switching timing starts a new rehearsal. **Unlink workflows** returns to individual review. Only explicit draft approval saves timing.

### Release checks

Run the suite with one worker on memory-constrained machines. Verify the hosted build separately with a synthetic Groq request and a disposable Supabase review. Check a second browser, reload, a vote reversal, revocation and a changed project revision. A successful deployment check alone does not verify these flows.
