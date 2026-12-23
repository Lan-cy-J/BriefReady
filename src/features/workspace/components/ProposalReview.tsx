import { displayId } from "../format";
import { useState } from "react";
import type { Project, ProjectUIState } from "@/shared/contracts";
import {
  useProjectStore,
  activeProject,
  pendingQuestions,
} from "@/shared/store";
import { Button } from "@/components/ui/button";
import styles from "../workspace.module.css";

function Items({ label, items }: { label: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div>
      <h3>{label}</h3>
      <ul className="list-disc pl-5">
        {items.map((text, i) => (
          <li key={i}>{text}</li>
        ))}
      </ul>
    </div>
  );
}

export function ProposalReview({
  project,
  task,
  onDone,
}: {
  project: Project;
  task: NonNullable<ProjectUIState["clarification"]>;
  onDone: () => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const {
    retryClarification,
    rejectClarification,
    previewClarification,
    approveClarification,
  } = useProjectStore();
  const result = task.pending,
    proposal = result?.proposal;
  if (!result || !proposal)
    return (
      <div className={styles.review}>
        <p role={task.loading ? "status" : "alert"}>
          {task.loading
            ? "Reviewing your answer…"
            : (task.error ?? "Review unavailable.")}
        </p>
        <p className="whitespace-pre-wrap">{task.answer}</p>
        <div className="flex flex-wrap gap-2">
          {!task.loading && (
            <Button onClick={() => retryClarification()}>Retry</Button>
          )}
          <Button
            variant="outline"
            onClick={() => rejectClarification(task.requestId)}
          >
            {task.loading ? "Cancel review" : "Edit answer"}
          </Button>
        </div>
      </div>
    );

  const status = proposal.resolutionStatus;
  const note = status === "unresolved" || status === "partially_resolved";
  const conflict = status === "contradictory";
  const replace =
    conflict &&
    proposal.contradictions.length > 0 &&
    proposal.contradictions.every(
      (c) => c.requirementId === task.requirementId,
    );
  const blocked = conflict && !replace;
  const impact = blocked
    ? undefined
    : previewClarification(replace, selected)?.impact;
  const requirements = [...project.requirements, ...result.proposals];
  const title = (id: string) =>
    requirements.find((r) => r.id === id)?.title ?? id;
  const proposalId = proposal.proposalId;
  function approve() {
    approveClarification(proposalId, replace, selected);
    const state = useProjectStore.getState(),
      updated = activeProject(state);
    if (
      !updated ||
      updated.id !== project.id ||
      state.ui.clarification ||
      updated.revision === project.revision
    )
      return;
    onDone();
    const next = pendingQuestions(updated).find((q) =>
      impact?.newlyApplicableQuestions.some((x) => x.id === q.id),
    );
    if (next) state.selectQuestion(next.id);
  }
  return (
    <div className={styles.review}>
      <p className="label blue" role="status">
        Proposed · {status.replaceAll("_", " ")}
      </p>
      <div>
        <h3>Your answer</h3>
        <p className="whitespace-pre-wrap">{task.answer}</p>
      </div>
      <div>
        <h3>Interpretation · {displayId(project, task.questionId)}</h3>
        <p>{proposal.interpretation}</p>
      </div>
      {note && (
        <p className="notice">
          Saving this note keeps the current decision unchanged. Open questions
          stay open.
        </p>
      )}
      {proposal.contradictions.map((c, i) => (
        <div key={i} className="notice">
          <h3>
            Conflict · {displayId(project, c.requirementId)} ·{" "}
            {title(c.requirementId)}
          </h3>
          <div className="grid grid-cols-2 gap-3 my-2">
            <p>
              <b>Earlier</b>
              <br />
              {c.earlier}
            </p>
            <p>
              <b>New answer</b>
              <br />
              {c.conflicting}
            </p>
          </div>
          <p>{c.reason}</p>
          <p className="mt-2 font-semibold">{c.question}</p>
        </div>
      ))}
      <Items label="Assumptions" items={proposal.assumptions} />
      <Items
        label="Affected requirements"
        items={proposal.affectedRequirementIds.map(
          (id) => title(id) + " · " + displayId(project, id),
        )}
      />
      <Items
        label="Proposed updates"
        items={proposal.proposedUpdates.map(
          (u) => title(u.requirementId) + " — " + u.value,
        )}
      />
      <Items
        label="Proposed requirements"
        items={result.proposals.map((r) => r.title)}
      />
      <Items
        label="Suggested follow-up questions"
        items={result.newQuestions.map((q) => q.question + " " + q.rationale)}
      />
      <Items
        label="Questions to retire"
        items={result.deactivate.map(
          (id) => project.questions.find((q) => q.id === id)?.question ?? id,
        )}
      />
      <Items
        label="Potential risks"
        items={result.risks.map(
          (r) =>
            r.title +
            " (" +
            r.severity +
            ") — " +
            r.potentialImpact +
            " " +
            r.recommendedAction,
        )}
      />
      {!!result.proposedDeliverables.length && (
        <fieldset className="grid gap-2">
          <legend className="font-semibold mb-2">Optional deliverables</legend>
          {result.proposedDeliverables.map((d) => (
            <label key={d.id} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={selected.includes(d.id)}
                disabled={blocked || note}
                onChange={(e) =>
                  setSelected(
                    e.target.checked
                      ? [...selected, d.id]
                      : selected.filter((id) => id !== d.id),
                  )
                }
              />
              {d.title}
            </label>
          ))}
        </fieldset>
      )}
      {impact ? (
        <div className="grid gap-2 border-t border-[var(--border)] pt-3">
          <h3>
            {replace ? "If replaced" : "Projected readiness"} ·{" "}
            {impact.current.score}% → {impact.projected.score}%
          </h3>
          <p>
            {impact.projected.criticalBlockers.length} critical blockers after
            this change
          </p>
          <Items
            label="Newly resolved"
            items={impact.resolvedRequirements.map((r) => r.title)}
          />
          <Items
            label="Added to scope"
            items={impact.addedDeliverables.map((d) => d.title)}
          />
          <Items
            label="Removed from scope"
            items={impact.removedDeliverables.map((d) => d.title)}
          />
        </div>
      ) : (
        <p role="alert">
          {blocked
            ? "Review the conflicting requirement separately before retrying."
            : "Preview unavailable. Retry before approving."}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {impact ? (
          <Button onClick={approve}>
            {replace
              ? "Replace previous decision"
              : note
                ? "Save note"
                : "Approve proposal"}
          </Button>
        ) : (
          <Button onClick={() => retryClarification()}>Retry</Button>
        )}
        <Button
          variant="outline"
          onClick={() => rejectClarification(proposalId)}
        >
          Reject proposal
        </Button>
      </div>
    </div>
  );
}
