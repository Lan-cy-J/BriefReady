import { it, expect } from "vitest";
import { buildProject } from "./projectBuilder";
import { buildClarification } from "./clarification";
import { daysUntilDate } from "./timing";
import { clarificationFor } from "@/shared/domain/context";
import {
  includedDeliverables,
  objectiveNeedsReview,
} from "@/shared/domain/scope";
import { useProjectStore, activeProject } from "@/shared/store";
import { restore, serialize } from "@/shared/store/persistence";

const source =
  "Build a website. Users book classes and pay online. I edit my portfolio myself. Make it modern. Launch soon.";
function row(
  title: string,
  quote: string | null,
  question?: string,
  simulation?: string,
  capability = 0,
) {
  return {
    title,
    description: title,
    category: "capability",
    status: question ? "open" : "confirmed",
    quote,
    occurrence: quote ? 1 : 0,
    priority: "important",
    deliverable: false,
    capability,
    question: question
      ? {
          text: question,
          why: "Scope",
          simulation: simulation ?? null,
          risk: null,
          options: [],
        }
      : null,
  };
}
const data = {
  title: "Studio",
  category: "website",
  objective: "Book and pay",
  requirements: [
    row("Website", "website"),
    row("Class booking", "book classes"),
    row("Online payments", "pay online"),
    row("Owner portfolio editing", "I edit my portfolio myself"),
    row("Modern style", "modern", "What style?"),
    row("Launch", "soon", "When is launch?"),
    row("Booking approval", null, "Approve bookings?", "booking", 2),
    row("Payment workflow", null, "How to pay?", "payment", 3),
    row("Publishing", null, "Publish directly?", "content_management", 4),
  ],
};
it.each([
  ["Deliver one SVG file by 15 March 2027.", "15 March 2027"],
  ["Launch by 15 March 2027.", "15 March 2027"],
  ["Publish by 2028-02-29.", "2028-02-29"],
  ["Final deadline: July 8, 2028.", "July 8, 2028"],
])("repairs a redundant deadline confirmation for %s", (source, date) => {
  const p = buildProject(source, {
    ...data,
    requirements: [
      {
        ...row(
          "Deadline",
          date,
          "Is " + date + " the final delivery deadline?",
        ),
        category: "deadline",
      },
    ],
  });
  expect(p.requirements[0]).toMatchObject({
    status: "confirmed",
    evidence: [{ quote: date }],
  });
  expect(p.objective).toContain(date);
  expect(p.questions).toHaveLength(0);
  expect(p.decisions).toHaveLength(0);
});
it.each([
  "Hopefully by March",
  "ASAP",
  "Around March",
  "Launch hopefully by 15 March 2027.",
  "Launch by 15 March 2027 if assets arrive.",
  "Launch by 15 March 2027. Launch by 22 March 2027.",
  "Launch by 15 March 2027. The launch date is provisional.",
  "Launch by 31 February 2027.",
])("retains an uncertain or conflicting date for %s", (source) => {
  const p = buildProject(source, {
    ...data,
    requirements: [
      {
        ...row("Deadline", source, "Is the deadline final?"),
        category: "deadline",
      },
    ],
  });
  expect(p.requirements[0].status).toBe("unclear");
  expect(p.questions[0].status).toBe("pending");
});
it("normalizes independent numbering and separates compound preferences with exact spans", () => {
  const p = buildProject("Build a website. Make it premium and intuitive.", {
    ...data,
    requirements: [
      row("Site", "website", undefined, undefined, 1),
      row("Style", "premium and intuitive", "What style?", undefined, 2),
    ],
  });
  expect(p.requirements.map((r) => r.evidence[0].quote)).toEqual([
    "website",
    "premium",
    "intuitive",
  ]);
});
it("keeps comparisons when the provider merges or omits workflow rows", () => {
  const p = buildProject(source, {
    ...data,
    requirements: [
      row("Website", "website"),
      row("Owner portfolio editing", "I edit my portfolio myself"),
      row("Payment method", "pay online", "How to pay online?", "payment"),
    ],
  });
  expect(
    p.simulations.some((x) => x.simulationType === "content_management"),
  ).toBe(true);
  const split = buildProject("Members should pay online.", {
    ...data,
    requirements: [
      row("Payments", "pay online", "How to pay online?", "payment"),
    ],
  });
  expect(split.requirements.slice(0, 2).map((r) => r.status)).toEqual([
    "missing",
    "confirmed",
  ]);
  expect(split.deliverables).toHaveLength(1);
});
it("does not treat a workflow selection as a sign-off test", () => {
  const p = buildProject(source, {
    ...data,
    requirements: data.requirements.map((r) =>
      r.question?.simulation ? { ...r, category: "acceptance" } : r,
    ),
  });
  expect(
    p.requirements
      .filter((r) => r.category === "acceptance")
      .map((r) => r.title),
  ).toEqual(["Acceptance criteria"]);
});
const store = useProjectStore.getState;
const current = () => activeProject(store())!;
it("keeps independent confirmed outputs, unclear style and missing simulated choices", () => {
  const p = buildProject(source, data);
  expect(p.requirements.slice(0, 9).map((r) => r.status)).toEqual([
    ...Array(4).fill("confirmed"),
    "unclear",
    "unclear",
    "missing",
    "missing",
    "missing",
  ]);
  expect(p.simulations.map((s) => s.simulationType)).toEqual([
    "booking",
    "payment",
    "content_management",
  ]);
  expect(includedDeliverables(p).map((d) => d.title)).toEqual(
    data.requirements.slice(0, 4).map((r) => r.title),
  );
  expect(() =>
    buildProject(source, {
      ...data,
      requirements: [row("Modern website", "website")],
    }),
  ).toThrow();
  expect(() =>
    buildProject(source, {
      ...data,
      requirements: [row("Modern design", "modern")],
    }),
  ).toThrow();
  expect(() =>
    buildProject(source, {
      ...data,
      requirements: [row("Online payment", "website")],
    }),
  ).toThrow();
  const definition = "Simple means under 3 clicks";
  expect(
    buildProject(definition, {
      ...data,
      requirements: [row("Simple navigation", definition)],
    }).requirements[0].status,
  ).toBe("confirmed");
});
it("retires a capability with its branch and restores history without overwriting edits", () => {
  const p = buildProject(source, data);
  store().createProject(p);
  store().openSimulator(p.simulations[0].id);
  store().approveWorkflow();
  expect(includedDeliverables(current()).map((d) => d.title)).not.toContain(
    "Class booking",
  );
  store().excludeRequirement("R-02", "Later");
  expect(current().objective).not.toMatch(/book/i);
  expect(current().questions.find((q) => q.id === "Q-07")?.status).toBe(
    "inactive",
  );
  store().updateObjective("Manual summary");
  store().restoreRequirement("R-02");
  const saved = restore(serialize([current()]))[0];
  expect(saved.objective).toBe("Manual summary");
  expect(objectiveNeedsReview(saved)).toBe(true);
  store().resetObjective();
  expect(current().objective).toContain("Class booking");
  expect(current().decisions).toHaveLength(1);
});
it("replaces a historical exclusion only on approval", () => {
  const p = buildProject("No online payments.", {
    ...data,
    objective: "Without payments",
    requirements: [
      {
        ...row("No online payments", "No online payments"),
        status: "excluded",
      },
    ],
  });
  store().createProject(p);
  store().startReconsideration("R-01");
  store().approveReconsideration(current().questions[0].id, "Stripe Checkout");
  expect(current().objective).toBe("Stripe Checkout");
  expect(current().originalObjective).toBe("Without payments");
  expect(includedDeliverables(current())[0].title).toBe("Stripe Checkout");
});
const raw = {
  status: "resolved",
  interpretation: "Launch",
  followUps: [],
  risks: [],
  assumptions: [],
  deliverables: [],
  conflicts: [],
};
it("uses UTC calendar days and suppresses redundant or assumed deadline dependencies", () => {
  const answer = "Launch by 15 March 2027";
  expect(daysUntilDate(answer, new Date("2026-12-15T18:00Z"))).toBe(90);
  expect(daysUntilDate("03/04/2027")).toBeUndefined();
  expect(daysUntilDate("2027-02-29")).toBeUndefined();
  const input = clarificationFor(buildProject(source, data), "Q-06", answer);
  const result = buildClarification(input, {
    ...raw,
    followUps: [
      "Confirm firm launch date",
      "When will the gateway be set up?",
    ].map((title) => ({
      title,
      question: title,
      why: "Timing",
      priority: "critical",
    })),
    risks: [
      {
        title: "Timing",
        impact: "Over a year away",
        action: "Check date",
        severity: "high",
      },
    ],
  });
  expect(result.newQuestions).toEqual([]);
  expect(result.risks.map((r) => r.title)).toEqual(["Delivery expectations"]);
  expect(JSON.stringify(result)).not.toContain("year away");
});
it("checks conflicts against the indexed evidence, submitted answer and active approval", () => {
  store().createProject(buildProject(source, data));
  const input = () => clarificationFor(current(), "Q-07", "No booking");
  const conflict = (
    earlier: number,
    quote: string,
    answerQuote = "No booking",
  ) =>
    buildClarification(input(), {
      ...raw,
      conflicts: [
        { earlier, quote, answerQuote, reason: "Changed", question: "Keep?" },
      ],
    });
  const index =
    input().context!.relevantRequirements.findIndex((r) => r.id === "R-02") + 1;
  expect(conflict(index, "book classes").proposal?.resolutionStatus).toBe(
    "contradictory",
  );
  expect(() => conflict(index, "pay online")).toThrow();
  expect(() => conflict(index, "book classes", "book classes")).toThrow();
  store().answerQuestion("Q-07", "Instant reservations");
  expect(
    conflict(1, "Instant reservations").proposal?.contradictions[0].earlier,
  ).toBe("Instant reservations");
});

it("keeps speculative payments out of confirmed scope", () => {
  const p = buildProject(
    "We need a website. Maybe customers should pay online later.",
    {
      ...data,
      requirements: [
        row("Payment", "pay online", "Should we include payment?", "payment"),
      ],
    },
  );
  expect(p.deliverables).toHaveLength(0);
  expect(p.simulations).toHaveLength(0);
});

it("does not attach comparisons to acceptance tests or drop unqualified interface preferences", () => {
  const p = buildProject(
    "Customers should pay online. Staff want a simple interface.",
    {
      ...data,
      requirements: [
        row("Online payment", "pay online"),
        row(
          "Payment acceptance criteria",
          null,
          "Which acceptance tests verify online payments?",
          "payment",
        ),
      ],
    },
  );
  expect(p.requirements[1].category).toBe("acceptance");
  expect(
    p.questions.find((q) => q.simulatorType === "payment")?.requirementId,
  ).not.toBe("R-02");
  expect(p.simulations).toHaveLength(1);
  expect(
    p.requirements.find((r) => r.status === "unclear")?.evidence[0].quote,
  ).toBe("simple");
});

it("distinguishes vague urgency from a binding prior date after evidence checks", () => {
  const p = buildProject(source, data);
  const answer = "The site must launch by 15 March 2027.";
  const input = clarificationFor(p, "Q-06", answer);
  const conflict = {
    ...raw,
    status: "contradictory",
    conflicts: [
      {
        earlier: 1,
        quote: "soon",
        answerQuote: "15 March 2027",
        reason: "Too late",
        question: "Which date?",
      },
    ],
  };
  expect(buildClarification(input, conflict).proposal?.resolutionStatus).toBe(
    "resolved",
  );
  store().createProject(p);
  store().answerQuestion("Q-06", "1 February 2027");
  conflict.conflicts[0].quote = "1 February 2027";
  expect(
    buildClarification(clarificationFor(current(), "Q-06", answer), conflict)
      .proposal?.resolutionStatus,
  ).toBe("contradictory");
});

it("keeps model numbering out of interpretation and generated follow-ups", () => {
  const p = buildProject(source, data);
  const input = clarificationFor(p, "Q-05", "Use a minimalist style");
  const result = buildClarification(input, {
    interpretation: "Q-08 addresses R-17.",
    status: "resolved",
    assumptions: ["Question 4"],
    deliverables: [],
    conflicts: [],
    risks: [],
    followUps: [
      {
        title: "Colours",
        question: "What colours apply to Q-07?",
        why: "Confirm Q-07.",
        priority: "important",
      },
    ],
  });
  expect(result.questionId).toBe("Q-05");
  expect(
    JSON.stringify([
      result.proposal?.interpretation,
      result.proposal?.assumptions,
      result.newQuestions[0].question,
    ]),
  ).not.toMatch(/Q-08|R-17|Question 4|Q-07/);
});

it("links a single class time to booking instead of the whole website", () => {
  const p = buildProject(
    "We need a website for a yoga studio. Customers should book a class time.",
    {
      ...data,
      requirements: [
        {
          ...row("Yoga studio website", "website for a yoga studio"),
          deliverable: true,
        },
        row("Class time booking", "book a class time"),
        row("Booking confirmation", null, "Approve bookings?", "booking", 1),
      ],
    },
  );
  const booking = p.requirements.find((r) => r.title === "Class time booking")!;
  expect(
    p.requirements.find((r) => r.title === "Booking confirmation")
      ?.capabilityId,
  ).toBe(booking.id);
});
