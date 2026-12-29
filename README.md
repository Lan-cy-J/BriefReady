# BriefReady

Project Nina · CodeWarriors India 2026 · Round 3

[Open BriefReady](https://brief-ready-teal.vercel.app/) · [Run locally](#run-locally) · [Deployment](#deployment) · [Verification](#verification)

A client asks for online payments. Does that mean a link after a booking is approved, or checkout before a trainer decides? BriefReady helps freelancers trace requirements to the original message, try the consequences, agree on a version with the client and review later changes against that agreement.

## Try all three improvements

On the live site, use synthetic data. Live analysis sends text to Groq. Start with this request.

> Our fitness studio needs a booking app where customers can book fitness sessions and pay online. Trainers manage sessions. We need to decide how bookings are confirmed and how to collect payments.

1. **Connect workflows.** Select **Analyse request**. In the booking question choose **Explore visually**, then **Explore connected workflows** and **Try together** with payment. Live wording can vary. Choose manual review, integrated checkout and payment before staff approval. Pay with the demo card, reject as staff and complete the simulated refund. Compare with charging after approval. Inspect readiness, deliverables, dependencies and follow-up questions. **Approve combined workflow** saves both decisions in one draft revision. No real payment occurs.
2. **Review a private revision.** Use **Share brief** and create a private link. Open it in another browser session. Expand **Preview selected workflows**, enter a reviewer name, answer a question and vote. Refresh the owner's review. Incorporate answers in the editor, resolve remaining questions and share the revised brief. Each link captures a separate snapshot. On a resolved snapshot, approve each item and choose **Approve final brief**. Both parties can download the agreed text. A reviewer cannot edit the freelancer's workspace.
3. **Compare a later request.** In the original browser choose **Analyse scope change** and select an agreement. For the checkout example, ask to remove online payments and collect cash at the studio. Inspect proposed changes, evidence and effects, then accept or reject each. Create a revised draft, resolve new questions and share again for fresh approval. The prior agreement is preserved. See the [scope guide](docs/SCOPE_CHANGE_DETECTION.md) for the reverse example.

If only one workflow is available, use **Try sample scenarios** to practise. Saving a combined decision requires compatible workflows in the actual project.

## Run locally

Use Node.js 24 and npm 11. No credentials are required for the local examples.

```sh
git clone https://github.com/anadhikag/BriefReady.git
cd BriefReady
npm ci
npm run dev
```

Open http://localhost:3000 and choose **Bakery website** → **Analyse request** → the payment question → **Explore visually**. Compare choices, approve one, then reload. The exact bakery, fitness and branding samples run in demo mode. Custom input can start a manual draft. Live AI comparison needs the live configuration below. Local sharing works between sessions that can reach the same dev server. A localhost link on another device points to that device.

## Deployment

Use the repository root, Next.js on Node 24, lockfile install and `npm run build`. For Vercel, set server variables in the intended environment and redeploy. Locally use an untracked `.env.local` and restart the server.

| Server variable | Purpose |
| --- | --- |
| `AI_MODE` | Default demo mode or `mock` for prepared examples. Set `live` for Groq. |
| `GROQ_API_KEY` | Required for live analysis, answer review and AI scope comparison. |
| `GROQ_MODEL`, `GROQ_TIMEOUT_MS` | Optional overrides. Defaults are `openai/gpt-oss-120b` and 25000 ms. |
| `SUPABASE_URL` | Supabase project URL for hosted reviews. |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only project secret or service role key for hosted reviews. |

For production sharing, run [client-review.sql](docs/client-review.sql) once in a dedicated Supabase project's SQL editor. It creates the review table, enables row-level security and limits access to the service role. Set both Supabase variables. Without them production sharing is unavailable. In single-process development only, omit both to use the ignored `.briefready-reviews/` folder. Never expose privileged keys with a public prefix, commit them or put them into client links.

## Architecture and limits

- **Editor** — Next.js App Router, React, TypeScript and Zustand. Browser storage holds drafts, private revision history and owner access. Web Locks and stale-tab checks guard edits. Preserve the original browser profile and origin. Clearing site data can lose owner access.
- **Intelligence** — Server actions and the review API call Groq in live mode. Structured results are checked against source evidence. The local domain computes weighted readiness and scope effects. Review suggestions before approving.
- **Review** — The client link contains a private credential in its URL fragment. The browser posts it to `/api/review`. The server checks hashed credentials and versions before updating Supabase. Anyone with the link can respond under a self-reported name. Revoke outdated links. Never put a real review link in public issue reports.
- **Outputs** — Edit and copy a working brief, print to PDF, copy client questions or download a finalized agreement as text. A partial draft can still be useful.

## Verification

```sh
npm run lint
npm run typecheck
npm test -- --maxWorkers=2 --testTimeout=60000
npm run build
npm start
```

For a constrained machine, use one worker. Check an empty request, refresh after edits, try a second response from a stale tab, verify the client cannot finalize unresolved scope, and confirm revocation blocks access. Use a dedicated test project and synthetic data. Keep the server running for local reviews.

[Simulator walkthrough](src/features/simulator/connected/README.md) · [AI safeguards](src/features/intelligence/README.md) · [Review implementation](src/features/workspace/review) · [Server route](src/app/api/review)
