import { useState } from "react";
import type { SharedWorkflow } from "./workflows";

export function WorkflowReplay({
  workflows = [],
}: {
  workflows?: SharedWorkflow[];
}) {
  const [payFirst, setPayFirst] = useState(() =>
    workflows.some((w) => w.paymentTiming === "before"),
  );
  const [simulator, setSimulator] =
    useState<typeof import("@/features/simulator")>();
  const [failed, setFailed] = useState(false);
  async function loadReplay() {
    setFailed(false);
    try {
      setSimulator(await import("@/features/simulator"));
    } catch {
      setFailed(true);
    }
  }
  if (!workflows.length) return null;
  const journeys = workflows.filter(
    (w) => w.simulationType === "booking" || w.simulationType === "payment",
  );
  const unique =
    new Set(journeys.map((w) => w.simulationType)).size === journeys.length;
  const plan =
    unique &&
    simulator?.replayPlan(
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
    <details
      className="space-y-3 rounded-lg border p-4"
      onToggle={(event) => {
        if (event.currentTarget.open && unique && journeys.length && !simulator)
          void loadReplay();
      }}
    >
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
      {unique &&
        journeys.length > 0 &&
        !simulator &&
        (failed ? (
          <button type="button" onClick={loadReplay}>
            Preview unavailable. Try again
          </button>
        ) : (
          <p role="status">Loading interactive preview…</p>
        ))}
      {simulator &&
        plan &&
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
            <simulator.ProjectRun key={String(payFirst)} plan={plan} />
          </>
        ))}
    </details>
  );
}
