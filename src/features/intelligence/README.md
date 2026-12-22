# Intelligence · Member 1
The form calls the store once per submission. The client adapter uses submitAnalysis for serializable errors. Server Actions validate the unchanged source (1–5,000 UTF-16 code units) and select mock or a lazy server-only Groq provider. Live failure never selects a fixture. See [setup](../../../README.md).

The provider sends instructions and client data in separate messages. One [strict structured response](https://console.groq.com/docs/structured-outputs) describes title, category, objective and requirements. Every property is required. Nullable questions own proposed options, simulation family and optional risk. The model flags deliverables. The builder only includes confirmed ones and records explicit exclusions separately. Risks inherit evidence from their parent and optional additional one-based requirement references.

Open items with verbatim quotes become unclear. Missing items use null and occurrence zero. Other occurrences start at one and map to locate's zero-based argument. Project validation checks exact slices, IDs and links. The store calculates readiness via existing selectors. Exact quotes cannot guarantee that a paraphrase or classification is correct. Review the draft.

The SDK has automatic retries disabled. Each attempt allows 4,096 completion tokens. Both attempts and any delay share a single 1–60 second deadline (default 25 seconds). One additional attempt covers either invalid extraction or transient connectivity, 408 or 5xx with a short retry delay. Rate limits, timeouts and access errors return immediately. Long inputs may exhaust the output budget. Choose a model supporting strict JSON schema.

Explicit direct answers remain local. Contextual review uses submitClarification and the same bounded provider loop. Exact options bypass inference. The model supplies interpretation, focused follow-ups, risks, assumptions, proposed deliverable titles and indexed conflicts. Application code resolves references and builds the proposal. No inference writes scope. See [Phase 1B handoff](../../../docs/PHASE_1B_HANDOFF.md).

comparison.ts uses the existing question's simulation family, source signals and project context. templates.ts supplies all five deterministic paths. The project builder attaches their inactive requirements and questions. No second generation call is needed. The original two-field live generateSimulation action lacks context and remains unsupported. Existing mock lookup remains available.

See [deployment](../../../docs/DEPLOYMENT.md) for per-instance safeguards and remaining ingress controls. The action returns safe retryAfterMs timing when available. The store uses retryAt deadlines and ignores superseded requests. See [Phase 2](../../../docs/PHASE_2_HANDOFF.md) for UI integration.
