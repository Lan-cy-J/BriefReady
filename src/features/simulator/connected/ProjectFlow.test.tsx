// @vitest-environment jsdom
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { afterEach, it, expect, vi } from "vitest";
import { type Project } from "@/shared/contracts";
import { bakery } from "@/shared/fixtures/bakery";
import { fitness } from "@/shared/fixtures/fitness";
import {
  activeProject,
  useProjectStore,
  previewWorkflowImpact,
} from "@/shared/store";
import { Simulator } from "../Simulator";
import { workflow, partner, plan } from "./projectPlan";

const store = useProjectStore.getState;
const active = () => activeProject(store())!;
afterEach(() => {
  cleanup();
  useProjectStore.setState(useProjectStore.getInitialState());
});
import { paired } from "@/shared/fixtures/paired";
function click(...labels: string[]) {
  for (const name of labels)
    fireEvent.click(screen.getByRole("button", { name }));
}
function choose(name: string, value: string) {
  fireEvent.change(screen.getByRole("combobox", { name }), {
    target: { value },
  });
}
function open(p: Project) {
  store().createProject(p);
  const sim = active().simulations[0];
  const props = {
    simulation: sim,
    alternativeId: sim.alternatives[0].id,
    onSelect: vi.fn(),
    onApprove: vi.fn(),
    onClose: vi.fn(),
  };
  render(<Simulator {...props} />);
  click("Explore connected workflows");
  return props;
}
it("previews the actual project and hands only a single selected option back for review", () => {
  const props = open(fitness);
  expect(screen.getByText(/No matching payment/)).toBeTruthy();
  expect(screen.queryByText("Payment timing")).toBeNull();
  const snapshot = structuredClone(active());
  click("Reserve time");
  expect(screen.getByText("Booking confirmed.")).toBeTruthy();
  choose("Booking rules", "review");
  click(
    "Send for staff review",
    "Reject request",
    "Try the other outcome",
    "Accept request",
  );
  const impact = previewWorkflowImpact(
    active(),
    props.simulation.alternatives[1],
  )!;
  expect(
    screen.getByText(
      impact.current.score + "% → " + impact.projected.score + "%",
    ),
  ).toBeTruthy();
  expect(screen.getAllByText("Booking request queue").length).toBeGreaterThan(
    0,
  );
  expect(active()).toEqual(snapshot);
  click("Review this choice");
  expect(props.onSelect).toHaveBeenCalledWith("review");
  expect(props.onApprove).not.toHaveBeenCalled();
}, 30000);
it("links two active workflows from a live-shaped project and isolates both outcomes", () => {
  const props = open(paired());
  const snapshot = structuredClone(active());
  expect(screen.getByText(/Live brief/)).toBeTruthy();
  fireEvent.click(screen.getByLabelText(/Try together with Booking rules/));
  expect(screen.getByRole("alert").textContent).toContain("Instant booking");
  choose("Booking rules", "review");
  expect(
    screen.queryByRole("button", { name: "Review this choice" }),
  ).toBeNull();
  click("Send for staff review", "Reject request");
  expect(screen.getByText(/No charge or refund/)).toBeTruthy();
  choose("Payment workflow", "cart");
  choose("Proposed payment timing", "before");
  click(
    "Continue to payment",
    "Simulate failure",
    "Retry payment",
    "Reject request",
    "Start refund",
    "Complete refund",
  );
  expect(screen.getByText(/Payment returned/)).toBeTruthy();
  click("Try the other outcome", "Accept request");
  expect(screen.getByText(/Booking confirmed. Payment received/)).toBeTruthy();
  expect(active()).toEqual(snapshot);
  expect(props.onApprove).not.toHaveBeenCalled();
  expect(props.onSelect).not.toHaveBeenCalled();
}, 30000);
it("ignores excluded, stale, inactive and ambiguous workflows", () => {
  const p = paired(),
    [a, b] = p.simulations;
  expect(workflow(p, structuredClone(a))).toBeUndefined();
  const w = workflow(p, a)!;
  expect(partner(p, w)?.simulation).toBe(b);
  const r = p.requirements.find((x) => x.id === b.requirementId)!;
  r.status = "excluded";
  expect(partner(p, w)).toBeUndefined();
  r.status = "missing";
  const q = p.questions.find((x) => x.id === b.questionId)!;
  q.status = "inactive";
  expect(partner(p, w)).toBeUndefined();
  q.status = "pending";
  b.alternatives = [...b.alternatives, ...b.alternatives];
  expect(partner(p, w)).toBeUndefined();
});
it("reads an edited deliverable and a new dependent question when switching an approved choice", () => {
  store().createProject(bakery);
  store().openSimulator(active().simulations[0].id);
  store().selectSimulationAlternative("link");
  store().approveWorkflow();
  const sim = active().simulations[0];
  const d = active().deliverables.find((x) => x.alternativeId === "link")!;
  store().updateDeliverable(d.id, "Edited link delivery");
  const current = active();
  render(
    <Simulator
      simulation={current.simulations[0]}
      alternativeId={sim.alternatives[0].id}
      onSelect={vi.fn()}
      onApprove={vi.fn()}
      onClose={vi.fn()}
    />,
  );
  click("Explore connected workflows");
  choose("Payment workflow", "cart");
  expect(screen.getAllByText(/Edited link delivery/).length).toBeGreaterThan(0);
  expect(screen.getAllByText(/Who processes refunds/).length).toBeGreaterThan(
    0,
  );
  expect(active()).toEqual(current);
}, 30000);

it("keeps payment and booking state consistent on back, retry, duplicate clicks, restart and unlink", () => {
  const props = open(paired());
  const original = structuredClone(active());
  fireEvent.click(screen.getByLabelText(/Try together with Booking rules/));
  choose("Booking rules", "review");
  choose("Payment workflow", "cart");
  choose("Proposed payment timing", "before");
  choose("Sample time", "16:00");
  click("Continue to payment", "Simulate failure");
  expect(screen.getByText("Failed · no charge")).toBeTruthy();
  click("Back one step", "Pay with demo card");
  expect(screen.getByText("Paid")).toBeTruthy();
  expect(screen.getByText("Awaiting review")).toBeTruthy();
  click("Reject request");
  fireEvent.click(screen.getByRole("button", { name: "Start refund" }), {
    detail: 2,
  });
  expect(screen.getByRole("button", { name: "Start refund" })).toBeTruthy();
  click("Start refund", "Complete refund");
  expect(screen.getByText("Refunded")).toBeTruthy();
  click("Back one step");
  expect(screen.getByText("Refund in progress")).toBeTruthy();
  click("Back one step", "Back one step", "Accept request");
  expect(screen.getByText(/Booking confirmed. Payment received/)).toBeTruthy();
  click("Restart");
  expect(screen.getByDisplayValue("10:30")).toBeTruthy();
  expect(screen.getByText("Unpaid")).toBeTruthy();
  click("Unlink workflows");
  expect(screen.queryByLabelText("Proposed payment timing")).toBeNull();
  expect(
    screen.getByRole("button", { name: "Review this choice" }),
  ).toBeTruthy();
  expect(active()).toEqual(original);
  expect(props.onApprove).not.toHaveBeenCalled();
}, 60000);

it("resets a paid preview on timing change and skips refunds for unpaid rejections", () => {
  open(paired());
  fireEvent.click(screen.getByLabelText(/Try together with Booking rules/));
  choose("Booking rules", "review");
  choose("Payment workflow", "cart");
  choose("Proposed payment timing", "before");
  click("Continue to payment", "Pay with demo card");
  choose("Proposed payment timing", "after");
  expect(screen.getByText("Unpaid")).toBeTruthy();
  click("Send for staff review", "Reject request");
  expect(screen.getByText("No charge")).toBeTruthy();
  expect(screen.queryByText("Start refund")).toBeNull();
  click("Try the other outcome", "Accept request", "Pay with demo card");
  expect(screen.getByText(/Booking confirmed. Payment received/)).toBeTruthy();
}, 60000);

it("does not collect payment from an unreachable checkout screen", () => {
  const p = paired();
  const flow = workflow(p, p.simulations[0])!;
  const option = flow.options.find((a) => a.id === "cart")!;
  const screens = option.screens;
  expect(plan([{ flow, option }], false)?.pay).toBe(true);
  screens[0].props.nextId = screens[screens.length - 1].id;
  expect(plan([{ flow, option }], false)).toBeUndefined();
  screens[0].props.nextId = screens[0].id;
  expect(plan([{ flow, option }], false)).toBeUndefined();
});

it("preserves an explicit selection over the saved booking when opening the connected view", () => {
  store().createProject(fitness);
  store().openSimulator(active().simulations[0].id);
  store().selectSimulationAlternative("review");
  store().approveWorkflow();
  const simulation = active().simulations[0];
  render(
    <Simulator
      simulation={simulation}
      alternativeId="instant"
      onSelect={vi.fn()}
      onApprove={vi.fn()}
      onClose={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: /Instant booking/ }));
  click("Explore connected workflows");
  expect(screen.getByDisplayValue("Instant booking")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Reserve time" })).toBeTruthy();
});

it("jumps between choices, preview and impact without losing a step or saving", () => {
  const props = open(paired());
  const initial = structuredClone(active());
  fireEvent.click(screen.getByLabelText(/Try together with Booking rules/));
  click("Preview");
  expect(document.activeElement?.getAttribute("aria-label")).toBe(
    "Interactive preview",
  );
  expect(screen.getByRole("alert").textContent).toContain("Instant booking");
  choose("Booking rules", "review");
  click("Preview", "Send for staff review", "Scope impact");
  expect(screen.getByRole("region", { name: "Combined scope" })).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "Approve combined workflow" }),
  ).toBeTruthy();
  expect(document.activeElement?.textContent).toBe("Scope impact");
  click("Choices");
  expect(document.activeElement?.textContent).toBe("Workflow choices");
  click("Preview", "Reject request");
  expect(screen.getByText(/No charge or refund/)).toBeTruthy();
  expect(active()).toEqual(initial);
  expect(props.onApprove).not.toHaveBeenCalled();
}, 30000);
