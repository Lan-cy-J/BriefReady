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

The initial Frame effect restores projects after hydration. Routes wait for both hydration and ID selection. A subscription serializes projects only on domain changes. Invalid or obsolete data disables writes for this session to preserve existing bytes. Copy work before clearing damaged site data. Tabs apply project changes under an origin-wide Web Lock, retaining the version 1 storage format. Storage events refresh other projects. A conflicting change pauses writes and preserves the local draft for copying until reload. Use a secure context with Web Locks for persistence. No server persistence.

Analysis is validated server-side, then parsed when entering the store. Direct answers use local domain logic. Contextual review uses a bounded Server Action and requires explicit local approval. Live simulations use deterministic templates attached during analysis. See [Phase 2](PHASE_2_HANDOFF.md) and [deployment](DEPLOYMENT.md). The simulator owns step navigation. Its selected option lives in transient UI. Approval clones one project and publishes one validated update. Derived readiness and exports always read canonical state.
