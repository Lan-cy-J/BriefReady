import { useState } from "react";
import { ProjectRun, replayPlan } from "@/features/simulator";
import type { SharedWorkflow } from "./workflows";

export function WorkflowReplay({
  workflows = [],
}: {
  workflows?: SharedWorkflow[];
}) {
  const [payFirst, setPayFirst] = useState(false);
  if (!workflows.length) return null;
  const journeys = workflows.filter(
    (w) => w.simulationType === "booking" || w.simulationType === "payment",
  );
  const unique =
    new Set(journeys.map((w) => w.simulationType)).size === journeys.length;
  const plan =
    unique &&
    replayPlan(
      journeys.map((w) => ({
        flow: {
          simulation: {
            simulationType: w.simulationType,
            projectContext: w.title,
          },
        },
        option: {
          screens: w.steps.map((s) => ({
            componentType: s.componentType,
            props: {},
          })),
        },
      })),
      payFirst,
    );
  return (
    <details className="space-y-3 rounded-lg border p-4">
      <summary className="cursor-pointer font-semibold">
        Preview selected workflows
      </summary>
      <p className="muted">
        Practice only. No payments, bookings or brief approvals are made here.
      </p>
      {workflows.map((w) => (
        <div key={w.simulationId}>
          <b>{w.title}</b>
          <ol className="list-decimal pl-5">
            {w.steps.map((s) => (
              <li key={s.id}>
                {s.title} · {s.availableActions[0]}
              </li>
            ))}
          </ol>
        </div>
      ))}
      {plan &&
        (plan.conflict ? (
          <p>
            Instant booking conflicts with payment review. Clarify timing before
            approval.
          </p>
        ) : (
          <>
            {plan.canChooseTiming && (
              <label>
                <input
                  type="checkbox"
                  checked={payFirst}
                  onChange={(e) => setPayFirst(e.target.checked)}
                />{" "}
                Try payment before staff review
              </label>
            )}
            <ProjectRun key={String(payFirst)} plan={plan} />
          </>
        ))}
    </details>
  );
}
