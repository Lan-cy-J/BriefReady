# Member 1 · Intelligence and release
Branch feature/intelligence. Read AGENTS.md, docs/DATA_CONTRACT.md, src/shared/contracts/{intelligence,project,requirement}.ts, src/shared/services/intelligenceClient.ts, src/features/intelligence/{actions.ts,mock/index.ts}, src/shared/domain/{dependencies,decisions,readiness}.ts and src/shared/store/useProjectStore.ts. Own those files and integration. Coordinate changes with the two UI owners.

Mock mode retains the three fixtures and blank manual drafts. Phase 1A implements items 1 and 2 for live analysis. See docs/INTEGRATION.md for Phase 1B.

1. Add Groq SDK behind a server-only provider implementing IntelligenceClient. Keep Server Actions async and small. Use GROQ_API_KEY and configurable GROQ_MODEL (proposed openai/gpt-oss-120b). Keep AI_MODE=mock as default. For live mode check credentials, cap input, apply timeouts, bounded retries for transient failures and clear redacted errors for invalid JSON, rate limits and unavailable service. Never silently switch modes.
2. Ask for structured JSON, treat source as data, validate against schemas and compare originalRequest to the submitted text. Derive offsets locally, require exact repeated occurrences and reject fabricated or dangling references. Separate explicit requirements, vague phrases and absent decisions. Label proposals. Ground risks and provide specific questions with rationale.
3. Return narrow clarification deltas. Test stale revisions, dependency cycles, preserving reviewer edits and deactivating obsolete questions without erasing answers. Keep proposals outside approved scope. Generate allowlisted simulations only. Align actions with Member 2 before activating async clarification.
4. Refine weighted clarity and explanations with fixtures. Keep critical blockers visible. Evaluate Groq for evidence accuracy, latency and failure behaviour.

Acceptance requires npm run lint, npm run typecheck, npm test and npm run build. Add mocked provider integration tests for malformed responses, prompt-like input and provider outage. Smoke-test all categories via npm run dev with keys absent. Coordinate anonymous Vercel checks when release is authorised.
