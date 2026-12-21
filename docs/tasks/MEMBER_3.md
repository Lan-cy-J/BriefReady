# Member 3 · Workflow simulator
Branch feature/simulator. Own src/features/simulator only. Read AGENTS.md, docs/DATA_CONTRACT.md, src/shared/contracts/simulator.ts, src/shared/fixtures/{bakery,fitness}.ts, src/shared/domain/{decisions,dependencies}.ts, Simulator.tsx, components/Prototype.tsx and workflows/impact.ts. Coordinate new shared fields with Member 1. Keep store mutations and workspace rendering outside your module.

Today SimulatorProps passes simulation, alternativeId, onSelect(id), onClose() and onApprove(). The placeholder advances through ordered screens with mock inputs. Bakery supports link and cart. Fitness offers instant and reviewed booking. No transactions occur.

1. Replace Prototype with a typed allowlist keyed by Screen.componentType. Validate per-screen props and action targets. Never execute generated code, render HTML or collect real credentials. Keep step history, selections, mock form values and back/reset local. Use projectContext for products, packages or sessions.
2. Build reusable product, basket, checkout, payment, confirmation and approval screens. Cover approval before a payment link and integrated checkout. Add calendar, slot, booking and wait states. Extend to login/signup, enquiry form and message preview, admin and content editing. Propose fixture payloads to the lead.
3. Compare relative complexity, proposed deliverables, new decisions, dependencies, assumptions, risks and displaced items. Keep activation IDs consistent with dependency conditions. No prices or delivery promises. Use onSelect for previews, onClose on dismissal, onApprove once on explicit acceptance. Leave reconciliation to the shared domain.
4. Add feature-local RTL tests for navigation, invalid configuration, keyboard dismissal, context changes, callback counts and isolation. Check repeated approval, branch switching, retained manual edits and mobile scrolling against the real workspace.

Acceptance requires both bakery routes to work without side effects before approval, correct checklist effects after it and no simulation dependency for branding. Verify via npm run dev, npm run lint, npm run typecheck, npm test and npm run build.
