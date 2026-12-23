# BriefReady on Vercel

## Before release

Finish the disclosure and review controls in [the handoff](PHASE_2_HANDOFF.md). Run `npm ci`, `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` with mock mode and no key. Use a synthetic request for live checks.

1. In Vercel import the GitHub repository. Choose the [Next.js preset](https://vercel.com/docs/frameworks/full-stack/nextjs), repository root `./`, production branch `main` and [Node.js 24.x](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions) to match local checks.
2. Keep the default framework output and npm lockfile install. Build with `npm run build`. Both `/` and `/project/[id]` need the Node runtime and Server Actions. Do not use static export. Allow function time for the 25-second provider budget plus startup, validation and response overhead.
3. Scope these variables to Production. Put the actual private key only in the server environment. Never prefix it with `NEXT_PUBLIC_`.

```dotenv
AI_MODE=live
GROQ_API_KEY=<private key>
GROQ_MODEL=openai/gpt-oss-120b
GROQ_FALLBACK_MODELS=openai/gpt-oss-20b,qwen/qwen3.8-27b
GROQ_TIMEOUT_MS=25000
```

4. Use `AI_MODE=mock` and omit the key for previews and development. Keep local overrides in ignored `.env.local`. Redeploy after environment changes. Verify the production URL in a signed-out browser without a Vercel login.

## Groq model selection and diagnostics

Analysis and adaptive clarification share the same server key and policy. With the default primary, omitting `GROQ_FALLBACK_MODELS` uses the order above. An empty value disables switching. For a different primary, explicitly list the desired fallbacks. Only the three [strict JSON Schema models](https://console.groq.com/docs/structured-outputs) shown above are eligible as fallbacks. Whitespace, duplicates, empty entries and unknown fallback names are ignored. Keep the primary compatible with strict output. GPT-OSS receives low reasoning effort and Qwen uses its default. Both paths retain local schema and evidence validation.

One operation has at most three SDK calls, including any retry or repair. Each allows up to 4,096 completion tokens. SDK retries are off. The entire operation shares one timeout (default 25 seconds, bounded to 1–60 seconds). A model-specific 429 cools down that model and permits the next one. Ambiguous or shared 429s stop the operation and block the warm instance for Retry-After, or 15 seconds without guidance. Model scope detection depends on provider error metadata or an explicit rate-limit message naming the current model. Do not plan capacity by adding model quotas together.

A temporary 503 can advance the chain. Unscoped retry guidance takes precedence over switching. Connectivity errors, HTTP 408 and other transient server failures allow one short same-model retry if time permits. Invalid output can use one repair within that budget. For analysis evidence failures on GPT-OSS 120B the repair uses Qwen 3.8 27B if configured and outside cooldown. Other repairs stay on the same model. Invalid input, credentials, permissions and rejected configuration never trigger switching. After live failure users can explicitly open a labelled prepared example for an exact sample only.

Inspect server-side `groq.attempt` events for operation, model, input/output/total tokens, elapsed milliseconds, fallback flag and safe error category. Evidence failures include a reason (quote_not_found, invalid_occurrence, unsupported_interpretation, incorrect_source_reference or invalid_offsets). Corrective calls carry corrective=true. Formatting recovery sets recovery=formatting and a served partial draft emits groq.recovery. Missing usage is null. Unrecognised primary names appear as `custom`. Aggregate by model and category. Check for evidence or validation errors even when HTTP calls succeed. Exact quotes do not guarantee correct interpretation. Verify open decisions and exclusions on synthetic examples before release. Disable switching with an empty fallback list if quality degrades.

## Smoke checks and recovery

- On preview run Bakery, exclude R-02, reload, copy and print. Only the exclusion should mention the catalogue row. Restore it. Approve checkout, switch to payment link, then switch back. Confirm saved edits. Check branding works without a simulator.
- On production confirm live disclosure before submitting. Send one short synthetic request with an explicit exclusion. Verify exact evidence, unresolved questions, no silent restoration and a reviewed clarification. Check DevTools for client-side keys, direct Groq requests or hydration errors. The browser should call only the app for analysis.
- A demo result suggests the wrong deployment environment. Missing key or access errors require checking production variable scope, key and model permissions. Invalid evidence or output requires review and explicit retry. For timeouts check function duration and try shorter text. A missing project on a different origin, browser or device is expected. Storage failures require copying work before clearing site data.

## Anonymous traffic

Treat [Server Actions as public endpoints](https://nextjs.org/docs/app/guides/data-security). The browser blocks duplicate analysis and observes retry deadlines. A warm provider instance rejects identical in-flight inputs, caps four concurrent operations and 30 starts per rolling minute, and observes [Groq retry guidance](https://console.groq.com/docs/rate-limits). Restarts and other instances have independent counters and cooldowns. These controls cannot enforce a per-user or deployment-wide budget.

Before public traffic, configure available ingress controls for bursts of POST requests on both routes, including project paths, and check the provider quota. Verify that ordinary judge navigation still works. If plan controls cannot enforce a shared budget, monitor aggregate 429s and load, restrict traffic if needed and expect quota exhaustion. Never log bodies, prompts, keys or raw provider errors. No remote project database or distributed limiter is installed.
