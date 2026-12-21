import { useState } from "react";
import { Pencil, Check, Plus } from "lucide-react";
import type { Project } from "@/shared/contracts";
import {
  useProjectStore,
  includedDeliverables,
  pendingQuestions,
} from "@/shared/store";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
export function Editable({
  value,
  label,
  save,
}: {
  value: string;
  label: string;
  save: (text: string) => void;
}) {
  const [draft, set] = useState<string | null>(null);
  if (draft === null)
    return (
      <button
        className="editable"
        aria-label={"Edit " + label}
        onClick={() => set(value)}
      >
        {value || "Add " + label.toLowerCase()} <Pencil size={14} />
      </button>
    );
  function commit() {
    if (draft !== null && draft.trim() !== value) save(draft.trim());
    set(null);
  }
  return (
    <div className="flex grow items-center">
      <Textarea
        autoFocus
        aria-label={label}
        value={draft}
        onChange={(e) => set(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Escape") set(null);
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            commit();
          }
        }}
      />
      <Button
        size="icon"
        variant="ghost"
        aria-label="Save edit"
        onMouseDown={(e) => e.preventDefault()}
        onClick={commit}
      >
        <Check />
      </Button>
    </div>
  );
}
const groups = {
  confirmed: "Confirmed requirements",
  approved: "Approved decisions",
  unclear: "Unclear requirements",
  missing: "Missing decisions",
  excluded: "Exclusions",
};
export function Brief({ project: p }: { project: Project }) {
  const s = useProjectStore();
  return (
    <article className="document">
      <div className="row label blue">
        <span>02 / Project brief</span>
        <span>
          {p.analysisMode === "mock" ? "Demo · " : ""}Rev{" "}
          {String(p.revision).padStart(2, "0")}
        </span>
      </div>
      <h1>{p.title}</h1>
      {!p.requirements.length && (
        <p className="notice">
          Manual draft. Demo analysis only supports unmodified examples. No
          requirements were inferred.
        </p>
      )}
      <h3>Objective</h3>
      <Editable
        label="Objective"
        value={p.objective}
        save={s.updateObjective}
      />
      {Object.entries(groups).map(([status, name]) => {
        const rows = p.requirements.filter(
          (r) => r.status === status && r.applicability,
        );
        return (
          <section key={status}>
            <h2>
              {name} <small className="mono muted">{rows.length}</small>
            </h2>
            {!rows.length && <small className="muted">None recorded</small>}
            {rows.map((r) => (
              <div
                key={r.id}
                className={"req " + status}
                data-selected={r.id === s.ui.selectedRequirementId}
              >
                <button onClick={() => s.selectRequirement(r.id)}>
                  <span className="mono">{r.id}</span>
                  <span>
                    {r.title}
                    {r.origin === "reviewer" && (
                      <small className="muted"> · edited</small>
                    )}
                    {r.description && (
                      <strong className="block green">{r.description}</strong>
                    )}
                    {r.exclusionReason}
                  </span>
                </button>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={"Edit " + r.id}
                  onClick={() => {
                    const title = prompt("Requirement", r.title);
                    if (title?.trim()) s.updateRequirement(r.id, title.trim());
                  }}
                >
                  <Pencil />
                </Button>
              </div>
            ))}
          </section>
        );
      })}
      <h2>Deliverables</h2>
      {includedDeliverables(p).map((d) => (
        <div className="flex items-center gap-3" key={d.id}>
          <input
            type="checkbox"
            checked={d.checked}
            aria-label={"Complete " + d.title}
            onChange={() => s.toggleDeliverable(d.id)}
          />
          <Editable
            value={d.title}
            label={d.title}
            save={(title) => s.updateDeliverable(d.id, title)}
          />
        </div>
      ))}
      <Button
        size="sm"
        variant="ghost"
        onClick={() => {
          const title = prompt("New deliverable")?.trim();
          if (title)
            s.addDeliverable({
              id: crypto.randomUUID(),
              title,
              description: "",
              checked: false,
              origin: "reviewer",
              relatedRequirementIds: [],
              editable: true,
              includedInScope: true,
            });
        }}
      >
        <Plus />
        Add deliverable
      </Button>
      <h2>Acceptance criteria</h2>
      {p.requirements
        .filter((r) => r.category === "acceptance" && r.status === "approved")
        .map((r) => (
          <p key={r.id}>{r.description}</p>
        ))}
      <Editable
        label="Acceptance notes"
        value={p.acceptanceCriteria}
        save={(text) => s.updateBriefSection("acceptanceCriteria", text)}
      />
      <h2>Pending client questions</h2>
      {pendingQuestions(p).map((q) => (
        <button
          className="block text-left py-2"
          onClick={() => {
            s.selectQuestion(q.id);
            s.setPanel("Questions");
          }}
          key={q.id}
        >
          {q.id} · {q.question}
        </button>
      ))}
    </article>
  );
}
