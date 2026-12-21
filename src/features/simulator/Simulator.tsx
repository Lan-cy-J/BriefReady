"use client";
import {
  ArrowLeft,
  ArrowRight,
  Circle,
  CircleCheck,
  Columns2,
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
import { Prototype } from "./components/Prototype";
import { labels } from "./workflows/impact";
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
  return (
    <Review
      key={JSON.stringify([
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
  const submitted = useRef(false);
  const a = s.alternatives.find((x) => x.id === alternativeId);
  const valid = s.alternatives.filter(validPath);
  const unique =
    new Set(s.alternatives.map((x) => x.id)).size === s.alternatives.length;
  const selected = unique && a && valid.includes(a) ? a : undefined;
  const [reviewing, setReviewing] = useState(false);
  const review = reviewing && !!selected;
  const title = useRef<HTMLHeadingElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const previous = useRef(review);
  useLayoutEffect(() => {
    if (previous.current === review) return;
    previous.current = review;
    if (panel.current) panel.current.scrollTop = 0;
    title.current?.focus({ preventScroll: true });
  }, [review]);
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
                  Preview unavailable. Choose a different option or close this
                  window.
                </p>
              )}
            </div>
          </div>
          {review && selected && (
            <div className={styles.comparison}>
              <table aria-label="Workflow comparison">
                <thead>
                  <tr>
                    <th scope="col">Project scope</th>
                    {valid.map((x) => (
                      <th scope="col" key={x.id} data-active={x === selected}>
                        {x.title}
                        {x === selected && <span>Selected</span>}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(
                    [["complexity", "Build complexity"], ...labels] as const
                  ).map(([key, label]) => {
                    if (
                      key !== "complexity" &&
                      !valid.some((x) => x.scopeImpact[key].length)
                    )
                      return null;
                    return (
                      <tr key={key}>
                        <th scope="row">{label}</th>
                        {valid.map((x) => (
                          <td key={x.id} data-active={x === selected}>
                            <strong aria-hidden="true">
                              {x.title}
                              {x === selected ? " (selected)" : ""}
                            </strong>
                            {key === "complexity" ? (
                              x.scopeImpact[key]
                            ) : x.scopeImpact[key].length ? (
                              <ul>
                                {x.scopeImpact[key].map((v, i) => (
                                  <li key={i}>{v}</li>
                                ))}
                              </ul>
                            ) : (
                              "None listed"
                            )}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <footer>
          {review && selected ? (
            <>
              <div className={styles.decision}>
                <strong>Approve “{selected.proposedDecision}”?</strong> This
                updates your brief, checklist and follow-up questions.
              </div>
              <Button variant="ghost" onClick={() => setReviewing(false)}>
                <ArrowLeft />
                Back to preview
              </Button>
              <Button
                onClick={() => {
                  if (!submitted.current) {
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
      </DialogContent>
    </Dialog>
  );
}
