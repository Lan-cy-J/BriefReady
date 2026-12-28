// @vitest-environment jsdom
import { it, expect, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { activeProject, useProjectStore } from "@/shared/store";
import { fitness } from "@/shared/fixtures/fitness";
import { bakery } from "@/shared/fixtures/bakery";
import { snapshot } from "./model";
import { WorkflowReplay } from "./WorkflowReplay";

const store = useProjectStore.getState;
afterEach(() => {
  cleanup();
  useProjectStore.setState(useProjectStore.getInitialState());
});
function select(p: typeof fitness, id: string) {
  store().createProject(p);
  store().openSimulator(activeProject(store())!.simulations[0].id);
  store().selectSimulationAlternative(id);
  store().approveWorkflow();
  return structuredClone(activeProject(store())!);
}
it("shares only selected steps and omits private context and outdated choices", () => {
  const p = select(fitness, "review");
  const sim = p.simulations[0];
  sim.projectContext = "private context";
  const w = snapshot(p).workflows;
  expect(w).toMatchObject([
    {
      simulationId: sim.id,
      alternativeId: "review",
      steps: [{ title: "Choose a session" }, { title: "Waiting for trainer" }],
    },
  ]);
  expect(JSON.stringify(w)).not.toContain("private context");
  expect(JSON.stringify(w)).not.toContain("props");
  p.decisions.at(-1)!.alternativeId = undefined;
  expect(snapshot(p).workflows).toEqual([]);
});
it("handles old snapshots and replays a paid rejection without editing decisions", async () => {
  const { container, rerender } = render(<WorkflowReplay />);
  expect(container.childElementCount).toBe(0);
  const workflows = [
    ...snapshot(select(fitness, "review")).workflows,
    ...snapshot(select(bakery, "cart")).workflows,
  ];
  const saved = structuredClone(workflows);
  const before = activeProject(store());
  rerender(<WorkflowReplay workflows={workflows} />);
  expect(screen.queryByLabelText(/Try payment/)).toBeNull();
  fireEvent.click(screen.getByText("Preview selected workflows"));
  fireEvent.click(
    await screen.findByLabelText(/Try payment/, {}, { timeout: 12000 }),
  );
  for (const label of [
    "Continue to payment",
    "Pay with demo card",
    "Reject request",
    "Start refund",
    "Complete refund",
  ])
    fireEvent.click(screen.getByText(label));
  expect(screen.getByText("Payment returned to the customer.")).toBeTruthy();
  expect(workflows).toEqual(saved);
  expect(activeProject(store())).toBe(before);
});
