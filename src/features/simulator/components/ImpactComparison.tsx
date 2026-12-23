import type { ReactNode } from "react";
import type { Alternative } from "@/shared/contracts";
import type { previewWorkflowImpact } from "@/shared/store";
import { labels } from "../workflows/impact";
import styles from "./preview.module.css";

type Impact = NonNullable<ReturnType<typeof previewWorkflowImpact>>;
type Column = { option: Alternative; impact?: Impact };
function list(items: string[]) {
  return items.length ? (
    <ul>
      {items.map((text, index) => (
        <li key={index}>{text}</li>
      ))}
    </ul>
  ) : (
    "None"
  );
}
function changes(items: string[], label: string) {
  return items.length ? (
    <>
      <b>
        {items.length} {label}
      </b>
      {list(items)}
    </>
  ) : (
    "None"
  );
}
function Score({ impact: { current, projected } }: { impact: Impact }) {
  const delta = projected.score - current.score;
  return (
    <div className={styles.score}>
      <div>
        <span>Current</span>
        <b>{current.score}%</b>
      </div>
      <span aria-hidden="true">→</span>
      <div>
        <span>Projected</span>
        <b>{projected.score}%</b>
      </div>
      <small data-direction={Math.sign(delta)}>
        {delta === 0
          ? "Unchanged"
          : (delta > 0 ? "+" : "") +
            delta +
            (Math.abs(delta) === 1 ? " point" : " points")}
      </small>
    </div>
  );
}
function explanation(i: Impact) {
  const { current: c, projected: p } = i;
  const open = i.newlyApplicableRequirements
    .filter((r) => r.status === "missing" || r.status === "unclear")
    .map((r) => r.title);
  const restored = i.newlyApplicableRequirements.filter(
    (r) => r.status === "approved",
  );
  const resolved = i.resolvedRequirements
    .filter((r) => !restored.some((x) => x.id === r.id))
    .map((r) => r.title);
  const facts = [];
  if (p.score < c.score && open.length && p.resolvedWeight >= c.resolvedWeight)
    facts.push("The added decisions lower readiness until they are answered.");
  if (p.score > c.score && open.length && p.totalWeight >= c.totalWeight)
    facts.push("Resolved work outweighs the new open decisions.");
  if (restored.length)
    facts.push(
      "Approval restores previous answers for " +
        restored.map((r) => r.title).join(", ") +
        ".",
    );
  if (resolved.length)
    facts.push("Approval resolves " + resolved.join(", ") + ".");
  if (open.length)
    facts.push("New decisions about " + open.join(", ") + " need answers.");
  if (p.totalWeight < c.totalWeight)
    facts.push("Fewer clarity points apply to this workflow.");
  if (p.resolvedWeight < c.resolvedWeight)
    facts.push("Some previously resolved points no longer count.");
  if (!resolved.length && p.resolvedWeight > c.resolvedWeight)
    facts.push("Previously resolved points count again.");
  if (
    !facts.length &&
    p.totalWeight === c.totalWeight &&
    p.resolvedWeight === c.resolvedWeight
  )
    facts.push("The resolved and total clarity points stay the same.");
  return (
    <>
      {facts.join(" ")}
      <span className={styles.points}>
        Resolved clarity points · {c.resolvedWeight}/{c.totalWeight} →{" "}
        {p.resolvedWeight}/{p.totalWeight}
      </span>
    </>
  );
}
function blockers({ current, projected }: Impact) {
  const before = current.criticalBlockers,
    after = projected.criticalBlockers;
  const changes = [
    ...after
      .filter((r) => !before.some((x) => x.id === r.id))
      .map((r) => "New · " + r.title),
    ...before
      .filter((r) => !after.some((x) => x.id === r.id))
      .map((r) => "Cleared · " + r.title),
  ];
  return (
    <>
      <b>
        {before.length} current → {after.length} projected
      </b>
      {changes.length ? list(changes) : <div>No change</div>}
    </>
  );
}
const rows: [string, (i: Impact) => ReactNode][] = [
  ["Readiness", (i) => <Score impact={i} />],
  ["Why readiness changes", explanation],
  ["Critical blockers", blockers],
  ["Build complexity", (i) => i.complexity],
  [
    "Deliverables added",
    (i) =>
      changes(
        i.addedDeliverables.map(
          (d) => d.title + (d.checked ? " (completed)" : ""),
        ),
        "added",
      ),
  ],
  [
    "Deliverables removed",
    (i) =>
      changes(
        i.removedDeliverables.map((d) => d.title),
        "removed",
      ),
  ],
  [
    "Questions that become active",
    (i) =>
      changes(
        i.newlyApplicableQuestions.map(
          (q) =>
            q.question +
            (q.status === "answered" ? " — Previous answer retained" : ""),
        ),
        "active · " + i.newQuestions.length + " unanswered",
      ),
  ],
  [
    "Requirements that become active",
    (i) => list(i.newlyApplicableRequirements.map((r) => r.title)),
  ],
  ["Dependencies", (i) => list(i.dependencies)],
  ["New project risks", (i) => list(i.newRisks.map((r) => r.title))],
  ["Potential workflow risks", (i) => list(i.introducedRisks)],
  ["Assumptions", (i) => list(i.assumptions)],
  ["Affects", (i) => list(i.affected)],
];

export function ImpactComparison({
  columns,
  selected,
  standalone,
}: {
  columns: Column[];
  selected: Alternative;
  standalone: boolean;
}) {
  const displayed: [string, (column: Column) => ReactNode][] = standalone
    ? [
        ["Build complexity", ({ option }) => option.scopeImpact.complexity],
        ...labels.map(
          ([key, label]): [string, (column: Column) => ReactNode] => [
            label,
            ({ option }) => list(option.scopeImpact[key]),
          ],
        ),
      ]
    : rows.map(([label, render]) => [
        label,
        ({ impact }) => (impact ? render(impact) : "Unavailable"),
      ]);
  return (
    <div className={styles.comparison}>
      {standalone && (
        <p>Example scope only. Open a project to see calculated changes.</p>
      )}
      <table aria-label="Workflow comparison">
        <thead>
          <tr>
            <th scope="col">Project scope</th>
            {columns.map(({ option }) => (
              <th scope="col" key={option.id} data-active={option === selected}>
                {option.title}
                {option === selected && <span>Selected</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {displayed.map(([label, render]) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              {columns.map((column) => (
                <td
                  key={column.option.id}
                  data-active={column.option === selected}
                >
                  <strong aria-hidden="true">
                    {column.option.title}
                    {column.option === selected ? " (selected)" : ""}
                  </strong>
                  {render(column)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
