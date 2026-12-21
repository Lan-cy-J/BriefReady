# Member 2 · Document experience
Branch feature/workspace. Own src/features/workspace only. Inspect AGENTS.md, docs/DESIGN_SYSTEM.md, docs/DATA_CONTRACT.md, src/shared/store/{selectors,useProjectStore}.ts and LandingPage.tsx, Workspace.tsx, components/{Brief,Questions,History}.tsx and format.ts in your feature. Preserve LandingPage and Workspace({id:string}). Request global token or contract changes from Member 1.

Today exact demo samples, basic editing, selection, history, copy, print and small-screen panel switching work. Analysis and suggestions are mock data. The product must keep unresolved briefs exportable.

1. Refine paste, length feedback and retry around analyseRequest. Keep demo and storage notices. Use getRecentProjects, renameProject, duplicateProject and deleteProject with confirmation.
2. Use activeProject, readinessScore, criticalBlockers, activeRisks, pendingQuestions and includedDeliverables. Support multiple evidence ranges, repeated words, no quote and keyboard selection via selectRequirement and selectQuestion. Preserve the source. Explain risk impact, recommendations and clarity weights.
3. Replace prompt editing with accessible inline controls. Use updateRequirement, updateObjective, updateBriefSection, updateDeliverable and toggleDeliverable. Make exclusions explicit with a reason. Keep custom drafts across navigation. Skip via skipQuestion and return via reopenQuestion. Separate answer selection from answerQuestion. Coordinate future applyClarificationResult with Member 1. Use openSimulator and the public simulator callbacks.
4. Refine developer and client outputs, clipboard fallback, print margins and page breaks. Test focus restoration, reduced motion and phone widths. Keep styles scoped.

Acceptance requires an edited checklist in copied output, visible unresolved questions, source highlights and reversible navigation after refresh. Test all samples plus custom input via npm run dev. Add RTL tests under the feature. Run npm run lint, npm run typecheck, npm test and npm run build.
