import { useEffect, useRef, useState } from "react";

import { PanelsTopLeft, Copy } from "lucide-react";
import { useProjectStore, pendingQuestions } from "@/shared/store";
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
    [drafts, set] = useState<Record<string, string>>({});
  const list = p.questions.filter((q) => q.status !== "inactive"),
    q = list.find((x) => x.id === s.ui.activeQuestionId);
  const sim = p.simulations.find((x) => x.questionId === q?.id);
  const pending = pendingQuestions(p);
  const previewTrigger = useRef<HTMLButtonElement>(null);
  const picker = useRef<HTMLSelectElement>(null);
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
              {x.id} · {x.status} ·{" "}
              {p.requirements.find((r) => r.id === x.requirementId)?.title}
            </option>
          ))}
        </select>
      </label>
      {q ? (
        <section key={q.id}>
          <hr />
          <div className="mono blue">
            {q.requirementId} / {q.priority} priority
          </div>
          <h2 aria-live="polite">{q.question}</h2>
          <p className="muted">{q.rationale}</p>
          {q.answer && <p className="green my-3">Approved · {q.answer}</p>}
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
            {q.suggestedAnswers.map((a) => (
              <Button
                key={a.id}
                variant="outline"
                aria-pressed={drafts[q.id] === a.label}
                onClick={() => set({ ...drafts, [q.id]: a.label })}
              >
                {a.label}
              </Button>
            ))}
          </div>
          {q.allowCustomAnswer && (
            <label>
              Your answer
              <Textarea
                className="mt-2"
                placeholder="Write a decision…"
                maxLength={2000}
                value={drafts[q.id] ?? ""}
                onChange={(e) => set({ ...drafts, [q.id]: e.target.value })}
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
                  Approving a written answer replaces the workflow and removes
                  its dependent items from scope.
                </p>
              )}
              <div className="row mt-3 flex-wrap">
                <Button
                  disabled={!drafts[q.id]?.trim()}
                  onClick={() => {
                    s.answerQuestion(q.id, drafts[q.id].trim());
                    set({ ...drafts, [q.id]: "" });
                  }}
                >
                  Approve answer
                </Button>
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
