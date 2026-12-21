"use client";
import { Fragment, useRef } from "react";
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
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className={"sim " + styles.dialog}>
        <div className="label blue">Workflow review · {s.requirementId}</div>
        <DialogTitle>{s.title}</DialogTitle>
        <DialogDescription>{s.description}</DialogDescription>
        <div className="options">
          {unique &&
            s.alternatives.map((x) => (
              <button
                className={styles.option}
                key={x.id}
                disabled={!valid.includes(x)}
                aria-pressed={selected === x}
                onClick={() => {
                  if (x !== selected) onSelect(x.id);
                }}
              >
                <strong>{x.title}</strong>
                <span className="label">
                  {valid.includes(x)
                    ? x.scopeImpact.complexity + " complexity"
                    : "Preview unavailable"}
                </span>
                <span>{x.description}</span>
              </button>
            ))}
        </div>
        {selected ? (
          <>
            <div className="preview">
              <Prototype
                key={selected.id}
                alternative={selected}
                context={s.projectContext}
              />
              <section>
                <h2>Proposed scope</h2>
                <dl>
                  {labels.map(
                    ([key, label]) =>
                      selected.scopeImpact[key].length > 0 && (
                        <Fragment key={key}>
                          <dt>{label}</dt>
                          {selected.scopeImpact[key].map((value, i) => (
                            <dd key={i}>{value}</dd>
                          ))}
                        </Fragment>
                      ),
                  )}
                </dl>
              </section>
            </div>
            {valid.length > 1 && (
              <details>
                <summary>Compare scope across workflows</summary>
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Scope</th>
                      {valid.map((x) => (
                        <th scope="col" key={x.id}>
                          {x.title}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {([["complexity", "Complexity"], ...labels] as const).map(
                      ([key, label]) => (
                        <tr key={key}>
                          <th scope="row">{label}</th>
                          {valid.map((x) => (
                            <td data-option={x.title} key={x.id}>
                              {key === "complexity"
                                ? x.scopeImpact[key]
                                : x.scopeImpact[key].join(" · ") ||
                                  "None listed"}
                            </td>
                          ))}
                        </tr>
                      ),
                    )}
                  </tbody>
                </table>
              </details>
            )}
          </>
        ) : (
          <p role="alert">
            This workflow cannot be previewed safely. Choose another option or
            close the preview.
          </p>
        )}
        <footer>
          <div>
            {selected && (
              <>
                <strong>Approve “{selected.proposedDecision}”?</strong>
                <p className="muted">
                  Approval saves this decision and updates the checklist and
                  follow-up questions.
                </p>
              </>
            )}
          </div>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!selected}
            onClick={() => {
              if (selected && !submitted.current) {
                submitted.current = true;
                onApprove();
              }
            }}
          >
            Approve workflow
          </Button>
        </footer>
      </DialogContent>
    </Dialog>
  );
}
