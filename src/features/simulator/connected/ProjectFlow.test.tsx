// @vitest-environment jsdom
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { afterEach, it, expect, vi } from "vitest";
import { project, type Project } from "@/shared/contracts";
import { bakery } from "@/shared/fixtures/bakery";
import { fitness } from "@/shared/fixtures/fitness";
import {
  activeProject,
  useProjectStore,
  previewWorkflowImpact,
} from "@/shared/store";
import { Simulator } from "../Simulator";
import { workflow, partner } from "./projectPlan";

const store = useProjectStore.getState;
const active = () => activeProject(store())!;
afterEach(() => {
  cleanup();
  useProjectStore.setState(useProjectStore.getInitialState());
});
function paired() {
  const p = structuredClone(bakery);
  p.analysisMode = "live";
  p.title = "Workshop studio";
  const b = structuredClone(fitness.simulations[0]);
  const q = structuredClone(
    fitness.questions.find((q) => q.id === b.questionId)!,
  );
  const r = structuredClone(
    fitness.requirements.find((r) => r.id === b.requirementId)!,
  );
  b.id = "S-20";
  b.requirementId = r.id = q.requirementId = "R-20";
  b.questionId = q.id = "Q-20";
  r.linkedQuestionIds = [q.id];
  b.projectContext = "Workshop session";
  p.simulations.push(b);
  p.questions.push(q);
  p.requirements.push(r);
  return project.parse(p);
}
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
