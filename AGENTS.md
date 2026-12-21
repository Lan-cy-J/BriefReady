# BriefReady engineering guide
Project Nina is building a CodeWarriors India 2026 Round 2 tool for vague freelance requests. Judges need an immediate, public, login-free workflow. Preserve paste → structured draft → confirmed, unclear and missing items → exact quotes → checklist and specific questions → edit and copy. Never infer agreement. Keep unresolved items exportable. Protect source text, mark proposals, require explicit approval and preserve history. Non-software work must support textual review.

## Before editing
Inspect git status and existing code. Read src/shared/contracts/index.ts and its modules, docs/DATA_CONTRACT.md, docs/INTEGRATION.md and the assigned docs/tasks/MEMBER_N.md. Stay scoped. Preserve public interfaces and user changes. Do not modify another feature unless explicitly asked. Coordinate shared schema or dependency changes with the lead. Report required cross-module work clearly. These conventions allow explicitly authorised fixes.

## Ownership and entry points
- Member 1, docs/tasks/MEMBER_1.md, owns src/features/intelligence (analyseRequest, clarifyRequirement, generateSimulation), src/shared, src/app, src/components, configuration and deployment.
- Member 2, docs/tasks/MEMBER_2.md, owns src/features/workspace (LandingPage, Workspace with id).
- Member 3, docs/tasks/MEMBER_3.md, owns src/features/simulator (Simulator, SimulatorProps).
Use feature barrels only. The lead maintains src/tests. Add feature tests alongside features.

Next App Router, React, strict TS, Tailwind, shadcn-style Radix primitives, Motion, Lucide, Zustand, Zod and npm. Reuse src/app/globals.css and docs/DESIGN_SYSTEM.md. Avoid global redesign and unnecessary dependencies. Use the existing useProjectStore only. Never redefine shared entities, duplicate domain calculations or persist UI. Use selectors and typed actions. Preview is isolated. Domain updates run on private clones. Schemas and exact evidence checks protect boundaries.

AI_MODE=mock runs fixture demonstrations. Future live providers belong behind Server Actions. Never expose secrets in NEXT_PUBLIC variables, browser state, logs or fixtures. No fallback to demos on failure.

Sync main, use the assigned feature branch and submit scoped PRs with test evidence. Land agreed contracts first. Run npm install, npm run dev, npm run lint, npm run typecheck, npm test and npm run build as appropriate before finishing. Follow docs/TESTING.md. Do not publish or push without permission.
