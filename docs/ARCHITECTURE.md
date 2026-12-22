# Architecture
One Next application keeps deployment and the contract boundary together. Routes pass only the project ID. Client components use a single Zustand store.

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

The initial Frame effect restores projects after hydration. Routes wait for both hydration and ID selection. A subscription serializes projects only on domain changes. Invalid or obsolete data disables writes for this session to preserve existing bytes. Copy work before clearing damaged site data. Parallel tabs are last-writer-wins. No server persistence.

Analysis is validated server-side, then parsed when entering the store. Direct answers use local domain logic. The other two Server Actions are replacement seams for later phases. The simulator owns step navigation. Its selected option lives in transient UI. Approval clones one project and publishes one validated update. Derived readiness and exports always read canonical state.
