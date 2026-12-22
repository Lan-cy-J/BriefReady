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
With no configuration or `AI_MODE=mock`, three exact samples yield demonstrations. Other input starts a manual draft. Mock mode never calls Groq.

`npm install` includes the official groq-sdk. For live analysis set these server variables locally in .env.local or in the hosting environment and restart the server. Only the first two are required for live use.

```dotenv
AI_MODE=live
GROQ_API_KEY=<your private Groq key>
GROQ_MODEL=openai/gpt-oss-120b
GROQ_TIMEOUT_MS=25000
```

Run `npm run dev`, paste a synthetic request and select Analyse request. **Live mode sends every submitted request including examples to Groq**. The landing page currently displays fixed demo copy in both modes. Projects are saved locally. Review quotes and scope before copying. Never commit keys or use NEXT_PUBLIC for credentials. See [intelligence](src/features/intelligence/README.md) for safeguards and limitations.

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
