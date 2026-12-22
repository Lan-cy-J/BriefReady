import type { Project, Requirement, ProjectUIState } from "@/shared/contracts";
import { readiness } from "@/shared/domain/readiness";
export const activeProject = (s: { projects: Project[]; ui: ProjectUIState }) =>
  s.projects.find((p) => p.id === s.ui.activeId);
const byStatus = (status: Requirement["status"]) => (p: Project) =>
  p.requirements.filter((r) => r.applicability && r.status === status);
export const confirmedRequirements = byStatus("confirmed"),
  approvedRequirements = byStatus("approved"),
  unclearRequirements = byStatus("unclear"),
  missingRequirements = byStatus("missing"),
  excludedRequirements = byStatus("excluded");
export const pendingQuestions = (p: Project) =>
  p.questions.filter((q) => q.status === "pending" || q.status === "skipped");
export const activeRisks = (p: Project) =>
  p.risks.filter(
    (k) =>
      k.status === "open" &&
      k.relatedRequirementIds.some((id) =>
        p.requirements.some(
          (r) =>
            r.id === id &&
            r.applicability &&
            ["missing", "unclear"].includes(r.status),
        ),
      ),
  );
export const readinessScore = (p: Project) => readiness(p.requirements);
export const criticalBlockers = (p: Project) =>
  readinessScore(p).criticalBlockers;
export const includedDeliverables = (p: Project) =>
  p.deliverables.filter((d) => d.includedInScope);

export { previewWorkflowImpact } from "@/shared/domain/preview";
