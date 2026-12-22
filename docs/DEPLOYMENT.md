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
GROQ_TIMEOUT_MS=25000
```

4. Use `AI_MODE=mock` and omit the key for previews and development. Keep local overrides in ignored `.env.local`. Redeploy after environment changes. Verify the production URL in a signed-out browser without a Vercel login.

## Smoke checks and recovery

- On preview run Bakery, exclude R-02, reload, copy and print. Only the exclusion should mention the catalogue row. Restore it. Approve checkout, switch to payment link, then switch back. Confirm saved edits. Check branding works without a simulator.
- On production confirm live disclosure before submitting. Send one short synthetic request with an explicit exclusion. Verify exact evidence, unresolved questions, no silent restoration and a reviewed clarification. Check DevTools for client-side keys, direct Groq requests or hydration errors. The browser should call only the app for analysis.
- A demo result suggests the wrong deployment environment. Missing key or access errors require checking production variable scope, key and model permissions. Invalid evidence or output requires review and explicit retry. For timeouts check function duration and try shorter text. A missing project on a different origin, browser or device is expected. Storage failures require copying work before clearing site data.

## Anonymous traffic

Treat [Server Actions as public endpoints](https://nextjs.org/docs/app/guides/data-security). The browser blocks duplicate analysis and observes retry deadlines. A warm provider instance rejects identical in-flight inputs, caps four concurrent operations and 30 starts per rolling minute, and observes [Groq retry guidance](https://console.groq.com/docs/rate-limits). One operation can attempt two calls. Restarts and other instances have independent counters. These controls cannot enforce a per-user or deployment-wide budget.

Before public traffic, configure available ingress controls for bursts of POST requests on both routes, including project paths, and check the provider quota. Verify that ordinary judge navigation still works. If plan controls cannot enforce a shared budget, monitor aggregate 429s and load, restrict traffic if needed and expect quota exhaustion. Never log bodies, prompts, keys or raw provider errors. No remote project database or distributed limiter is installed.
