import { it, expect } from "vitest";
import { checked, resolveEvidence } from "./evidence";
import { buildProject } from "./projectBuilder";
import { project, verifyEvidence } from "@/shared/contracts";
import type { Extraction } from "./extraction";
import { readiness } from "@/shared/domain/readiness";
import { samples } from "@/shared/constants/samples";

function row(
  quote: string,
  occurrence = 1,
): Extraction["requirements"][number] {
  return {
    title: "Website",
    description: "Website",
    category: "capability",
    priority: "critical",
    status: "confirmed",
    deliverable: true,
    question: null,
    quote,
    occurrence,
  };
}
function draft(...requirements: Extraction["requirements"]): Extraction {
  return {
    title: "Site",
    category: "website",
    objective: "Site",
    requirements,
  };
}
it.each([
  ["we'd love", "we’d love"],
  ["we’d love", "we'd love"],
  ["“a website”", '"a website"'],
  ["a website", "“a website”"],
  ["a\r\n \twebsite", "a website"],
  ["a\u00a0\u2003website", "a website"],
  ["Cafe\u0301 website", "Café website"],
  ["Café website", "Cafe\u0301 website"],
])("stores the original UTF-16 slice for %s", (original, quote) => {
  const source = "🚀  " + original + "!";
  const p = buildProject(source, draft(row(quote)));
  expect(p.originalRequest).toBe(source);
  const e = p.requirements[0].evidence[0];
  expect(e).toMatchObject({
    startIndex: 4,
    endIndex: 4 + original.length,
    quote: original,
  });
  expect(verifyEvidence(source, e)).toBe(true);
});
it("recovers bakery punctuation but rejects expansions, ambiguous matches and bad offsets", () => {
  expect(resolveEvidence(samples.bakery, row("we’d love"))?.quote).toBe(
    "we'd love",
  );
  expect(() => resolveEvidence(samples.bakery, row("we would love"))).toThrow(
    expect.objectContaining({ reason: "quote_not_found" }),
  );
  expect(() => resolveEvidence("a  site a\nsite", row("a site"))).toThrow(
    expect.objectContaining({ reason: "invalid_occurrence" }),
  );
  expect(() =>
    checked("site", {
      source: "originalRequest",
      quote: "site",
      startIndex: 0,
      endIndex: 7,
    }),
  ).toThrow(expect.objectContaining({ reason: "invalid_offsets" }));
  expect(() =>
    resolveEvidence("site", { ...row("site"), quote: null }),
  ).toThrow(expect.objectContaining({ reason: "incorrect_source_reference" }));
});
it("rejects unsupported exact matches and negated or entirely fabricated scope", () => {
  for (const [source, quote] of [
    ["No website", "website"],
    ["We don’t need a website", "website"],
    ["No  website", "No website"],
    ["We don’t want a website", "We don't want a website"],
    ["a website", "fabricated"],
  ]) {
    expect(() =>
      buildProject(source, draft(row(quote)), { partial: true }),
    ).toThrow();
  }
  expect(() =>
    buildProject("website", draft({ ...row("website"), title: "Payment" })),
  ).toThrow(expect.objectContaining({ reason: "unsupported_interpretation" }));
});
it("isolates a failed capability, its workflow and linked risk before creating the project graph", () => {
  const question = {
    text: "Which payment method?",
    why: "Decide",
    options: [],
    simulation: "payment" as const,
    risk: null,
  };
  const workflow = {
    ...row(""),
    title: "Payment decision",
    capability: 2,
    status: "open" as const,
    deliverable: false,
    question,
    quote: null,
    occurrence: 0,
  };
  const data = draft(
    row("website"),
    { ...row("fabricated"), title: "Checkout" },
    workflow,
    {
      ...workflow,
      capability: 1,
      title: "Pages",
      question: {
        ...question,
        text: "Which pages?",
        simulation: null,
        risk: {
          title: "Risk",
          category: "scope",
          description: "Risk",
          impact: "Scope",
          severity: "high",
          action: "Check",
          related: [2],
        },
      },
    },
  );
  const p = buildProject("A website. Maybe payment.", data, { partial: true });
  expect(project.parse(p)).toEqual(p);
  expect(p.deliverables.map((d) => d.title)).toEqual(["Website"]);
  expect(p.requirements.map((r) => r.status)).toEqual([
    "confirmed",
    "missing",
    "missing",
    "missing",
  ]);
  expect(p.risks).toEqual([]);
  expect(p.simulations).toEqual([]);
  expect(JSON.stringify(p)).not.toMatch(
    /fabricated|Checkout|Which payment method/,
  );
  expect(readiness(p.requirements).score).toBe(25);
});
