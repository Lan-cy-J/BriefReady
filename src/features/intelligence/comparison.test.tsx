// @vitest-environment jsdom
import { it, expect, vi } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";
import { Simulator } from "@/features/simulator";
import { simulationType, project } from "@/shared/contracts";
import { buildProject } from "./projectBuilder";
import { useProjectStore, activeProject, readinessScore } from "@/shared/store";
import { previewWorkflowImpact } from "@/shared/domain/preview";

const scenarios = {
  payment: "How should clients pay online?",
  booking: "Should staff approve booking requests?",
  authentication: "How should members join?",
  enquiry: "Should clients review enquiries before sending?",
  content_management: "Who should publish portfolio updates?",
};
function studio() {
  const source =
    "Photography website for members to join, book sessions, pay online, send enquiries and publish portfolio updates.";
  const requirements = simulationType.options.map((simulation) => ({
    title: scenarios[simulation],
    description: "Open workflow",
    category: "workflow",
    status: "open",
    priority: "important",
    quote: null,
    occurrence: 0,
    deliverable: false,
    question: {
      text: scenarios[simulation],
      why: "Defines scope",
      simulation,
      options: [],
      risk: null,
    },
  }));
  return buildProject(source, {
    title: "Photography studio",
    category: "website",
    objective: "Book sessions",
    requirements,
  });
}
it("renders all five contextual families with valid paths and real activation links", () => {
  const p = studio();
  expect(p.simulations.map((s) => s.simulationType)).toEqual(
    simulationType.options,
  );
  expect(JSON.stringify(p.simulations)).not.toMatch(/bakery|trainer|cake/i);
  const ids = new Set<string>();
  for (const simulation of p.simulations)
    for (const a of simulation.alternatives) {
      expect(ids.has(a.id)).toBe(false);
      ids.add(a.id);
      expect(a.screens.at(-1)?.availableActions).toEqual(["Restart"]);
      expect(a.proposedStateChanges.activateQuestionIds.length).toBeGreaterThan(
        0,
      );
      for (const id of a.proposedStateChanges.activateQuestionIds) {
        const q = p.questions.find((q) => q.id === id)!;
        expect(q.status).toBe("inactive");
        expect(q.dependencies[0].alternativeId).toBe(a.id);
        expect(a.scopeImpact.newQuestions).toContain(q.question);
      }
      render(
        <Simulator
          simulation={simulation}
          alternativeId={a.id}
          onSelect={vi.fn()}
          onApprove={vi.fn()}
          onClose={vi.fn()}
        />,
      );
      expect(
        screen.getByRole("heading", { name: a.screens[0].title }),
      ).toBeTruthy();
      cleanup();
    }
});
it("uses the approval transition for exact preview and reverses conditional answers without inference", () => {
  const store = useProjectStore.getState;
  const active = () => activeProject(store())!;
  const http = vi.spyOn(globalThis, "fetch");
  store().createProject(studio());
  const [sim, ...others] = active().simulations;
  for (const s of others) store().answerQuestion(s.questionId, "Reviewed");
  const [link, checkout] = sim.alternatives;
  store().answerQuestion(sim.questionId, "Other method");
  const before = structuredClone(active());
  store().openSimulator(sim.id);
  store().selectSimulationAlternative(checkout.id);
  const impact = store().previewWorkflowImpact()!;
  expect(active()).toEqual(before);
  expect(impact.projected.score).toBeLessThan(impact.current.score);
  store().approveWorkflow();
  expect(readinessScore(active())).toEqual(impact.projected);
  const q = checkout.proposedStateChanges.activateQuestionIds[0];
  store().answerQuestion(q, "Example service");
  const d = active().deliverables[0];
  store().updateDeliverable(d.id, "Reviewer edit");
  for (const a of [link, checkout, checkout]) {
    const expected = previewWorkflowImpact(active(), a)!;
    store().openSimulator(sim.id);
    store().selectSimulationAlternative(a.id);
    store().approveWorkflow();
    expect(readinessScore(active())).toEqual(expected.projected);
    expect(active().questions.find((x) => x.id === q)?.status).toBe(
      a === link ? "inactive" : "answered",
    );
  }
  expect(active().deliverables.find((x) => x.id === d.id)?.title).toBe(
    "Reviewer edit",
  );
  expect(active().decisions.filter((d) => d.alternativeId)).toHaveLength(3);
  expect(project.safeParse(active()).success).toBe(true);
  expect(http).not.toHaveBeenCalled();
  http.mockRestore();
});
