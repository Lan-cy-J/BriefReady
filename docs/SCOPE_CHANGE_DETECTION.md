# Intelligent scope change detection

## Setup and walkthrough

Use Node 24, npm install and npm run dev. AI_MODE=mock enables a limited deterministic demo. For semantic analysis use AI_MODE=live and the existing server-only GROQ_API_KEY. Leave both Supabase settings absent for single-process local development with synthetic data. Production uses the existing review database and server settings. No new migration or dependency is required.

Resolve a brief with payment links, share through Share brief, approve every item as the client and explicitly agree. Return to the creating browser and open Analyse scope change. Select the agreement and request direct checkout instead of payment links. Expand the changes, inspect the combined projection and accept or reject each suggestion. Create revised draft, resolve new questions and share again for fresh approval. The prior link remains independent.

## Boundaries

The review POST baseline command verifies the owner capability, revocation and terminal agreement. The model receives only bounded client-facing rows and the message. Application code resolves indexed references, validates exact quotes and computes impact. The shared revise transition runs on a private clone for preview and application. The workspace rereads the agreement before saving. Local scopeReviews retain proposals, reviewer choices and outcomes under the existing version 1 project storage and Web Lock checks. Sharing omits this private history.

## Verification and limitations

Run npm run lint, npm run build, npm run typecheck and npm test -- --maxWorkers=1. Focused cases live in scopeChange.test.ts and review.test.ts. Verify replay after reload, stale draft rejection and owner access in a dedicated preview environment.

Mock matching uses keywords. Live output requires human review. Analysis accepts up to 5,000 message characters, 40,000 serialized context characters and 12 proposals. Payment switches require a unique supported alternative. Resolve unsupported workflow changes through Questions. Historical deliverables have only titles. Resolve duplicate matches explicitly. Browser-local history needs the original browser data. Never share credentials or use real client data for local testing.

## Integration for Lancy

Merge the feature branch into main through the PR. It is independent of simulator PR #14. Preserve the owner-only baseline action and the scopeReviews omission on share. Run the walkthrough against a disposable hosted review before release, checking the original agreement and the newly shared version separately.
