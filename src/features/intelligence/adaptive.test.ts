import { vi, it, expect, beforeEach, afterEach } from "vitest";
import {
  project,
  clarificationInput,
  type ClarificationResult,
} from "@/shared/contracts";
import { fixtures } from "@/shared/fixtures";
import { clarificationFor } from "@/shared/domain/context";
import { intelligenceClient } from "@/shared/services/intelligenceClient";
import { useProjectStore, activeProject, readinessScore } from "@/shared/store";
import { buildProject } from "./projectBuilder";
import { buildClarification, mockProposal } from "./clarification";
import { mock } from "./mock";
vi.mock("server-only", () => ({}));
const store = useProjectStore.getState;
const current = () => activeProject(store())!;
const task = () => store().ui.clarification!;
const pending = () => task().pending!;
const http = vi.fn();
beforeEach(() => {
  vi.stubEnv("AI_MODE", "mock");
  vi.stubGlobal("fetch", http);
  http.mockReset();
  useProjectStore.setState(useProjectStore.getInitialState(), true);
  store().createProject(fixtures[0]);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
it("checks associations and evidence before sending any context", () => {
  const c = clarificationFor(current(), "Q-07", "UPI");
  expect(clarificationInput.safeParse({ ...c, answer: "  " }).success).toBe(
    false,
  );
  expect(
    clarificationInput.safeParse({ ...c, requirementId: "R-05" }).success,
  ).toBe(false);
  c.context!.originalRequest = "different";
  expect(clarificationInput.safeParse(c).success).toBe(false);
});
it("previews and rejects, then atomically approves once and preserves reviewer edits", async () => {
  store().updateRequirement("R-07", "Edited payment");
  const before = structuredClone(current());
  await store().requestClarification("Q-07", "UPI after approval");
  expect(
    store().previewClarification()?.impact?.newlyApplicableQuestions[0]
      .question,
  ).toContain("UPI");
  store().rejectClarification(task().requestId);
  expect(current()).toEqual(before);
  await store().requestClarification("Q-07", "UPI after approval");
  const id = pending().proposal!.proposalId;
  store().approveClarification(id);
  store().approveClarification(id);
  expect(current().revision).toBe(before.revision + 1);
  expect(current().decisions).toHaveLength(1);
  expect(current().requirements[6].title).toBe("Edited payment");
  expect(current().questions.at(-1)?.status).toBe("pending");
  store().answerQuestion("Q-07", "Cash");
  expect(current().questions.at(-1)?.status).toBe("inactive");
  expect(http).not.toHaveBeenCalled();
});
it("records uncertainty and partial timing without approving or improving readiness", async () => {
  const before = readinessScore(current());
  for (const [answer, status] of [
    ["I'm not sure yet.", "unresolved"],
    ["Whenever possible, maybe next month", "partially_resolved"],
  ]) {
    await store().requestClarification("Q-06", answer);
    expect(pending().proposal?.resolutionStatus).toBe(status);
    store().approveClarification(pending().proposal!.proposalId);
    expect(
      current().questions.find((q) => q.id === "Q-06")?.answer,
    ).toBeUndefined();
    expect(readinessScore(current())).toEqual(before);
  }
});
it("invalidates preview on edit and retries against the new revision", async () => {
  await store().requestClarification("Q-07", "UPI");
  const id = pending().proposal!.proposalId;
  store().updateObjective("newer");
  store().approveClarification(id);
  expect(current().decisions).toHaveLength(0);
  expect(task().error).toBeTruthy();
  await store().retryClarification();
  expect(pending().proposal?.baseRevision).toBe(current().revision);
});
it("discards duplicated, superseded, foreign and late responses", async () => {
  const first = Promise.withResolvers<ClarificationResult>();
  const spy = vi
    .spyOn(intelligenceClient, "clarifyRequirement")
    .mockImplementation(mock.clarifyRequirement)
    .mockReturnValueOnce(first.promise);
  const input = clarificationFor(current(), "Q-07", "first");
  const waiting = store().requestClarification("Q-07", "first");
  await store().requestClarification("Q-07", "first");
  expect(spy).toHaveBeenCalledOnce();
  await store().requestClarification("Q-07", "second");
  first.resolve(mockProposal(input));
  await waiting;
  expect(pending().answer).toBe("second");
  const foreign = mockProposal(input);
  foreign.proposal!.projectId = "foreign";
  spy.mockResolvedValueOnce(foreign);
  await store().requestClarification("Q-07", "first");
  expect(task().error).toBeTruthy();
  const late = store().requestClarification("Q-07", "late");
  store().createProject(fixtures[1]);
  await late;
  expect(task()).toBeUndefined();
  expect(current().decisions).toEqual([]);
});
it("keeps known options local and separates custom Groq interpretation from opt-in scope", async () => {
  vi.stubEnv("AI_MODE", "live");
  vi.stubEnv("GROQ_API_KEY", "test");
  await store().requestClarification("Q-06", "Flexible launch");
  expect(pending().proposal?.resolutionStatus).toBe("resolved");
  expect(http).not.toHaveBeenCalled();
  http.mockResolvedValueOnce(
    Response.json({
      choices: [
        {
          message: {
            content: JSON.stringify({
              interpretation: "Staff check UPI",
              status: "resolved",
              assumptions: [],
              deliverables: ["Payment log"],
              risks: [],
              conflicts: [],
              followUps: [
                {
                  title: "Verification",
                  question: "Who checks payment?",
                  why: "Avoid missed payments",
                  priority: "critical",
                },
              ],
            }),
          },
        },
      ],
    }),
  );
  await store().requestClarification("Q-07", "I verify UPI payments");
  expect(http).toHaveBeenCalledOnce();
  expect(pending().proposedDeliverables[0].includedInScope).toBe(false);
  expect(
    store().previewClarification()?.impact?.addedDeliverables,
  ).toHaveLength(0);
  store().approveClarification(pending().proposal!.proposalId, false, [
    pending().proposedDeliverables[0].id,
  ]);
  expect(current().deliverables.at(-1)?.title).toBe("Payment log");
});
it("requires explicit replacement of an earlier decision and retains its history", async () => {
  store().answerQuestion("Q-06", "15 January");
  const input = clarificationFor(current(), "Q-06", "End of February");
  const result = mockProposal(input);
  Object.assign(result.proposal!, {
    resolutionStatus: "contradictory",
    contradictions: [
      {
        earlier: "15 January",
        conflicting: input.answer,
        reason: "Date change",
        question: "Which date?",
        requirementId: "R-06",
      },
    ],
  });
  vi.spyOn(intelligenceClient, "clarifyRequirement").mockResolvedValue(result);
  await store().requestClarification("Q-06", input.answer);
  expect(store().previewClarification()?.impact).toBeUndefined();
  store().approveClarification(result.proposal!.proposalId);
  expect(current().decisions).toHaveLength(1);
  await store().retryClarification();
  store().approveClarification(result.proposal!.proposalId, true);
  expect(current().decisions[1].previousValue).toBe("15 January");
});
it("rejects cycles and invalid parent decisions", () => {
  const p = structuredClone(current());
  p.requirements[6].dependencies = [
    { questionId: "Q-07", alternativeId: "cart" },
  ];
  expect(project.safeParse(p).success).toBe(false);
  p.requirements[6].dependencies = [];
  p.requirements[6].parentDecisionId = "absent";
  expect(project.safeParse(p).success).toBe(false);
});

it("holds conflicting payment evidence open and blocks contradictory scope", () => {
  const rows = (quote: string) => ({
    title: quote,
    description: quote,
    category: "scope",
    status: "confirmed",
    priority: "critical",
    quote,
    occurrence: 1,
    question: null,
    deliverable: true,
  });
  const source = "No online payments. Customers must pay online.";
  const p = buildProject(source, {
    title: "Order site",
    category: "website",
    objective: "Orders",
    requirements: [
      rows("No online payments"),
      rows("Customers must pay online"),
    ],
  });
  expect(p.requirements[0].status).toBe("unclear");
  expect(p.risks[0].evidence[0].quote).toBe(source);
  expect(p.deliverables).toHaveLength(0);
  const excluded = buildProject("No online payments. Build a website.", {
    title: "Site",
    category: "website",
    objective: "Site",
    requirements: [
      { ...rows("No online payments"), status: "excluded" },
      {
        ...rows("website"),
        status: "open",
        question: {
          text: "How should orders work?",
          why: "Choose scope",
          risk: null,
          simulation: "payment",
          options: [],
        },
      },
    ],
  });
  expect(excluded.simulations).toHaveLength(0);
  const conflict = mockProposal(
    clarificationFor(excluded, "Q-02", "Let's integrate a payment gateway."),
  );
  expect(conflict.proposal?.contradictions[0].earlier).toBe(
    "No online payments",
  );
  expect(conflict.proposal?.resolutionStatus).toBe("contradictory");
});
it("keeps omitted design formats open without promising extra deliverables", () => {
  const p = buildProject("Create a logo", {
    title: "Logo",
    category: "branding",
    objective: "Design",
    requirements: [
      {
        title: "Logo",
        description: "Logo",
        category: "asset",
        priority: "important",
        quote: "logo",
        occurrence: 1,
        status: "confirmed",
        deliverable: true,
        question: null,
      },
    ],
  });
  expect(p.questions[0].question).toContain("file formats");
  expect(p.deliverables).toHaveLength(1);
  expect(p.simulations).toHaveLength(0);
});

it("does not infer a gateway from UPI after manual approval", () => {
  const result = buildClarification(
    clarificationFor(current(), "Q-07", "UPI after I approve the order"),
    {
      interpretation: "UPI after approval",
      status: "resolved",
      conflicts: [],
      risks: [],
      assumptions: [],
      deliverables: ["Gateway integration"],
      followUps: [
        {
          title: "Service",
          question: "Which gateway?",
          priority: "critical",
          why: "Integration",
        },
      ],
    },
  );
  expect(result.newQuestions[0].question).toContain("verify payment");
  expect(result.proposedDeliverables).toEqual([]);
});
it("separates explicit pickup and no delivery from tentative payment", () => {
  const p = buildProject(
    "Students should order before lunch and collect the food later. No delivery. Maybe UPI too, not sure.",
    {
      title: "Canteen",
      category: "ecommerce",
      objective: "Ordering",
      requirements: [
        {
          title: "UPI",
          description: "Payment",
          category: "scope",
          priority: "important",
          quote: null,
          occurrence: 0,
          status: "open",
          deliverable: false,
          question: {
            text: "Which gateway?",
            why: "Payment",
            simulation: "payment",
            risk: null,
            options: [],
          },
        },
      ],
    },
  );
  expect(p.requirements.map((r) => r.status)).toEqual([
    "unclear",
    "excluded",
    "confirmed",
  ]);
  expect(p.simulations).toEqual([]);
  expect(p.deliverables).toEqual([]);
  expect(p.requirements[0].evidence[0].quote).toBe("Maybe UPI too, not sure");
});
