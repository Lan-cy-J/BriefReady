import { displayId } from "../format";
import { Editable } from "./Editable";
import type { Project } from "@/shared/contracts";
import {
  useProjectStore,
  includedDeliverables,
  pendingQuestions,
} from "@/shared/store";
import { Button } from "@/components/ui/button";
const groups = {
  confirmed: "Confirmed requirements",
  approved: "Approved decisions",
  unclear: "Unclear requirements",
  missing: "Missing decisions",
  excluded: "Exclusions",
};
export function Brief({ project: p }: { project: Project }) {
  const s = useProjectStore();
  function selectMovedRequirement(id: string) {
    s.selectRequirement(id);
    requestAnimationFrame(() =>
      document.getElementById("requirement-" + id)?.focus(),
    );
  }
  return (
    <article className="document">
      <div className="row label blue">
        <span>02 / Project brief</span>
        <span>
          {p.analysisMode === "mock" ? "Demo · " : "Live · "}Rev{" "}
          {String(p.revision).padStart(2, "0")}
        </span>
      </div>
      <h1>{p.title}</h1>
      {!p.requirements.length && (
        <p className="notice">
          {p.analysisMode === "mock"
            ? "Manual draft. Demo analysis only supports unmodified examples. "
            : ""}
          No requirements were inferred.
        </p>
      )}
      <h3>Objective</h3>
      <Editable
        multiline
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
                <button
                  id={"requirement-" + r.id}
                  aria-pressed={r.id === s.ui.selectedRequirementId}
                  onClick={() => s.selectRequirement(r.id)}
                >
                  <span className="mono" title={r.id}>
                    {displayId(r.id)}
                  </span>
                  <span>
                    {r.title}
                    {r.origin === "reviewer" && (
                      <small className="muted"> · edited</small>
                    )}
                    {r.description && (
                      <strong className="block green">{r.description}</strong>
                    )}
                    {r.exclusionReason && (
                      <small className="block">
                        Excluded because {r.exclusionReason}
                      </small>
                    )}
                    <small className="block muted">
                      {r.priority} · {r.weight} pt{r.weight !== 1 ? "s" : ""}
                      {r.origin === "system_proposal" ? " · proposed" : ""}
                    </small>
                  </span>
                </button>
                <Editable
                  mode="rename"
                  value={r.title}
                  label={"Edit " + r.id}
                  save={(title) => s.updateRequirement(r.id, title)}
                />
                {r.status === "excluded" ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      s.restoreRequirement(r.id);
                      selectMovedRequirement(r.id);
                    }}
                  >
                    Restore
                  </Button>
                ) : (
                  <Editable
                    mode="exclude"
                    label={"Exclude " + r.id}
                    save={(reason) => {
                      s.excludeRequirement(r.id, reason);
                      selectMovedRequirement(r.id);
                    }}
                  />
                )}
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
          {d.editable ? (
            <Editable
              value={d.title}
              label={d.title}
              save={(title) => s.updateDeliverable(d.id, title)}
            />
          ) : (
            d.title
          )}
        </div>
      ))}
      <Editable
        mode="add"
        label="Add deliverable"
        save={(title) =>
          s.addDeliverable({
            id: crypto.randomUUID(),
            title,
            description: "",
            checked: false,
            origin: "reviewer",
            relatedRequirementIds: [],
            editable: true,
            includedInScope: true,
          })
        }
      />
      <h2>Acceptance criteria</h2>
      {p.requirements
        .filter(
          (r) =>
            r.applicability &&
            r.category === "acceptance" &&
            r.status === "approved",
        )
        .map((r) => (
          <p key={r.id}>{r.description}</p>
        ))}
      <Editable
        multiline
        label="Acceptance notes"
        value={p.acceptanceCriteria}
        save={(text) => s.updateBriefSection("acceptanceCriteria", text)}
      />
      <h2>Pending client questions</h2>
      {!pendingQuestions(p).length && (
        <p className="muted">No open questions.</p>
      )}
      {pendingQuestions(p).map((q) => (
        <button
          className="block text-left py-2"
          onClick={() => {
            s.selectQuestion(q.id);
            s.setPanel("Questions");
          }}
          key={q.id}
        >
          {displayId(q.id)} · {q.question}{" "}
          {q.status === "skipped" && <small className="amber">Skipped</small>}
        </button>
      ))}
    </article>
  );
}
