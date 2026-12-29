// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  render,
  screen,
  fireEvent,
  within,
} from "@testing-library/react";
import { bakery } from "@/shared/fixtures/bakery";
import { fitness } from "@/shared/fixtures/fitness";
import { useProjectStore, activeProject } from "@/shared/store";
import type { Screen } from "@/shared/contracts";
import { Simulator } from "./Simulator";
import { Prototype } from "./components/Prototype";
import { validPath } from "./workflows/validate";
afterEach(cleanup);
const payment = bakery.simulations[0],
  booking = fitness.simulations[0];
const [link, cart] = payment.alternatives;
function props() {
  return {
    simulation: payment,
    alternativeId: cart.id,
    onApprove: vi.fn(),
    onSelect: vi.fn(),
    onClose: vi.fn(),
  };
}
function click(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}
for (const sim of [payment, booking])
  for (const alternative of sim.alternatives) {
    it("walks and restarts " + alternative.title, () => {
      const p = { ...props(), simulation: sim, alternativeId: alternative.id };
      render(<Simulator {...p} />);
      const stage = within(
        screen.getByRole("region", { name: "Workflow preview" }),
      );
      const advance = (name: string) =>
        fireEvent.click(stage.getByRole("button", { name }));
      for (const step of alternative.screens) {
        expect(stage.getByRole("heading", { name: step.title })).toBeTruthy();
        if (
          step.componentType === "calendar" ||
          step.componentType === "booking_form"
        ) {
          advance("Tue 13");
          advance("11:30");
        }
        if (
          step.componentType === "approval_pending" ||
          step.componentType === "confirmation"
        ) {
          if (sim === booking)
            expect(stage.getByText(/Tue 13 · 11:30/)).toBeTruthy();
        }
        advance(step.availableActions[0]);
      }
      expect(
        stage.getByRole("heading", { name: alternative.screens[0].title }),
      ).toBeTruthy();
      expect(p.onApprove).not.toHaveBeenCalled();
    }, 20000);
  }
it("retains preview edits on back, clears on reset and context change", () => {
  const { rerender } = render(<Prototype alternative={cart} context="Cake" />);
  click("Increase quantity");
  click("Add to cart");
  click("Checkout");
  click("Delivery");
  fireEvent.change(screen.getByLabelText("Sample address"), {
    target: { value: "Demo lane" },
  });
  click("Back");
  click("Checkout");
  expect(screen.getByDisplayValue("Demo lane")).toBeTruthy();
  click("Reset");
  expect(screen.getByText("1")).toBeTruthy();
  click("Add to cart");
  rerender(<Prototype alternative={cart} context="Tea" />);
  expect(screen.getByText("Choose a cake")).toBeTruthy();
  expect(screen.getByText("Tea")).toBeTruthy();
});
it("compares, switches and dismisses with Escape without approval", () => {
  const p = props();
  const { rerender } = render(<Simulator {...p} />);
  click("Compare & review");
  expect(within(screen.getByRole("table")).getByText("high")).toBeTruthy();
  click("Back to preview");
  click("Add to cart");
  fireEvent.click(screen.getByRole("button", { name: /Payment link/ }));
  expect(p.onSelect).toHaveBeenCalledExactlyOnceWith("link");
  rerender(<Simulator {...p} alternativeId="link" />);
  expect(screen.getByText("Select cake")).toBeTruthy();
  fireEvent.keyDown(document, { key: "Escape" });
  expect(p.onClose).toHaveBeenCalledTimes(1);
  expect(p.onApprove).not.toHaveBeenCalled();
});
it("requires explicit approval and guards repeated clicks", () => {
  const p = props();
  render(<Simulator {...p} />);
  click("Compare & review");
  click("Approve workflow");
  click("Approve workflow");
  expect(p.onApprove).toHaveBeenCalledTimes(1);
});
it("rejects bad targets, unsafe props, duplicate steps and missing selections", () => {
  const bad = structuredClone(link);
  const first = bad.screens[0];
  first.props = { nextId: "unknown" };
  expect(validPath(bad)).toBe(false);
  first.props = { nextId: bad.screens[2].id };
  expect(validPath(bad)).toBe(true);
  first.props = { html: "<b>test</b>" };
  expect(validPath(bad)).toBe(false);
  first.props = {};
  first.id = bad.screens[1].id;
  expect(validPath(bad)).toBe(false);
  const p = props();
  render(<Simulator {...p} alternativeId="unknown" />);
  expect(screen.getByRole("alert")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Approve workflow" })).toBeNull();
  expect(p.onApprove).not.toHaveBeenCalled();
});
it("renders additional screen families from configuration and reflects local choices", () => {
  const kinds: Screen["componentType"][] = [
    "signup_form",
    "login_form",
    "admin_dashboard",
    "content_editor",
    "product_details",
    "time_slot_picker",
    "contact_form",
    "message_preview",
  ];
  const alternative = {
    ...link,
    screens: kinds.map((componentType, i) => ({
      componentType,
      id: String(i),
      title: componentType,
      props: {},
      availableActions: ["Continue"],
    })),
  };
  render(<Prototype alternative={alternative} context="Demo" />);
  click("Sam (demo)");
  click("Continue");
  expect(screen.getByText("Sam (demo)").getAttribute("aria-pressed")).toBe(
    "true",
  );
  click("Continue");
  click("Continue");
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "New draft" },
  });
  click("Continue");
  click("Continue");
  click("16:00");
  click("Continue");
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "My enquiry" },
  });
  click("Continue");
  expect(screen.getByText("My enquiry")).toBeTruthy();
  expect(screen.getByText("New draft")).toBeTruthy();
});
it("isolates real store previews and restores edited checklist items across switches", () => {
  const store = useProjectStore.getState;
  store().createProject(bakery);
  const current = () => activeProject(store())!;
  function Host() {
    const s = useProjectStore();
    return s.ui.activeSimulationId ? (
      <Simulator
        simulation={activeProject(s)!.simulations[0]}
        alternativeId={s.ui.alternativeId!}
        onSelect={s.selectSimulationAlternative}
        onApprove={s.approveWorkflow}
        onClose={s.closeSimulator}
      />
    ) : (
      <button onClick={() => s.openSimulator(payment.id)}>Open</button>
    );
  }
  const before = structuredClone(current());
  render(<Host />);
  function option(name: RegExp, pressed?: boolean) {
    const options = screen.getByRole("group", { name: "Workflow options" });
    return within(options).getByRole("button", { name, pressed });
  }
  function cartPreview() {
    click("Open");
    fireEvent.click(option(/Integrated checkout/));
    click("Add to cart");
  }
  cartPreview();
  click("Cancel");
  expect(current()).toEqual(before);
  cartPreview();
  click("Compare & review");
  click("Approve workflow");
  expect(current().revision).toBe(before.revision + 1);
  const item = current().deliverables.find((d) => d.alternativeId === "cart")!;
  cleanup();
  store().updateDeliverable(item.id, "Edited basket");
  render(<Host />);
  click("Open");
  expect(option(/Integrated checkout/, true)).toBeTruthy();
  fireEvent.click(option(/Payment link/, false));
  click("Compare & review");
  click("Approve workflow");
  expect(
    current().deliverables.find((d) => d.id === item.id)?.includedInScope,
  ).toBe(false);
  cartPreview();
  click("Compare & review");
  click("Approve workflow");
  expect(current().deliverables.find((d) => d.id === item.id)).toMatchObject({
    title: "Edited basket",
    includedInScope: true,
  });
}, 20000);
it("keeps the booking selection while reviewing and moves keyboard focus to the new view", () => {
  const p = {
    ...props(),
    simulation: booking,
    alternativeId: booking.alternatives[0].id,
  };
  render(<Simulator {...p} />);
  click("Tue 13");
  click("11:30");
  click("Reserve");
  expect(screen.queryByRole("button", { name: "Approve workflow" })).toBeNull();
  click("Compare & review");
  expect(document.activeElement?.textContent).toBe(
    "What changes in the brief?",
  );
  click("Back to preview");
  expect(document.activeElement?.textContent).toBe(
    "How should customers book?",
  );
  expect(screen.getByText(/Tue 13 · 11:30/)).toBeTruthy();
  expect(p.onApprove).not.toHaveBeenCalled();
});
