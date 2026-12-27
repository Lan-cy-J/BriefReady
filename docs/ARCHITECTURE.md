# Architecture
One Next application keeps deployment and the contract boundary together. The dynamic home page passes only the server-selected analysis mode to LandingPage. Project routes pass only the project ID. Client components use a single Zustand store.

```mermaid
flowchart LR
  Workspace --> Store
  Workspace --> Simulator
  Simulator -->|callbacks| Workspace
  Store -->|analysis| Client[intelligenceClient]
  Client --> Actions[Next Server Actions]
  Actions --> Mock
  Actions -->|live analysis| Groq
  Groq --> Extraction --> ProjectBuilder --> Actions
  Store --> Domain
  Store --> Browser[localStorage]
```

The initial Frame effect restores projects after hydration. Routes wait for both hydration and ID selection. A subscription serializes projects only on domain changes. Invalid or obsolete data disables writes for this session to preserve existing bytes. Copy work before clearing damaged site data. Tabs apply project changes under an origin-wide Web Lock, retaining the version 1 storage format. Storage events refresh other projects. A conflicting change pauses writes and preserves the local draft for copying until reload. Use a secure context with Web Locks for persistence. Server persistence is opt-in via Client review below.

Analysis is validated server-side, then parsed when entering the store. Direct answers use local domain logic. Contextual review uses a bounded Server Action and requires explicit local approval. Live simulations use deterministic templates attached during analysis. See [Phase 2](PHASE_2_HANDOFF.md) and [deployment](DEPLOYMENT.md). The simulator owns step navigation. Its selected option lives in transient UI. Approval clones one project and publishes one validated update. Derived readiness and exports always read canonical state.

## Client review

The editable project stays in the freelancer's browser. Share brief sends the saved project to the app for validation. Only a snapshot of client-facing fields and the subsequent response log are stored. Review the text before sharing. Any sensitive information included in visible fields will be visible to recipients.

Each link is independent. A client opens /review with a random capability in the URL fragment. The browser submits it in a JSON POST. Never log request bodies. Only token hashes are stored on the server. Anyone with a client link can act as a reviewer. Reviewer names are self-reported. Revoke forwarded links in Share brief. Revocation disables future client requests and retains the owner's history. It cannot retract previously viewed copies. Owner keys live in the creating browser's local storage. Revoke before deleting the local project or clearing storage.

Use Refresh review to retrieve responses. Review answers manually in the workspace, update the draft, then share a new version. Votes do not transfer across versions. Once scope is resolved and all items are approved, explicit final approval freezes the version. Review events use server timestamps and conditional writes to prevent stale responses from overwriting newer ones.

### Deployment

- In development without Supabase settings, a single Next dev process writes ignored .briefready-reviews files. Use synthetic data only.
- For production, run [the migration](client-review.sql) once in a dedicated Supabase project. Set SUPABASE_URL (project root HTTPS URL) and SUPABASE_SERVICE_ROLE_KEY (server-only Supabase secret key dedicated to this deployment or legacy service_role JWT) in the deployment environment and redeploy. Never expose the key with NEXT_PUBLIC. Use separate databases for preview and production. Without these settings sharing returns 503. Local editing remains available.
- Serve over HTTPS. Rate-limit POST /api/review at the host before public rollout since anonymous users can create shares. Agree on a retention policy. There is no automatic deletion.
- Verify using a synthetic project. Open a link in a private window, submit a response, refresh the owner view and verify that the response survives a restart. Revoke it and confirm private-window reload denies access. Check that the anonymous database role cannot read reviews.
