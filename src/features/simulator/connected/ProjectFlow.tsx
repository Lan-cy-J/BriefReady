import { ClientFeedback } from "./ClientFeedback";
import { revisedQuestion } from "@/shared/domain/scope";
import { useState, useLayoutEffect, useRef, useMemo } from "react";
import { ArrowLeft, GitBranch, SlidersHorizontal, Play, ChartNoAxesColumn } from "lucide-react";
import type {
  CombinedSelection,
  Project,
  Simulation,
} from "@/shared/contracts";
import {
  includedDeliverables,
  previewCombinedWorkflowImpact,
  savedConnection,
  useProjectStore,
} from "@/shared/store";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ImpactComparison } from "../components/ImpactComparison";
import { Prototype } from "../components/Prototype";
import {
  partner,
  plan,
  preview,
  selectOption,
  workflow,
  type Picked,
} from "./projectPlan";
import { ProjectRun } from "./ProjectRun";
import c from "./project.module.css";
import base from "./connected.module.css";

function Choice({
  pick: { flow, option },
  change,
}: {
  pick: Picked;
  change: (id: string) => void;
}) {
  return (
    <label>
      {flow.requirement.title}
      <select
        aria-label={flow.requirement.title}
        value={option.id}
        onChange={(e) => change(e.target.value)}
      >
        {flow.options.map((a) => (
          <option key={a.id} value={a.id}>
            {a.title}
            {flow.current === a.id ? " · current" : ""}
          </option>
        ))}
      </select>
    </label>
  );
}
function Items({ label, items }: { label: string; items: string[] }) {
  return items.length ? (
    <div>
      <b>{label}</b>
      <ul>
        {items.map((x, i) => (
          <li key={i}>{x}</li>
        ))}
      </ul>
    </div>
  ) : null;
}
function Impact({ p, pick: { flow, option } }: { p: Project; pick: Picked }) {
  const result = useMemo(() => preview(p, option), [p, option]);
  const { question, requirement } = flow;
  const existing = includedDeliverables(p)
    .filter((d) => d.relatedRequirementIds.includes(requirement.id))
    .map((d) => d.title);
  const depends = [
    ...new Set(
      [...question.dependencies, ...requirement.dependencies]
        .map(
          (d) =>
            p.simulations
              .find((s) => s.questionId === d.questionId)
              ?.alternatives.find((a) => a.id === d.alternativeId)?.title,
        )
        .filter((x): x is string => !!x),
    ),
  ];
  const follow = p.questions.filter(
    (q) =>
      q.dependencies.some(
        (d) => d.alternativeId === option.id && d.questionId === question.id,
      ) &&
      p.requirements.some(
        (r) => r.id === q.requirementId && r.status !== "excluded",
      ),
  );
  return (
    <section className={c.impact}>
      <div className={c.meta}>
        {requirement.id} · {requirement.status}
      </div>
      <h3>{option.title}</h3>
      {!revisedQuestion(p, question.id) && <p>{question.question}</p>}
      {question.answer && <p>Current answer · {question.answer}</p>}
      {!result ? (
        <p role="alert">
          Impact unavailable. Reopen the question to refresh the preview.
        </p>
      ) : (
        <>
          <div className={c.numbers} role="status">
            <div>
              Readiness
              <strong>
                {result.current.score}% → {result.projected.score}%
              </strong>
            </div>
            <div>
              Critical blockers
              <strong>
                {result.current.criticalBlockers.length} →{" "}
                {result.projected.criticalBlockers.length}
              </strong>
            </div>
          </div>
          <Items label="Already in scope" items={existing} />
          <Items
            label="Add to scope"
            items={result.addedDeliverables.map((d) => d.title)}
          />
          <Items
            label="Remove from scope"
            items={result.removedDeliverables.map((d) => d.title)}
          />
          {!result.addedDeliverables.length &&
            !result.removedDeliverables.length && (
              <p>No deliverable changes.</p>
            )}
          <Items
            label="Dependencies"
            items={[...new Set([...depends, ...result.dependencies])]}
          />
          <Items label="New questions" items={result.newQuestions} />
          <Items
            label="Linked questions"
            items={follow
              .filter((q) => !result.newQuestions.includes(q.question))
              .map((q) =>
                q.answer && revisedQuestion(p, q.id)
                  ? q.answer
                  : q.question + (q.answer ? " — " + q.answer : ""),
              )}
          />
          <details>
            <summary>Why readiness changes</summary>
            <ImpactComparison
              columns={[{ option, impact: result }]}
              selected={option}
              standalone={false}
            />
          </details>
        </>
      )}
    </section>
  );
}

function CombinedImpact({
  p,
  picks,
  timing,
}: {
  p: Project;
  picks: Picked[];
  timing: CombinedSelection["paymentTiming"];
}) {
  const approve = useProjectStore((s) => s.approveCombinedWorkflow);
  const pending = useRef<AbortController | null>(null);
  useLayoutEffect(() => () => pending.current?.abort(), []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const selection: CombinedSelection = {
    projectId: p.id,
    baseRevision: p.revision,
    paymentTiming: timing,
    selections: picks.map(({ flow: { simulation: s }, option }) => ({
      simulationId: s.id,
      questionId: s.questionId,
      requirementId: s.requirementId,
      alternativeId: option.id,
    })),
  };
  let impact;
  try {
    impact = previewCombinedWorkflowImpact(p, selection);
  } catch {
    return (
      <p role="alert">
        Combined impact unavailable. Check both choices or reopen the project.
      </p>
    );
  }
  const { current, projected } = impact;
  async function submit() {
    if (pending.current) return;
    pending.current = new AbortController();
    setBusy(true);
    try {
      await approve(selection, pending.current.signal);
    } catch {
      pending.current = null;
      setError(
        "Could not save this combination. Check browser storage, reload and review again.",
      );
      setBusy(false);
    }
  }
  return (
    <section className={c.impact} aria-label="Combined scope">
      <h3>Combined workflow</h3>
      {impact.unchanged ? (
        <p role="status" className={c.saved}>
          Current combined workflow in this draft.
        </p>
      ) : (
        <p className={c.hint}>
          Compare your draft with the proposed changes below. You can approve
          both choices together at the end.
        </p>
      )}
      <p>
        {picks.map((x) => x.option.title).join(" + ")} · {impact.timing}
      </p>
      <div className={c.numbers} role="status">
        <div>
          Readiness
          <strong>
            {current.score}% → {projected.score}%
          </strong>
        </div>
        <div>
          Critical blockers
          <strong>
            {current.criticalBlockers.length} →{" "}
            {projected.criticalBlockers.length}
          </strong>
        </div>
      </div>
      <Items
        label="How the workflows interact"
        items={impact.interactionEffects}
      />
      <Items
        label="Add to scope"
        items={impact.addedDeliverables.map((d) => d.title)}
      />
      <Items
        label="Remove from scope"
        items={impact.removedDeliverables.map((d) => d.title)}
      />
      <Items
        label="New questions"
        items={impact.newlyApplicableQuestions
          .filter((q) => !q.answer)
          .map((q) => q.question)}
      />
      <Items
        label="No longer applicable"
        items={impact.inactiveQuestions.map((q) => q.question)}
      />
      <Items
        label="Critical blockers after approval"
        items={projected.criticalBlockers.map((r) => r.title)}
      />
      <Items label="Dependencies" items={impact.affectedDependencies} />
      {!impact.unchanged && (
        <>
          <p>
            This saves both choices and payment timing in one draft revision.
            Client agreement requires a separate review.
          </p>
          <Button disabled={busy} onClick={submit}>
            {busy ? "Saving…" : "Approve combined workflow"}
          </Button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

type Props = {
  preferSaved?: boolean;
  project?: Project;
  simulation: Simulation;
  alternativeId: string;
  exit: () => void;
  sample: () => void;
  review: (id: string) => void;
};
export function ProjectFlow({
  project: p,
  preferSaved,
  simulation: s,
  alternativeId,
  exit,
  sample,
  review,
}: Props) {
  const saved = p && savedConnection(p);
  const [id, choose] = useState(preferSaved ? undefined : alternativeId);
  const [linked, link] = useState(
    !!saved?.dependencies.some((d) => d.questionId === s.questionId),
  );
  const [other, chooseOther] = useState<string>();
  const [before, timing] = useState(saved?.combinedTiming === "before");
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => heading.current?.focus({ preventScroll: true }), []);
  const choices = useRef<HTMLHeadingElement>(null);
  const journey = useRef<HTMLDivElement>(null);
  const impact = useRef<HTMLHeadingElement>(null);
  function go(target: HTMLElement | null) {
    target?.focus({ preventScroll: true });
    target?.scrollIntoView?.({ block: "start" });
  }
  const flow = p && workflow(p, s);
  const pair = p && flow && partner(p, flow);
  const main = flow && { flow, option: selectOption(flow, id) };
  const extra =
    pair && linked
      ? { flow: pair, option: selectOption(pair, other) }
      : undefined;
  const picks = main ? [main, ...(extra ? [extra] : [])] : [];
  const route = plan(picks, before);
  const hasPair =
    s.simulationType === "payment" || s.simulationType === "booking";
  return (
    <div className={base.root + " " + c.project}>
      <header>
        <div className={base.kicker}>
          <GitBranch size={16} />
          {p && flow
            ? (p.analysisMode === "live" ? "Live brief" : "Example brief") +
              " · Revision " +
              p.revision
            : "Project preview"}
        </div>
        <DialogTitle tabIndex={-1} ref={heading}>
          {flow ? p?.title : "Workflow unavailable"}
        </DialogTitle>
        <DialogDescription>
          {flow
            ? "Try sample actions. Only explicit workflow approval updates the draft."
            : "Reopen an active workflow or try a separate example."}
        </DialogDescription>
      </header>
      <div className={base.panel}>
        {p && main && (
          <div className={c.grid}>
            <div className={c.left}>
              <h3 ref={choices} tabIndex={-1} className={c.sectionTitle}>
                Workflow choices
              </h3>
              <Choice pick={main} change={choose} />
              {pair ? (
                <label className={c.link}>
                  <input
                    type="checkbox"
                    checked={linked}
                    onChange={(e) => link(e.target.checked)}
                  />
                  <span>
                    Try together with {pair.requirement.title}
                    <small>
                      {linked
                        ? "Both choices now share one preview."
                        : "See how booking and payment affect each other."}
                    </small>
                  </span>
                </label>
              ) : (
                hasPair && (
                  <p className={c.hint}>
                    No matching{" "}
                    {s.simulationType === "payment" ? "booking" : "payment"}{" "}
                    workflow available to link. Preview this choice alone or use
                    <strong> Try sample scenarios</strong> for a connected
                    example.
                  </p>
                )
              )}
              {extra && <Choice pick={extra} change={chooseOther} />}
              {route?.canChooseTiming && (
                <label>
                  Proposed payment timing
                  <select
                    value={before ? "before" : "after"}
                    onChange={(e) => timing(e.target.value === "before")}
                  >
                    <option value="after">After staff approval</option>
                    <option value="before">Before staff approval</option>
                  </select>
                </label>
              )}
              {extra && route?.canChooseTiming && (
                <p className={c.hint} role="status">
                  {route.before
                    ? "Try rejecting a paid booking to see the refund steps."
                    : "Staff decide first. A declined request costs the customer nothing."}
                </p>
              )}
              <div
                ref={journey}
                className={c.journey}
                role="group"
                aria-label="Interactive preview"
                tabIndex={-1}
              >
                {extra && !route ? (
                  <p className={c.warning} role="alert">
                    These steps can’t be played together. Pick a different
                    option or uncheck “Try together” to run one workflow.
                  </p>
                ) : route?.conflict ? (
                  <p className={c.warning} role="alert">
                    Instant booking confirms immediately, but this payment
                    option needs staff approval. Choose reviewed booking, a
                    different payment option or unlink the workflows.
                  </p>
                ) : route ? (
                  <ProjectRun
                    key={JSON.stringify([
                      p.revision,
                      ...picks.map((x) => x.option.id),
                      route.before,
                    ])}
                    plan={route}
                  />
                ) : (
                  <Prototype
                    alternative={main.option}
                    context={s.projectContext}
                  />
                )}
              </div>
            </div>
            <aside className={c.side} aria-label="Project impact">
              <h3 ref={impact} tabIndex={-1} className={c.sectionTitle}>
                Scope impact
              </h3>
              <ClientFeedback
                projectId={p.id}
                revision={p.revision}
                picks={picks}
              />
              {extra && route && !route.conflict ? (
                <CombinedImpact
                  key={JSON.stringify([
                    main.option.id,
                    extra.option.id,
                    route.before,
                  ])}
                  p={p}
                  picks={picks}
                  timing={
                    route.before ? "before" : route.review ? "after" : "instant"
                  }
                />
              ) : (
                !extra && <Impact p={p} pick={main} />
              )}
            </aside>
          </div>
        )}
        <div className={c.tools}>
          <Button variant="ghost" onClick={exit}>
            <ArrowLeft />
            Single workflow
          </Button>
          <Button variant="ghost" onClick={sample}>
            Try sample scenarios
          </Button>
          {extra && (
            <Button
              variant="outline"
              onClick={() => {
                link(false);
                go(choices.current);
              }}
            >
              Unlink workflows
            </Button>
          )}
          {main && !extra && (
            <Button variant="outline" onClick={() => review(main.option.id)}>
              Review this choice
            </Button>
          )}
        </div>
      </div>
      {main && (
        <nav className={c.shortcuts} aria-label="Jump to section">
          <Button variant="ghost" onClick={() => go(choices.current)}>
            <SlidersHorizontal />
            Choices
          </Button>
          <Button onClick={() => go(journey.current)}>
            <Play />
            Preview
          </Button>
          <Button variant="ghost" onClick={() => go(impact.current)}>
            <ChartNoAxesColumn />
            Scope impact
          </Button>
        </nav>
      )}
    </div>
  );
}
