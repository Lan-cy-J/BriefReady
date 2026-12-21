import { create } from "zustand";
import {
  project,
  type Project,
  type ProjectUIState,
  type Requirement,
  type Deliverable,
  type ClarificationResult,
  type ScopeImpact,
} from "@/shared/contracts";
import {
  AnalysisFailure,
  intelligenceClient,
} from "@/shared/services/intelligenceClient";
import { answer } from "@/shared/domain/decisions";
import { reconcile } from "@/shared/domain/dependencies";
import { activeProject } from "./selectors";
import { restore, key, serialize } from "./persistence";
type Edit = (id: string, value: string) => void;
type Select = (id: string) => void;
interface Store {
  projects: Project[];
  ui: ProjectUIState;
  hydrated: boolean;
  storageError: boolean;
  hydrate: () => void;
  createProject: (p: Project) => string;
  applyAnalysis: (p: Project) => string;
  loadProject: Select;
  setActiveProject: Select;
  renameProject: Edit;
  duplicateProject: (id: string) => string;
  deleteProject: Select;
  getRecentProjects: () => Project[];
  analyseRequest: (source: string) => Promise<string | undefined>;
  setAnalysisError: Select;
  clearAnalysisError: () => void;
  selectRequirement: Select;
  updateRequirement: Edit;
  addRequirement: (r: Requirement) => void;
  excludeRequirement: Edit;
  restoreRequirement: Select;
  selectQuestion: Select;
  answerQuestion: Edit;
  skipQuestion: Select;
  reopenQuestion: Select;
  applyClarificationResult: (result: ClarificationResult) => void;
  openSimulator: Select;
  closeSimulator: () => void;
  selectSimulationAlternative: Select;
  previewWorkflowImpact: () => ScopeImpact | undefined;
  approveWorkflow: () => void;
  addDeliverable: (d: Deliverable) => void;
  updateDeliverable: Edit;
  toggleDeliverable: Select;
  removeDeliverable: Select;
  updateObjective: Select;
  updateProjectTitle: Select;
  updateBriefSection: (
    key: "objective" | "acceptanceCriteria",
    value: string,
  ) => void;
  setPanel: (panel: ProjectUIState["activePanel"]) => void;
}
const initial: ProjectUIState = { loading: false, activePanel: "Brief" };
const now = () => new Date().toISOString();
export const useProjectStore = create<Store>((set, get) => {
  const ui = (patch: Partial<ProjectUIState>) =>
    set((s) => ({ ui: { ...s.ui, ...patch } }));
  function edit(fn: (p: Project) => void | false, id = get().ui.activeId) {
    const current = get().projects.find((p) => p.id === id);
    if (!current) return;
    const draft = structuredClone(current);
    draft.revision++;
    draft.updatedAt = now();
    if (fn(draft) === false) return;
    const next = project.parse(draft);
    set((s) => ({ projects: s.projects.map((p) => (p.id === id ? next : p)) }));
  }
  function loadProject(id: string) {
    const p = get().projects.find((p) => p.id === id),
      q =
        p?.questions.find((q) => q.status === "pending") ??
        p?.questions.find((q) => q.status !== "inactive");
    set({
      ui: {
        ...initial,
        activeId: id,
        activeQuestionId: q?.id,
        selectedRequirementId: q?.requirementId,
      },
    });
  }
  function createProject(data: Project) {
    const id = crypto.randomUUID(),
      stamp = now();
    const p = project.parse({
      ...data,
      id,
      createdAt: stamp,
      updatedAt: stamp,
    });
    set((s) => ({ projects: [p, ...s.projects] }));
    loadProject(id);
    return id;
  }
  const active = () => activeProject(get());
  const simulation = () =>
    active()?.simulations.find((s) => s.id === get().ui.activeSimulationId);
  const alternative = () =>
    simulation()?.alternatives.find((a) => a.id === get().ui.alternativeId);
  const closeSimulator = () =>
    ui({ activeSimulationId: undefined, alternativeId: undefined });
  function changeRequirement(id: string, fn: (r: Requirement) => void) {
    edit((p) => {
      const r = p.requirements.find((r) => r.id === id);
      if (!r) return false;
      fn(r);
      r.updatedAt = p.updatedAt;
      reconcile(p);
    });
  }
  return {
    projects: [],
    ui: initial,
    hydrated: false,
    storageError: false,
    hydrate() {
      if (get().hydrated) return;
      try {
        set({ projects: restore(localStorage.getItem(key)), hydrated: true });
      } catch {
        set({ storageError: true, hydrated: true });
      }
    },
    createProject,
    applyAnalysis: createProject,
    loadProject,
    setActiveProject: loadProject,
    renameProject: (id, title) => {
      if (title.trim())
        edit((p) => {
          p.title = title;
        }, id);
    },
    duplicateProject(id) {
      const p = get().projects.find((p) => p.id === id)!;
      return createProject({ ...p, title: p.title + " (copy)" });
    },
    deleteProject(id) {
      set((s) => ({
        projects: s.projects.filter((p) => p.id !== id),
        ui: s.ui.activeId === id ? initial : s.ui,
      }));
    },
    getRecentProjects: () =>
      [...get().projects].sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt),
      ),
    async analyseRequest(originalRequest) {
      if (get().ui.loading) return;
      ui({ loading: true, currentError: undefined });
      try {
        return createProject(
          await intelligenceClient.analyseRequest({ originalRequest }),
        );
      } catch (error) {
        get().setAnalysisError(
          error instanceof AnalysisFailure
            ? error.message
            : "Analysis unavailable. Please try again.",
        );
      }
    },
    setAnalysisError: (currentError) => ui({ currentError, loading: false }),
    clearAnalysisError: () => ui({ currentError: undefined }),
    setPanel: (activePanel) => ui({ activePanel }),
    selectRequirement(id) {
      const q = active()?.questions.find(
        (q) => q.requirementId === id && q.status !== "inactive",
      );
      ui({ selectedRequirementId: id, activeQuestionId: q?.id });
    },
    selectQuestion(id) {
      const q = active()?.questions.find((q) => q.id === id);
      if (q)
        ui({ activeQuestionId: id, selectedRequirementId: q.requirementId });
    },
    updateRequirement: (id, title) => {
      if (title.trim())
        changeRequirement(id, (r) => {
          r.title = title;
          r.origin = "reviewer";
        });
    },
    addRequirement: (r) =>
      edit((p) => {
        p.requirements.push(r);
      }),
    excludeRequirement: (id, reason) => {
      if (reason.trim())
        changeRequirement(id, (r) => {
          if (r.status !== "excluded") r.previousStatus = r.status;
          r.status = "excluded";
          r.exclusionReason = reason;
        });
    },
    restoreRequirement: (id) =>
      changeRequirement(id, (r) => {
        if (r.previousStatus) {
          r.status = r.previousStatus;
          delete r.exclusionReason;
          delete r.previousStatus;
        }
      }),
    answerQuestion: (id, value) => edit((p) => answer(p, id, value)),
    applyClarificationResult: (result) =>
      edit((p) => {
        if (
          !p.questions.some(
            (q) =>
              q.id === result.questionId &&
              q.requirementId === result.requirementId,
          )
        )
          return false;
        if (answer(p, result.questionId, result.answer) === false) return false;
        p.requirements.push(
          ...result.proposals.filter((r) => r.status === "missing"),
        );
        p.questions.push(...result.newQuestions);
        p.risks.push(...result.risks);
        p.deliverables.push(
          ...result.proposedDeliverables.map((d) => ({
            ...d,
            includedInScope: false,
          })),
        );
        for (const q of p.questions)
          if (result.deactivate.includes(q.id) && q.status !== "answered")
            q.status = "inactive";
      }),
    skipQuestion: (id) =>
      edit((p) => {
        const q = p.questions.find((q) => q.id === id);
        if (q?.status === "pending") q.status = "skipped";
      }),
    reopenQuestion(id) {
      if (
        active()?.questions.some((q) => q.id === id && q.status === "skipped")
      )
        edit((p) => {
          p.questions.find((q) => q.id === id)!.status = "pending";
        });
      get().selectQuestion(id);
    },
    openSimulator(id) {
      const s = active()?.simulations.find((s) => s.id === id);
      if (s)
        ui({ activeSimulationId: id, alternativeId: s.alternatives[0].id });
    },
    closeSimulator,
    selectSimulationAlternative: (alternativeId) => ui({ alternativeId }),
    previewWorkflowImpact: () => alternative()?.scopeImpact,
    approveWorkflow() {
      const s = simulation(),
        a = alternative();
      if (s && a) edit((p) => answer(p, s.questionId, a.proposedDecision, a));
      closeSimulator();
    },
    addDeliverable: (d) =>
      edit((p) => {
        p.deliverables.push(d);
      }),
    updateDeliverable: (id, title) =>
      edit((p) => {
        const d = p.deliverables.find((d) => d.id === id);
        if (d?.editable && title.trim()) d.title = title;
      }),
    toggleDeliverable: (id) =>
      edit((p) => {
        const d = p.deliverables.find((d) => d.id === id);
        if (d) d.checked = !d.checked;
      }),
    removeDeliverable: (id) =>
      edit((p) => {
        p.deliverables = p.deliverables.filter((d) => d.id !== id);
      }),
    updateObjective: (value) => get().updateBriefSection("objective", value),
    updateProjectTitle: (value) =>
      get().renameProject(get().ui.activeId!, value),
    updateBriefSection: (key, value) =>
      edit((p) => {
        p[key] = value;
      }),
  };
});
useProjectStore.subscribe((s, prev) => {
  if (prev.hydrated && s.projects !== prev.projects && !s.storageError) {
    try {
      localStorage.setItem(key, serialize(s.projects));
    } catch {
      useProjectStore.setState({ storageError: true });
    }
  }
});
