// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { it, expect, afterEach, vi } from "vitest";
import { fitness } from "@/shared/fixtures/fitness";
import { activeProject, useProjectStore } from "@/shared/store";
import { Simulator } from "../Simulator";
import { move, start, status } from "./journey";
afterEach(() => {
  cleanup();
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
  click("Connected demo");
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
  click("Connected demo");
  shows("Draft");
  fireEvent.keyDown(document, { key: "Escape" });
  expect(props.onClose).toHaveBeenCalledTimes(1);
}, 15000);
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
});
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
});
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
