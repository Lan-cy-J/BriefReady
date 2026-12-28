"use client";
import {
  ArrowLeft,
  ArrowRight,
  Circle,
  CircleCheck,
  Columns2,
  GitBranch,
  Check,
} from "lucide-react";
import { useRef, useState, useLayoutEffect } from "react";
import type { Simulation } from "@/shared/contracts";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { checkpointKey } from "./connected/checkpoint";
import { ProjectFlow } from "./connected/ProjectFlow";
import { Connected } from "./connected/Connected";
import { Prototype } from "./components/Prototype";
import { ImpactComparison } from "./components/ImpactComparison";
import {
  activeProject,
  previewWorkflowImpact,
  useProjectStore,
} from "@/shared/store";
import { validPath } from "./workflows/validate";
import styles from "./components/preview.module.css";

export interface SimulatorProps {
  simulation: Simulation;
  alternativeId: string;
  onSelect: (id: string) => void;
  onClose: () => void;
  onApprove: () => void;
}
export function Simulator(props: SimulatorProps) {
  const projectId = useProjectStore((state) => activeProject(state)?.id);
  return (
    <Review
      key={JSON.stringify([
        projectId,
        props.simulation.id,
        props.simulation.projectContext,
        props.simulation.questionId,
      ])}
      {...props}
    />
  );
}
function Review({
  simulation: s,
  alternativeId,
  onSelect,
  onClose,
  onApprove,
}: SimulatorProps) {
  const [mode, setMode] = useState<"single" | "project" | "sample">("single");
  const [pickedHere, setPickedHere] = useState(false);
  const connected = mode !== "single";
  const submitted = useRef(false);
  const a = s.alternatives.find((x) => x.id === alternativeId);
  const valid = s.alternatives.filter(validPath);
  const unique =
    new Set(s.alternatives.map((x) => x.id)).size === s.alternatives.length;
  const selected = unique && a && valid.includes(a) ? a : undefined;
  const [reviewing, setReviewing] = useState(false);
  const review = reviewing && !!selected;
  const project = useProjectStore(activeProject);
  // Workspace passes the canonical simulation. Fixture IDs can repeat across projects.
  const columns = review
    ? valid.map((option) => ({
        option,
        impact: project?.simulations.includes(s)
          ? previewWorkflowImpact(project, option)
          : undefined,
      }))
    : [];
  const unavailable =
    !!project && !columns.some((c) => c.option === selected && c.impact);
  const title = useRef<HTMLHeadingElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const previous = useRef(review || connected);
  useLayoutEffect(() => {
    if (previous.current === (review || connected)) return;
    previous.current = review || connected;
    if (panel.current) panel.current.scrollTop = 0;
    title.current?.focus({ preventScroll: true });
  }, [review, connected]);
  const prompt =
    s.simulationType === "booking"
      ? "How should customers book?"
      : s.simulationType === "payment"
        ? "How should customers pay?"
        : s.title;
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className={styles.dialog}>
        {mode === "project" ? (
          <ProjectFlow
            key={JSON.stringify([project?.id, project?.revision, s.id])}
            preferSaved={!pickedHere && alternativeId === s.alternatives[0]?.id}
            project={project}
            simulation={s}
            alternativeId={alternativeId}
            exit={() => setMode("single")}
            sample={() => setMode("sample")}
            review={(id) => {
              setPickedHere(true);
              onSelect(id);
              setMode("single");
              setReviewing(true);
            }}
          />
        ) : connected ? (
          <Connected
            checkpoint={
              project?.simulations.includes(s)
                ? checkpointKey(project.id, s.id)
                : undefined
            }
            initial={
              s.simulationType === "payment"
                ? "bakery"
                : s.simulationType === "authentication" ||
                    s.simulationType === "content_management"
                  ? "member"
                  : "fitness"
            }
            exit={() => setMode("single")}
          />
        ) : (
          <>
            <header>
              <div className="label blue">
                {s.requirementId} /{" "}
                {review ? "Review your choice" : "Interactive demo"}
              </div>
              <DialogTitle ref={title} tabIndex={-1}>
                {review ? "What changes in the brief?" : prompt}
              </DialogTitle>
              <DialogDescription>
                {review
                  ? "Compare the work involved. Only the selected option will be saved."
                  : "Choose an option and try it with sample details. Your brief stays unchanged."}
              </DialogDescription>
            </header>
            <div className={styles.panel} ref={panel}>
              <div hidden={review}>
                <button
                  type="button"
                  className={styles.connectedEntry}
                  onClick={() => setMode("project")}
                  aria-label="Explore connected workflows"
                  aria-describedby="journey-hint"
                >
                  <GitBranch size={22} />
                  <span>
                    <strong>Explore connected workflows</strong>
                    <small id="journey-hint">
                      {s.simulationType === "booking" ||
                      s.simulationType === "payment"
                        ? "Try customer and staff actions, compare payment timing and see the scope impact."
                        : "Preview this decision or try a booking and payment example."}
                    </small>
                  </span>
                  <ArrowRight size={20} />
                </button>
                <div className={styles.layout}>
                  <div
                    role="group"
                    aria-label="Workflow options"
                    className={styles.list}
                  >
                    {unique &&
                      s.alternatives.map((x) => {
                        const active = x === selected;
                        const Icon = active ? CircleCheck : Circle;
                        return (
                          <button
                            key={x.id}
                            className={styles.option}
                            disabled={!valid.includes(x)}
                            aria-pressed={active}
                            onClick={() => {
                              setPickedHere(true);
                              if (!active) onSelect(x.id);
                            }}
                          >
                            <Icon size={20} aria-hidden="true" />
                            <span>
                              <strong>{x.title}</strong>
                              <span>
                                {valid.includes(x)
                                  ? x.description
                                  : "Preview unavailable"}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    {selected && (
                      <div className={styles.hint} role="status">
                        Previewing <strong>{selected.title}</strong>
                      </div>
                    )}
                  </div>
                  {selected ? (
                    <Prototype
                      key={selected.id}
                      alternative={selected}
                      context={s.projectContext}
                    />
                  ) : (
                    <p role="alert">
                      Preview unavailable. Choose a different option or close
                      this window.
                    </p>
                  )}
                </div>
              </div>
              {review && selected && (
                <ImpactComparison
                  columns={columns}
                  selected={selected}
                  standalone={!project}
                />
              )}
            </div>
            <footer>
              {review && selected ? (
                <>
                  <div className={styles.decision}>
                    {unavailable ? (
                      <span role="alert">
                        Impact unavailable. Close and reopen the workflow from
                        an active question.
                      </span>
                    ) : (
                      <>
                        <strong>Approve “{selected.proposedDecision}”?</strong>{" "}
                        This updates your brief, checklist and follow-up
                        questions.
                      </>
                    )}
                  </div>
                  <Button variant="ghost" onClick={() => setReviewing(false)}>
                    <ArrowLeft />
                    Back to preview
                  </Button>
                  <Button
                    disabled={unavailable}
                    onClick={() => {
                      if (!unavailable && !submitted.current) {
                        submitted.current = true;
                        onApprove();
                      }
                    }}
                  >
                    <Check />
                    Approve workflow
                  </Button>
                </>
              ) : (
                <>
                  <Button variant="ghost" onClick={onClose}>
                    Cancel
                  </Button>
                  <Button
                    variant="outline"
                    disabled={!selected}
                    onClick={() => setReviewing(true)}
                  >
                    <Columns2 />
                    {valid.length > 1 ? "Compare & review" : "Review changes"}
                    <ArrowRight />
                  </Button>
                </>
              )}
            </footer>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
