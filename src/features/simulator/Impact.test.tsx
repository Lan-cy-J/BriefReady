// @vitest-environment jsdom
import { it, expect, afterEach } from "vitest";
import {
  render,
  screen,
  within,
  cleanup,
  fireEvent,
} from "@testing-library/react";

import { bakery } from "@/shared/fixtures/bakery";
import { activeProject, useProjectStore } from "@/shared/store";
import { Simulator } from "./Simulator";

const store = useProjectStore.getState;
const current = () => activeProject(store())!;
afterEach(() => {
  cleanup();
  useProjectStore.setState(useProjectStore.getInitialState());
});
function review(index = 0, choice = 0) {
  const s = current().simulations[index];
  store().openSimulator(s.id);
  store().selectSimulationAlternative(s.alternatives[choice].id);
  render(
    <Simulator
      simulation={s}
      alternativeId={s.alternatives[choice].id}
      onApprove={store().approveWorkflow}
      onClose={store().closeSimulator}
      onSelect={store().selectSimulationAlternative}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Compare & review" }));
}
function cell(row: string, index = 0) {
  const header = screen.getByRole("rowheader", { name: row });
  return within(header.closest("tr")!).getAllByRole("cell")[index];
}
function approve() {
  fireEvent.click(screen.getByRole("button", { name: "Approve workflow" }));
  cleanup();
}
it("shows actual additions, removals, restored answers and blocker replacements across approvals", () => {
  store().createProject(bakery);
  const original = structuredClone(current());
  review(0, 1);
  expect(cell("Critical blockers", 1).textContent).toContain(
    "New · Payment provider",
  );
  expect(cell("Critical blockers", 1).textContent).toContain(
    "Cleared · Payment workflow",
  );
  expect(cell("Deliverables removed", 1).textContent).toContain("None");
  expect(current()).toEqual(original);
  approve();
  store().answerQuestion("Q-10", "Stripe");
  const cart = current().deliverables.find((d) => d.alternativeId === "cart")!;
  store().updateDeliverable(cart.id, "Custom basket");
  store().toggleDeliverable(cart.id);
  review();
  expect(cell("Deliverables removed").textContent).toContain("Custom basket");
  expect(cell("Deliverables added", 1).textContent).toContain("None");
  expect(cell("Readiness", 1).textContent).toContain("Unchanged");
  approve();
  review(0, 1);
  expect(cell("Deliverables added", 1).textContent).toContain(
    "Custom basket (completed)",
  );
  expect(cell("Questions that become active", 1).textContent).toContain(
    "Previous answer retained",
  );
  expect(cell("Why readiness changes", 1).textContent).not.toContain(
    "Approval resolves Payment provider",
  );
  expect(cell("Why readiness changes", 1).textContent).toContain(
    "restores previous answers",
  );
  expect(cell("Critical blockers", 1).textContent).not.toContain(
    "New · Payment provider",
  );
  approve();
  expect(current().deliverables.find((d) => d.id === cart.id)).toMatchObject({
    checked: true,
    includedInScope: true,
    title: "Custom basket",
  });
});
it("blocks approval for an inactive question when the helper cannot preview", () => {
  store().createProject(bakery);
  store().excludeRequirement("R-07", "Out of scope");
  review();
  expect(screen.getByRole("alert").textContent).toContain("Impact unavailable");
  expect(
    screen
      .getByRole("button", { name: "Approve workflow" })
      .hasAttribute("disabled"),
  ).toBe(true);
});
