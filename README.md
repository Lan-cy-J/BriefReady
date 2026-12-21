# BriefReady
Try before you build. Project Nina · CodeWarriors India 2026 · Round 2

A local-first drafting desk for freelancers. Paste a request, review evidence and missing decisions, compare workflows, approve scope, edit the brief and copy it even with open questions.

## Run
Use Node 24 and npm 11 (tested on Windows). From the repository root run

```sh
npm install
npm run dev
```

Open http://localhost:3000. Select Bakery website → Analyse request → Payment workflow → Explore visually. Try both paths before approving. Refresh to resume. Projects live only in this browser and origin. Clearing site data loses them. URLs do not transfer data.

## Modes
No configuration needed. Optionally copy .env.example to .env.local. AI_MODE defaults to mock. Three exact samples yield demonstration data, all other text starts a manual draft. Requests reach a Next Server Action. Use synthetic examples when testing. No provider calls or authentication. Live mode fails explicitly. Groq SDK, credentials, semantic extraction, adaptive follow-ups and full prototype rendering are deferred.

## Commands
- npm run dev starts development.
- npm run lint checks src with Next and TypeScript rules.
- npm run typecheck checks strict TypeScript without emitting files.
- npm test runs Vitest once.
- npm run build produces the Next production app.
- npm start serves the production build.

## Map
src/app routes compose src/features/workspace. src/features/simulator consumes configuration and callbacks. src/features/intelligence holds Server Actions and mocks. src/shared owns contracts, fixtures, domain, services, utilities and store. src/components contains shared shell and UI. Start with [team ownership](docs/TEAM_WORKFLOW.md), [contracts](docs/DATA_CONTRACT.md) and [integration](docs/INTEGRATION.md).

## Deployment when authorised
Import the single repository into Vercel, choose Next.js with the root directory and default output, npm ci and npm run build. Set AI_MODE=mock. Keep keys unset. Verify anonymous access in a private window, including direct navigation and printing. Disable deployment protection for the intended judging URL only with owner approval. A new origin starts with empty history.
