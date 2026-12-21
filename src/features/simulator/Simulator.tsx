"use client";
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
export interface SimulatorProps {
  simulation: Simulation;
  alternativeId: string;
  onSelect: (id: string) => void;
  onClose: () => void;
  onApprove: () => void;
}
export function Simulator({
  simulation: s,
  alternativeId,
  onSelect,
  onClose,
  onApprove,
}: SimulatorProps) {
  const a = s.alternatives.find((x) => x.id === alternativeId)!;
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="sim">
        <div className="label blue">Demo / {s.requirementId}</div>
        <DialogTitle>{s.title}</DialogTitle>
        <DialogDescription>{s.description}</DialogDescription>
        <div className="options">
          {s.alternatives.map((x) => (
            <button
              key={x.id}
              aria-pressed={x.id === a.id}
              onClick={() => onSelect(x.id)}
            >
              <strong>{x.title}</strong> · {x.scopeImpact.complexity} complexity
              <p>{x.description}</p>
            </button>
          ))}
        </div>
        <div className="preview">
          <Prototype key={a.id} alternative={a} context={s.projectContext} />
          <section>
            <h2>Proposed scope</h2>
            {labels.map(
              ([key, label]) =>
                a.scopeImpact[key].length > 0 && (
                  <p key={key}>
                    <b>{label}</b> {a.scopeImpact[key].join(" · ")}
                  </p>
                ),
            )}
          </section>
        </div>
        <div className="row mt-5">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={onApprove}>Approve workflow</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
