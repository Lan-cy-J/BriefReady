// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { it, expect, afterEach, vi } from "vitest";
import { fitness } from "@/shared/fixtures/fitness";
import { activeProject, useProjectStore } from "@/shared/store";
import { Simulator } from "../Simulator";
import { checkpointKey, record, restore } from "./checkpoint";
import { policies } from "./policies";
import {
  move,
  start,
  status,
  path,
  scenarios,
  type Journey,
  type Scenario,
} from "./journey";
afterEach(() => {
  cleanup();
  sessionStorage.clear();
  useProjectStore.setState(useProjectStore.getInitialState());
});
function open() {
  const store = useProjectStore.getState();
  store.createProject(fitness);
  const project = activeProject(useProjectStore.getState())!;
  const simulation = project.simulations[0];
  const props = {
    simulation,
    alternativeId: simulation.alternatives[0].id,
    onApprove: vi.fn(),
    onSelect: vi.fn(),
    onClose: vi.fn(),
  };
  render(<Simulator {...props} />);
  click("Explore connected workflows", "Try sample scenarios");
  return props;
}
function click(...names: string[]) {
  for (const name of names)
    fireEvent.click(screen.getByRole("button", { name }));
}
function choose(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}
function shows(text: string) {
  expect(screen.getAllByText(text).length).toBeGreaterThan(0);
}
it("keeps a paid rejection, reason and refund consistent across both roles and replays acceptance", () => {
  const props = open(),
    snapshot = structuredClone(activeProject(useProjectStore.getState()));
  click("10:30", "Continue to payment", "Simulate failure");
  shows("Payment failed");
  click("Retry payment", "Switch to Trainer");
  choose("Reason if rejected", "Trainer unavailable");
  click("Reject request");
  shows("Required");
  shows("Cancelled");
  click("Customer");
  shows("Booking cancelled");
  expect(screen.getByText(/Trainer unavailable/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Start refund" })).toBeNull();
  click("Switch to Trainer", "Start refund");
  shows("Processing");
  click("Complete refund", "View as Customer");
  shows("Returned");
  shows("Refund completed");
  click("Try the other outcome", "Accept request");
  shows("Booking confirmed");
  shows("Paid");
  click("Review demo scope", "Save demo choice", "Back to demo");
  shows("Booking confirmed");
  expect(activeProject(useProjectStore.getState())).toEqual(snapshot);
  expect(props.onApprove).not.toHaveBeenCalled();
  expect(props.onSelect).not.toHaveBeenCalled();
  click("Single workflow");
  shows("Choose a class");
  click("Explore connected workflows", "Try sample scenarios");
  shows("Draft");
  fireEvent.keyDown(document, { key: "Escape" });
  expect(props.onClose).toHaveBeenCalledTimes(1);
}, 60000);
it("only charges after acceptance and skips refunds for an unpaid rejection", () => {
  open();
  choose("Payment timing", "after");
  click("Request a place", "Switch to Trainer", "Reject request");
  shows("No charge");
  shows("Not needed");
  click(
    "Try the other outcome",
    "Accept request",
    "Switch to Customer",
    "Pay with demo card",
  );
  shows("Booking confirmed");
  click("Undo last step");
  shows("Unpaid");
  shows("Accepted");
  click("Restart");
  shows("Draft");
  shows("Request a place");
}, 20000);
it("handles out-of-stock orders and resets local state for membership access", () => {
  open();
  choose("Scenario", "bakery");
  click(
    "Continue to payment",
    "Pay with demo card",
    "Switch to Baker",
    "Reject request",
  );
  shows("Required");
  expect(screen.getByText(/Out of stock/)).toBeTruthy();
  choose("Scenario", "member");
  shows("Locked");
  expect(screen.queryByText("Refund")).toBeNull();
  click("Contributor", "Apply for access", "Switch to Admin", "Reject request");
  shows("Application declined");
  shows("Locked");
  click("Try the other outcome", "Accept request");
  shows("Granted");
}, 20000);
it("rejects invalid and repeated transitions", () => {
  const draft = start("fitness");
  expect(move(draft, "paid")).toBe(draft);
  const paid = move(move(draft, "request"), "paid");
  for (const event of ["accept", "reject", "refund", "paid"] as const)
    expect(move(paid, event)).toBe(paid);
  const staff = { ...paid, role: "staff" as const };
  const rejected = move(staff, "reject");
  expect(move(rejected, "complete")).toBe(rejected);
  const returned = move(move(rejected, "refund"), "complete");
  expect(move(returned, "refund")).toBe(returned);
  expect(status(returned).refund).toBe("Completed");
});
it("resumes a paid request on remount without approving or replaying payment", () => {
  const props = open();
  click("10:30", "Continue to payment", "Pay with demo card");
  cleanup();
  render(<Simulator {...props} />);
  click("Explore connected workflows", "Try sample scenarios");
  shows("Check class capacity");
  shows("Paid");
  click("Restart");
  cleanup();
  render(<Simulator {...props} />);
  click("Explore connected workflows", "Try sample scenarios");
  shows("Draft");
  expect(props.onApprove).not.toHaveBeenCalled();
}, 20000);

it.each(["before", "after", "none"] as const)(
  "blocks a conflicting %s policy and allows resolution",
  (timing) => {
    const props = open();
    if (timing === "none") choose("Scenario", "member");
    if (timing === "after") choose("Payment timing", "after");
    click("Review demo scope");
    fireEvent.click(screen.getByLabelText(policies[timing].rule));
    click("Back to demo", "Review demo scope");
    expect(screen.getByRole("alert").textContent).toContain(
      policies[timing].conflict,
    );
    expect(
      screen.queryByRole("button", { name: "Save demo choice" }),
    ).toBeNull();
    click("Review conflict");
    expect(document.activeElement).toBe(
      screen.getByLabelText(policies[timing].rule),
    );
    if (timing === "none") {
      click("Remove constraint", "Save demo choice");
      shows("Choice saved");
    } else {
      click(
        "Restart with payment " +
          (timing === "before" ? "after" : "before") +
          " approval",
      );
      shows(timing === "before" ? "Request a place" : "Continue to payment");
    }
    expect(props.onApprove).not.toHaveBeenCalled();
  },
  20000,
);

it("rejects corrupt, impossible and foreign example progress", () => {
  const key = checkpointKey("a", "x");
  const draft = start("fitness");
  const pay = move(draft, "request");
  const failed = move(pay, "fail");
  expect(move(failed, "fail")).toBe(failed);
  record(key, [draft, pay, failed]);
  expect(restore(key)?.at(-1)?.stage).toBe("failed");
  expect(restore(checkpointKey("b", "x"))).toBeUndefined();
  expect(restore(checkpointKey("a", "y"))).toBeUndefined();
  const data = JSON.parse(sessionStorage.getItem(key)!);
  for (const raw of [
    "{",
    "null",
    JSON.stringify({ ...data, scenario: "constructor" }),
    JSON.stringify({ ...data, choice: "other" }),
    JSON.stringify({ ...data, steps: ["confirmed"] }),
    JSON.stringify({ ...data, steps: ["pay", "failed", "failed"] }),
  ]) {
    sessionStorage.setItem(key, raw);
    expect(restore(key)).toBeUndefined();
  }
});
it("keeps the demo usable when tab storage is disabled", () => {
  const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  try {
    open();
    click("Continue to payment", "Pay with demo card");
    shows("Paid");
    expect(screen.getByText(/Tab storage is unavailable/)).toBeTruthy();
  } finally {
    spy.mockRestore();
  }
}, 20000);
it("can finish every supported branch from either role, including failed payments and refunds", () => {
  const actions = [
    "request",
    "paid",
    "fail",
    "accept",
    "reject",
    "refund",
    "complete",
  ] as const;
  let routes = 0;
  function walk(s: Journey, depth: number) {
    expect(depth).toBeLessThan(9);
    const { index, labels } = path(s);
    expect(index).toBeGreaterThanOrEqual(0);
    expect(index).toBeLessThan(labels.length);
    const next: Journey[] = [];
    for (const role of ["staff", "customer"] as const) {
      const state = { ...s, role };
      for (const action of actions) {
        const result = move(state, action);
        if (result === state) continue;
        expect(move(result, action)).toBe(result);
        next.push(result);
      }
    }
    if (next.length === 0) {
      expect(
        s.stage === "confirmed" ||
          s.stage === "refunded" ||
          (s.stage === "rejected" && s.timing !== "before"),
      ).toBe(true);
      expect(index).toBe(labels.length - 1);
      routes++;
    }
    for (const n of next) walk(n, depth + 1);
  }
  for (const scenario of Object.keys(scenarios) as Scenario[]) {
    const config = scenarios[scenario];
    for (const timing of scenario === "member"
      ? (["none"] as const)
      : (["before", "after"] as const))
      for (const choice of config.options)
        for (const reason of config.reasons)
          walk({ ...start(scenario, timing), choice, reason }, 0);
  }
  expect(routes).toBe(92);
});
it("guides a role switch during payment and recovers through the customer controls", () => {
  open();
  click("Trainer");
  shows("No request yet");
  click("Switch to Customer", "Continue to payment", "Trainer");
  shows("Waiting for payment");
  click(
    "Switch to Customer",
    "Simulate failure",
    "Retry payment",
    "Switch to Trainer",
    "Reject request",
    "Start refund",
    "Customer",
  );
  shows("Refund processing");
  click(
    "Switch to Trainer",
    "Complete refund",
    "Try the other outcome",
    "Accept request",
    "Review demo scope",
    "Save demo choice",
  );
  expect(
    screen
      .getByRole("button", { name: "Choice saved" })
      .hasAttribute("disabled"),
  ).toBe(true);
}, 30000);
