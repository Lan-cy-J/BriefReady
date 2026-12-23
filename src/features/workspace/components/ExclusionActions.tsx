import { useState } from "react";
import type {
  ClarificationQuestion,
  Project,
  Requirement,
} from "@/shared/contracts";
import {
  activeProject,
  canRestoreRequirement,
  reconsiderationQuestion,
  requiresReconsideration,
  useProjectStore,
} from "@/shared/store";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

export function ExclusionActions({
  project,
  requirement,
  onRestore,
}: {
  project: Project;
  requirement: Requirement;
  onRestore: () => void;
}) {
  const s = useProjectStore();
  const id = requirement.id;
  if (canRestoreRequirement(requirement))
    return (
      <Button
        size="sm"
        variant="ghost"
        onClick={() => {
          s.restoreRequirement(id);
          onRestore();
        }}
      >
        Restore
      </Button>
    );
  if (!requiresReconsideration(requirement)) return null;
  const question = reconsiderationQuestion(project, id);
  function review() {
    if (!question) s.startReconsideration(id);
    const updated = activeProject(useProjectStore.getState());
    if (updated?.id !== project.id) return;
    const pending = reconsiderationQuestion(updated, id);
    if (!pending) return;
    s.selectQuestion(pending.id);
    s.setPanel("Questions");
    requestAnimationFrame(() =>
      document.getElementById("revised-scope")?.focus(),
    );
  }
  return (
    <Button size="sm" variant="outline" onClick={review}>
      {question ? "Review exclusion" : "Reconsider"}
    </Button>
  );
}

export function Reconsideration({
  question,
  scope,
  onChange,
}: {
  question: ClarificationQuestion;
  scope: string;
  onChange: (value: string) => void;
}) {
  const s = useProjectStore();
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState(false);
  function finish(approve: boolean) {
    if (approve) {
      if (!agreed || !scope.trim()) return;
      s.approveReconsideration(question.id, scope.trim());
    } else {
      s.cancelReconsideration(question.id);
    }
    const project = activeProject(useProjectStore.getState());
    if (!project) return;
    if (reconsiderationQuestion(project, question.requirementId)) {
      setError(true);
      return;
    }
    onChange("");
    s.selectRequirement(question.requirementId);
    s.setPanel("Brief");
    requestAnimationFrame(() =>
      document.getElementById("requirement-" + question.requirementId)?.focus(),
    );
  }
  return (
    <div className="grid gap-3 mt-4">
      <label>
        Agreed new scope
        <Textarea
          id="revised-scope"
          className="mt-2"
          maxLength={2000}
          value={scope}
          onChange={(event) => {
            setError(false);
            setAgreed(false);
            onChange(event.target.value);
          }}
          placeholder="Describe what the client now wants included."
        />
      </label>
      <label className="flex items-start gap-2">
        <input
          type="checkbox"
          checked={agreed}
          onChange={(event) => setAgreed(event.target.checked)}
        />
        The client has agreed to this revised scope.
      </label>
      <small className="muted">
        Add any new checklist items separately. Check the objective and
        acceptance notes for outdated wording.
      </small>
      {error && (
        <p role="alert">
          The exclusion is unchanged. Enter a definite new scope and check that
          this review is still current.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={!agreed || !scope.trim()}
          onClick={() => finish(true)}
        >
          Approve revised scope
        </Button>
        <Button variant="outline" onClick={() => finish(false)}>
          Cancel reconsideration
        </Button>
      </div>
    </div>
  );
}
