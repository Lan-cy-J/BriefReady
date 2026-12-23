import { it, expect, vi, afterEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { analyseRequest } from "@/features/intelligence";
import { simulationType } from "@/shared/contracts";
import {
  activeProject,
  useProjectStore,
  previewWorkflowImpact,
  readinessScore,
} from "@/shared/store";
import { ImpactComparison } from "./components/ImpactComparison";
vi.mock("server-only", () => ({}));
const store = useProjectStore.getState;
const current = () => activeProject(store())!;
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  useProjectStore.setState(useProjectStore.getInitialState());
});
it("compares both alternatives for all five families through live-mode analysis with stubbed Groq transport", async () => {
  vi.stubEnv("AI_MODE", "live");
  vi.stubEnv("GROQ_API_KEY", "test-only");
  const originalRequest =
    "Photography website for members to join, book sessions, pay online, send enquiries and publish portfolio updates.";
  const questions = {
    authentication: "How should members join?",
    payment: "How should clients pay online?",
    booking: "Should staff approve booking requests?",
    enquiry: "Should clients review enquiries before sending?",
    content_management: "Who should publish portfolio updates?",
  };
  const extraction = {
    title: "Photography studio",
    category: "website",
    objective: "Book sessions",
    requirements: simulationType.options.map((simulation) => ({
      title: questions[simulation],
      description: "Open workflow",
      category: "workflow",
      status: "open",
      priority: "important",
      quote: null,
      occurrence: 0,
      deliverable: false,
      question: {
        text: questions[simulation],
        why: "Defines scope",
        simulation,
        options: [],
        risk: null,
      },
    })),
  };
  const completion = vi.fn(async () =>
    Response.json({
      choices: [{ message: { content: JSON.stringify(extraction) } }],
    }),
  );
  vi.stubGlobal("fetch", completion);
  const p = await analyseRequest({ originalRequest });
  expect(p.analysisMode).toBe("live");
  expect(p.simulations.map((s) => s.simulationType)).toEqual(
    simulationType.options,
  );
  store().createProject(p);
  for (const s of p.simulations)
    store().answerQuestion(s.questionId, "Custom workflow");
  for (const [index, s] of p.simulations.entries()) {
    const before = structuredClone(current());
    const columns = s.alternatives.map((option) => ({
      option,
      impact: previewWorkflowImpact(before, option),
    }));
    const html = renderToStaticMarkup(
      <ImpactComparison
        columns={columns}
        selected={s.alternatives[1]}
        standalone={false}
      />,
    );
    const text = html
      .replace(/<[^>]+>/g, "")
      .replaceAll("&#x27;", "'")
      .replaceAll("&amp;", "&");
    for (const { impact } of columns) {
      expect(impact).toBeDefined();
      expect(text).toContain(
        "Current" +
          impact!.current.score +
          "%→Projected" +
          impact!.projected.score +
          "%",
      );
      for (const d of impact!.addedDeliverables)
        expect(text).toContain(d.title);
      for (const q of impact!.newlyApplicableQuestions)
        expect(text).toContain(q.question);
      for (const dep of impact!.dependencies) expect(text).toContain(dep);
    }
    expect(current()).toEqual(before);
    const expected = columns[1].impact!;
    if (index === 0)
      expect(expected.projected.score).toBeLessThan(expected.current.score);
    store().openSimulator(s.id);
    store().selectSimulationAlternative(s.alternatives[1].id);
    store().approveWorkflow();
    expect(readinessScore(current())).toEqual(expected.projected);
  }
  expect(completion).toHaveBeenCalledTimes(1);
});
