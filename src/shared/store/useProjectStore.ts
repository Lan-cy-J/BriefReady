import { create } from "zustand";
import {
  project,
  type Project,
  type CombinedSelection,
  type ProjectUIState,
  type Requirement,
  type Deliverable,
  type ClarificationResult,
} from "@/shared/contracts";
import {
  AnalysisFailure,
  intelligenceClient,
} from "@/shared/services/intelligenceClient";
import { previewWorkflowImpact as projectImpact } from "@/shared/domain/preview";
import { clarificationFor } from "@/shared/domain/context";
import {
  checkProposal,
  previewProposal,
  applyProposal,
  stale,
} from "@/shared/domain/proposals";
import {
  canRestoreRequirement,
  startReview,
  finishReview,
} from "@/shared/domain/exclusions";
import { answer } from "@/shared/domain/decisions";
import { currentAlternative } from "../domain/workflowOptions";
import { applyCombinedWorkflow } from "../domain/combined";
import { currentScope, syncObjective } from "@/shared/domain/scope";
import { reconcile } from "@/shared/domain/dependencies";
import { activeProject } from "./selectors";
import {
  restore,
  key,
  serialize,
  sameRecord,
  mergeChanges,
} from "./persistence";
type Edit = (id: string, value: string) => void;
type Select = (id: string) => void;
import { revise, type Agreement } from "../domain/scopeChanges";
import type { ChangeSet } from "../contracts/scopeChange";
interface Store {
  saveScope: (s: ChangeSet, a?: Agreement) => void;
  projects: Project[];
  ui: ProjectUIState;
  hydrated: boolean;
  storageError: boolean;
  saving: boolean;
  conflict: boolean;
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
  startReconsideration: Select;
  cancelReconsideration: Select;
  approveReconsideration: Edit;
  selectQuestion: Select;
  answerQuestion: (id: string, value: string, optionId?: string) => void;
  skipQuestion: Select;
  reopenQuestion: Select;
  requestClarification: (questionId: string, answer: string) => Promise<void>;
  retryClarification: () => Promise<void>;
  previewClarification: (
    replace?: boolean,
    include?: string[],
  ) => ReturnType<typeof previewProposal> | undefined;
  rejectClarification: Select;
  approveClarification: (
    proposalId: string,
    replace?: boolean,
    include?: string[],
  ) => void;
  applyClarificationResult: (result: ClarificationResult) => void;
  openSimulator: Select;
  closeSimulator: () => void;
  selectSimulationAlternative: Select;
  previewWorkflowImpact: () => ReturnType<typeof projectImpact>;
  approveWorkflow: () => void;
  approveCombinedWorkflow: (
    selection: CombinedSelection,
    signal?: AbortSignal,
  ) => Promise<void>;
  addDeliverable: (d: Deliverable) => void;
  updateDeliverable: Edit;
  toggleDeliverable: Select;
  removeDeliverable: Select;
  resetObjective: () => void;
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
    syncObjective(draft);
    const next = project.parse(draft);
    set((s) => ({
      projects: s.projects.map((p) => (p.id === id ? next : p)),
      ui:
        s.ui.clarification && s.ui.clarification.projectId === id
          ? {
              ...s.ui,
              clarification: {
                ...s.ui.clarification,
                loading: false,
                pending: undefined,
                error: stale,
                requestId: crypto.randomUUID(),
              },
            }
          : s.ui,
    }));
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
    if (p.requirements.length) syncObjective(p);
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
  function changeRequirement(
    id: string,
    fn: (r: Requirement, p: Project) => void | false,
  ) {
    edit((p) => {
      const r = p.requirements.find((r) => r.id === id);
      if (!r) return false;
      if (fn(r, p) === false) return false;
      r.updatedAt = p.updatedAt;
      reconcile(p);
    });
  }
  function fail(requestId: string, error: string, retryAt?: number) {
    const state = get().ui.clarification;
    if (state?.requestId === requestId)
      ui({
        clarification: {
          ...state,
          loading: false,
          pending: undefined,
          error,
          retryAt,
        },
      });
  }
  return {
    projects: [],
    ui: initial,
    hydrated: false,
    storageError: false,
    saving: false,
    conflict: false,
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
      return createProject({
        ...p,
        scopeReviews: undefined,
        title: p.title + " (copy)",
      });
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
      const { loading, retryAt } = get().ui;
      if (loading) return;
      if (retryAt && retryAt > Date.now()) {
        ui({
          currentError:
            "Please retry in " +
            Math.ceil((retryAt - Date.now()) / 1000) +
            " seconds.",
        });
        return;
      }
      const analysisRequestId = crypto.randomUUID();
      ui({
        loading: true,
        currentError: undefined,
        analysisRequestId,
        retryAt: undefined,
      });
      try {
        const data = await intelligenceClient.analyseRequest({
          originalRequest,
        });
        if (get().ui.analysisRequestId === analysisRequestId)
          return createProject(data);
      } catch (error) {
        if (get().ui.analysisRequestId !== analysisRequestId) return;
        const failure = error instanceof AnalysisFailure ? error : undefined;
        ui({
          loading: false,
          analysisRequestId: undefined,
          currentError:
            failure?.message ?? "Analysis unavailable. Please try again.",
          retryAt: failure?.retryAfterMs
            ? Date.now() + failure.retryAfterMs
            : undefined,
        });
      }
    },
    setAnalysisError: (currentError) =>
      ui({ currentError, loading: false, analysisRequestId: undefined }),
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
        changeRequirement(id, (r, p) => {
          for (const d of p.deliverables) {
            if (
              d.origin === "client_request" &&
              d.relatedRequirementIds.length === 1 &&
              d.relatedRequirementIds[0] === id &&
              !d.alternativeId &&
              !d.parentDecisionId &&
              d.title === r.title
            )
              d.title = title;
          }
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
          if (r.status === "excluded" || !r.applicability) return false;
          r.previousStatus = r.status;
          r.status = "excluded";
          r.exclusionReason = reason;
        });
    },
    restoreRequirement: (id) =>
      changeRequirement(id, (r) => {
        if (!canRestoreRequirement(r)) return false;
        r.status = r.previousStatus!;
        delete r.exclusionReason;
        delete r.previousStatus;
      }),
    startReconsideration: (id) => edit((p) => startReview(p, id)),
    cancelReconsideration: (qid) => edit((p) => finishReview(p, qid)),
    approveReconsideration: (qid, title) =>
      edit((p) => finishReview(p, qid, title)),
    answerQuestion: (id, value, optionId) =>
      edit((p) => {
        if (answer(p, id, value, undefined, optionId) === false) return false;
      }),
    async requestClarification(questionId, value) {
      const p = active(),
        q = p?.questions.find((x) => x.id === questionId);
      if (!p || !q) return;
      const last = get().ui.clarification;
      if (
        last?.loading &&
        last.questionId === questionId &&
        last.answer === value &&
        last.revision === p.revision
      )
        return;
      const requestId = crypto.randomUUID();
      const state = {
        requestId,
        questionId,
        answer: value,
        projectId: p.id,
        revision: p.revision,
        requirementId: q.requirementId,
      };
      if (last?.retryAt && last.retryAt > Date.now()) {
        ui({
          clarification: {
            ...state,
            loading: false,
            retryAt: last.retryAt,
            error: last.error,
          },
        });
        return;
      }
      ui({ clarification: { ...state, loading: true } });
      try {
        const input = clarificationFor(p, questionId, value);
        const pending = await intelligenceClient.clarifyRequirement(input);
        if (get().ui.clarification?.requestId !== requestId) return;
        const latest = active();
        if (
          !latest ||
          latest.id !== p.id ||
          latest.revision !== p.revision ||
          pending.questionId !== questionId ||
          pending.requirementId !== q.requirementId ||
          pending.answer !== value
        )
          return fail(requestId, stale);
        checkProposal(latest, pending);
        previewProposal(latest, pending);
        ui({ clarification: { ...state, loading: false, pending } });
      } catch (e) {
        fail(
          requestId,
          e instanceof AnalysisFailure
            ? e.message
            : e instanceof Error && e.message === stale
              ? stale
              : "Check your answer and retry this question.",
          e instanceof AnalysisFailure && e.retryAfterMs
            ? Date.now() + e.retryAfterMs
            : undefined,
        );
      }
    },
    async retryClarification() {
      const task = get().ui.clarification;
      if (task && active()?.id === task.projectId)
        await get().requestClarification(task.questionId, task.answer);
    },
    previewClarification(replace, include) {
      const p = active(),
        task = get().ui.clarification;
      if (p && task?.pending && p.revision === task.revision) {
        try {
          return previewProposal(p, task.pending, replace, include);
        } catch {
          return;
        }
      }
    },
    rejectClarification(id) {
      const task = get().ui.clarification;
      if (
        task &&
        (task.requestId === id || task.pending?.proposal?.proposalId === id)
      )
        ui({ clarification: undefined });
    },
    approveClarification(id, replace, include) {
      const p = active(),
        task = get().ui.clarification;
      if (!p || !task?.pending || task.pending.proposal?.proposalId !== id)
        return;
      try {
        const next = applyProposal(p, task.pending, replace, include);
        set((s) => ({
          projects: s.projects.map((x) => (x.id === next.id ? next : x)),
          ui: { ...s.ui, clarification: undefined },
        }));
      } catch {
        fail(
          task.requestId,
          p.revision !== task.revision
            ? stale
            : "Resolve any conflicting decisions before retrying.",
        );
      }
    },
    applyClarificationResult: (result) => {
      if (result.proposal)
        return get().approveClarification(result.proposal.proposalId);
      edit((p) => {
        if (
          !p.questions.some(
            (q) =>
              q.id === result.questionId &&
              q.requirementId === result.requirementId,
          )
        )
          return false;
        const outcome = answer(p, result.questionId, result.answer);
        if (outcome === false) return false;
        if (outcome === "note") return;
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
      });
    },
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
        ui({
          activeSimulationId: id,
          alternativeId: (currentAlternative(active()!, s) ?? s.alternatives[0])
            .id,
        });
    },
    closeSimulator,
    selectSimulationAlternative: (alternativeId) => ui({ alternativeId }),
    previewWorkflowImpact: () => {
      const p = active(),
        a = alternative();
      return p && a ? projectImpact(p, a) : undefined;
    },
    saveScope(s, a) {
      const p = active();
      if (
        !p ||
        p.id !== s.projectId ||
        p.revision !== s.revision ||
        p.scopeReviews?.some((x) => x.id === s.id && x.finished)
      )
        throw Error("Draft changed. Analyse again.");
      if (
        a &&
        (JSON.stringify(p.scopeReviews?.find((x) => x.id === s.id)) !==
          JSON.stringify(s) ||
          s.changes.some(
            (c) =>
              (c.kind !== "no_change" && c.choice === "pending") ||
              (c.choice === "accepted" &&
                (c.conflict || c.kind === "contradiction") &&
                !c.confirmedConflict),
          ))
      )
        throw Error("Review changed. Check your selections.");
      const next = a
        ? revise(p, s, a).next
        : project.parse({
            ...p,
            scopeReviews: [
              ...(p.scopeReviews ?? []).filter((x) => x.id !== s.id),
              s,
            ],
          });
      set((state) => ({
        projects: state.projects.map((x) => (x.id === p.id ? next : x)),
      }));
    },
    async approveCombinedWorkflow(selection, signal) {
      const current = active();
      if (!current) throw Error("Reopen the project.");
      const next = applyCombinedWorkflow(current, selection, now());
      if (next.revision === current.revision) return;
      const commit = () => {
        signal?.throwIfAborted();
        const state = get();
        if (active() !== current || state.storageError || state.conflict)
          throw Error(
            "Draft changed or storage unavailable. Reload and review again.",
          );
        const projects = state.projects.map((x) => (x === current ? next : x));
        // Save under the same lock as ordinary edits, before publishing to
        // subscribers. A failed write leaves the entire in-memory draft intact.
        if (state.hydrated) {
          const merged = mergeChanges(
            restore(localStorage.getItem(key)),
            state.projects,
            projects,
          );
          if (!merged)
            throw Error(
              "Draft changed in another tab. Reload before approving.",
            );
          localStorage.setItem(key, serialize(merged));
        }
        syncing = true;
        try {
          set({
            projects,
            ui: {
              ...state.ui,
              clarification: undefined,
              activePanel: "Brief",
              activeSimulationId: undefined,
              alternativeId: undefined,
            },
          });
        } finally {
          syncing = false;
        }
      };
      if (get().hydrated) await navigator.locks.request(key, commit);
      else commit();
    },
    approveWorkflow() {
      const s = simulation(),
        a = alternative();
      if (s && a)
        edit((p) => {
          if (answer(p, s.questionId, a.proposedDecision, a) === false)
            return false;
        });
      closeSimulator();
    },
    addDeliverable: (d) =>
      edit((p) => {
        p.deliverables.push(d);
      }),
    updateDeliverable: (id, title) =>
      edit((p) => {
        const d = p.deliverables.find((d) => d.id === id);
        if (d?.editable && title.trim()) {
          d.title = title;
          d.origin = "reviewer";
        }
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
    resetObjective: () =>
      edit((p) => {
        delete p.reviewedScope;
      }),
    updateObjective: (value) => get().updateBriefSection("objective", value),
    updateProjectTitle: (value) =>
      get().renameProject(get().ui.activeId!, value),
    updateBriefSection: (key, value) =>
      edit((p) => {
        if (key === "objective") {
          p.originalObjective ??= p.objective;
          p.reviewedScope = currentScope(p);
        }
        p[key] = value;
      }),
  };
});
// An immediate reload can cancel a queued Web Lock before it reaches storage.
function warnDuringSave(event: BeforeUnloadEvent) {
  event.preventDefault();
  event.returnValue = true;
}
let pendingWrites = 0;
let syncing = false;
function refresh() {
  const state = useProjectStore.getState();
  if (!state.hydrated || state.storageError || pendingWrites) return;
  try {
    const projects = restore(localStorage.getItem(key));
    if (serialize(projects) === serialize(state.projects)) return;
    // Don't swap the record underneath an open editor, proposal or preview.
    const current = activeProject(state);
    const remote = projects.find((p) => p.id === current?.id);
    if (
      current &&
      window.location.pathname.startsWith("/project/") &&
      !sameRecord(current, remote)
    ) {
      useProjectStore.setState({ conflict: true, storageError: true });
      return;
    }
    syncing = true;
    useProjectStore.setState({ projects });
  } catch {
    useProjectStore.setState({ storageError: true });
  } finally {
    syncing = false;
  }
}
export function listenForChanges() {
  const onStorage = (event: StorageEvent) => {
    if (event.key === key || event.key === null) refresh();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener("pageshow", refresh);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("pageshow", refresh);
  };
}

useProjectStore.subscribe((s, prev) => {
  if (
    syncing ||
    !prev.hydrated ||
    s.projects === prev.projects ||
    s.storageError
  )
    return;
  if (!pendingWrites++ && typeof window !== "undefined")
    window.addEventListener("beforeunload", warnDuringSave);
  useProjectStore.setState({ saving: true });
  async function persist() {
    try {
      await navigator.locks.request(key, () => {
        if (useProjectStore.getState().storageError) return;
        const merged = mergeChanges(
          restore(localStorage.getItem(key)),
          prev.projects,
          s.projects,
        );
        if (!merged) {
          useProjectStore.setState({ storageError: true, conflict: true });
          return;
        }
        localStorage.setItem(key, serialize(merged));
      });
    } catch {
      useProjectStore.setState({ storageError: true });
    } finally {
      if (!--pendingWrites) {
        if (typeof window !== "undefined")
          window.removeEventListener("beforeunload", warnDuringSave);
        useProjectStore.setState({ saving: false });
        refresh();
      }
    }
  }
  void persist();
});
