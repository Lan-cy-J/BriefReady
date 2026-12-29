import { answerOptions } from "@/shared/domain/workflowOptions";
import { revisedQuestion } from "@/shared/domain/scope";
import { useRetryCountdown } from "../useRetryCountdown";
import { Reconsideration } from "./ExclusionActions";
import { displayId } from "../format";
import { useEffect, useRef, useState } from "react";

import { ProposalReview } from "./ProposalReview";
import { PanelsTopLeft, Copy } from "lucide-react";
import {
  activeProject,
  useProjectStore,
  pendingQuestions,
} from "@/shared/store";
import type { Project } from "@/shared/contracts";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
export function Questions({
  project: p,
  copy,
}: {
  project: Project;
  copy: () => void;
}) {
  const s = useProjectStore(),
    [drafts, set] = useState<
      Record<string, { text: string; optionId?: string }>
    >({});
  const list = p.questions.filter((q) => q.status !== "inactive"),
    q = list.find((x) => x.id === s.ui.activeQuestionId);
  const task = s.ui.clarification;
  const review =
    task && task.projectId === p.id && task.questionId === q?.id
      ? task
      : undefined;
  const seconds = useRetryCountdown(task?.retryAt);
  const draft = q ? drafts[q.id] : undefined;
  const answer = draft?.text.trim() ?? "";
  const options = q ? answerOptions(p, q) : [];
  const chosen = options.find((a) => a.id === draft?.optionId);
  const notes = p.decisions.filter(
    (d) =>
      d.requirementId === q?.requirementId &&
      (d.resolutionStatus === "unresolved" ||
        d.resolutionStatus === "partially_resolved"),
  );
  const sim = p.simulations.find((x) => x.questionId === q?.id);
  const pending = pendingQuestions(p);
  const previewTrigger = useRef<HTMLButtonElement>(null);
  const picker = useRef<HTMLSelectElement>(null);
  function afterApproval() {
    const state = useProjectStore.getState();
    const updated = activeProject(state);
    if (
      !q ||
      updated?.id !== p.id ||
      updated.revision === p.revision ||
      state.ui.activeQuestionId !== q.id
    )
      return;
    const approved = updated.decisions.some(
      (d) => d.questionId === q.id && d.revision === updated.revision,
    );
    if (!approved) return;
    set({ ...drafts, [q.id]: { text: "" } });
    const index = updated.questions.findIndex((x) => x.id === q.id);
    const remaining = [
      ...updated.questions.slice(index + 1),
      ...updated.questions.slice(0, index),
    ];
    const next =
      remaining.find(
        (x) => x.status === "pending" && !list.some((old) => old.id === x.id),
      ) ??
      remaining.find((x) => x.status === "pending") ??
      remaining.find((x) => x.status === "skipped");
    if (next) state.selectQuestion(next.id);
    picker.current?.focus();
  }
  const previewOpen = !!s.ui.activeSimulationId;
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !previewOpen) previewTrigger.current?.focus();
    wasOpen.current = previewOpen;
  }, [previewOpen]);
  return (
    <aside className="questions" aria-label="Clarifications">
      <div className="row label">
        <span>03 / Clarify</span>
        {pending.length} open
      </div>
      <label className="block mt-6">
        Review questions
        <select
          ref={picker}
          className="field mt-2"
          value={q?.id ?? ""}
          onChange={(e) => s.selectQuestion(e.target.value)}
        >
          <option disabled value="">
            Choose a question
          </option>
          {list.map((x) => (
            <option key={x.id} value={x.id}>
              {displayId(p, x.id)} · {x.status} ·{" "}
              {p.requirements.find((r) => r.id === x.requirementId)?.title}
            </option>
          ))}
        </select>
      </label>
      {q ? (
        <section key={q.id}>
          <hr />
          <div className="mono blue">
            {displayId(p, q.requirementId)} / {q.priority} priority
          </div>
          {q.answer && revisedQuestion(p, q.id) ? (
            <>
              <h2 aria-live="polite">Current decision</h2>
              <details>
                <summary>Original clarification</summary>
                <p>{q.question}</p>
                <p className="muted">{q.rationale}</p>
              </details>
            </>
          ) : (
            <>
              <h2 aria-live="polite">{q.question}</h2>
              <p className="muted">{q.rationale}</p>
            </>
          )}
          {q.answer && <p className="green my-3">Approved · {q.answer}</p>}
          {!!notes.length && (
            <details className="mt-3">
              <summary className="cursor-pointer">
                Saved notes ({notes.length})
              </summary>
              {notes.map((d) => (
                <p key={d.id} className="my-2">
                  {d.selectedValue}
                </p>
              ))}
            </details>
          )}
          {q.reconsideration ? (
            <Reconsideration
              question={q}
              scope={draft?.text ?? ""}
              onChange={(text) => set({ ...drafts, [q.id]: { text } })}
            />
          ) : review && !review.error ? (
            <ProposalReview
              project={p}
              task={review}
              key={review.requestId}
              onDone={afterApproval}
            />
          ) : (
            <>
              {sim && (
                <Button
                  ref={previewTrigger}
                  className="w-full mt-5"
                  onClick={() => s.openSimulator(sim.id)}
                >
                  <PanelsTopLeft />
                  Explore visually
                </Button>
              )}
              <div className="grid gap-2 my-4">
                {options.map((a) => (
                  <Button
                    key={a.id}
                    variant="outline"
                    aria-pressed={chosen?.id === a.id}
                    onClick={() =>
                      set({
                        ...drafts,
                        [q.id]: { text: a.label, optionId: a.id },
                      })
                    }
                  >
                    {a.label}
                  </Button>
                ))}
              </div>
              {chosen?.alternativeId && (
                <p className="muted mb-2">
                  {chosen.description} Approval applies the same scope as the
                  visual workflow, including{" "}
                  {sim?.alternatives
                    .find((a) => a.id === chosen.alternativeId)
                    ?.scopeImpact.additionalDeliverables.join(", ") ||
                    "the selected workflow steps"}
                  .
                </p>
              )}
              {q.allowCustomAnswer && (
                <label>
                  Your answer
                  <Textarea
                    className="mt-2"
                    placeholder="Write a decision…"
                    maxLength={2000}
                    value={draft?.text ?? ""}
                    onChange={(e) =>
                      set({ ...drafts, [q.id]: { text: e.target.value } })
                    }
                  />
                </label>
              )}
              {q.status === "skipped" ? (
                <Button
                  className="mt-3"
                  onClick={() => {
                    s.reopenQuestion(q.id);
                    picker.current?.focus();
                  }}
                >
                  Reopen question
                </Button>
              ) : (
                <>
                  {sim && q.answer && (
                    <p className="muted my-2">
                      A new approved decision can remove items from the previous
                      workflow.
                    </p>
                  )}
                  <div className="row mt-3 flex-wrap">
                    {chosen ? (
                      <Button
                        onClick={() => {
                          if (review) s.rejectClarification(review.requestId);
                          s.answerQuestion(q.id, chosen.label, chosen.id);
                          afterApproval();
                        }}
                      >
                        {chosen.resolutionStatus === "unresolved" ||
                        chosen.resolutionStatus === "partially_resolved"
                          ? "Save note"
                          : "Approve answer"}
                      </Button>
                    ) : (
                      q.allowCustomAnswer && (
                        <>
                          <p className="muted text-sm w-full">
                            Live review may send your answer, original request
                            and relevant project details to Groq. Remove
                            sensitive information first.
                          </p>
                          {review?.error && (
                            <p role="alert" className="w-full">
                              {review.error}
                            </p>
                          )}
                          {review?.error && seconds === 0 && (
                            <Button
                              variant="ghost"
                              onClick={() =>
                                s.rejectClarification(review.requestId)
                              }
                            >
                              Dismiss error
                            </Button>
                          )}
                          {!review &&
                          task?.projectId === p.id &&
                          list.some((x) => x.id === task.questionId) ? (
                            <Button
                              variant="outline"
                              onClick={() => s.selectQuestion(task.questionId)}
                            >
                              Return to existing review
                            </Button>
                          ) : (
                            <Button
                              disabled={!answer || seconds > 0}
                              onClick={() =>
                                review?.answer === answer
                                  ? s.retryClarification()
                                  : s.requestClarification(q.id, answer)
                              }
                            >
                              {seconds > 0 ? (
                                <span role="timer">Retry in {seconds}s</span>
                              ) : review?.answer === answer ? (
                                "Retry"
                              ) : (
                                "Review answer"
                              )}
                            </Button>
                          )}
                        </>
                      )
                    )}
                    {q.status !== "answered" && (
                      <Button
                        variant="ghost"
                        onClick={() => {
                          s.skipQuestion(q.id);
                          const next = pending.find(
                            (x) => x.id !== q.id && x.status === "pending",
                          );
                          if (next) s.selectQuestion(next.id);
                          picker.current?.focus();
                        }}
                      >
                        Skip
                      </Button>
                    )}
                  </div>
                </>
              )}
            </>
          )}
        </section>
      ) : (
        <p className="my-6">
          No question for this item. Select another requirement to review.
        </p>
      )}
      <hr />
      <Button variant="outline" onClick={copy}>
        <Copy />
        Copy client message
      </Button>
    </aside>
  );
}
