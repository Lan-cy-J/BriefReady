import { expect, it } from "vitest";
import type { Extraction } from "./extraction";
import { buildProject } from "./projectBuilder";
import { samples } from "@/shared/constants/samples";
import { answer } from "@/shared/domain/decisions";
import { readiness } from "@/shared/domain/readiness";
import { verifyEvidence } from "@/shared/contracts";

function output(
  title: string,
  quote: string,
): Extraction["requirements"][number] {
  return {
    title,
    quote,
    occurrence: 1,
    status: "confirmed",
    description: title,
    category: "capability",
    deliverable: true,
    priority: "important",
    question: null,
  };
}
const logo = {
  ...output("Logo design", "modern logo"),
  priority: "critical" as const,
};
const brand = {
  title: "Coffee",
  objective: "Design",
  category: "branding",
  requirements: [logo, output("Branding materials", "branding materials")],
} satisfies Extraction;
it("keeps branding decisions open after format approval and permits complete scope", () => {
  const p = buildProject(samples.branding, brand);
  expect(p.questions).toHaveLength(6);
  expect(readiness(p.requirements).score).toBe(29);
  answer(p, p.questions[0].id, "SVG, PNG and PDF");
  expect(readiness(p.requirements)).toMatchObject({
    score: 41,
    resolvedWeight: 7,
    totalWeight: 17,
  });
  for (const q of p.questions.slice(1)) answer(p, q.id, "Agreed with client");
  expect(readiness(p.requirements).score).toBe(100);
});
it("respects concrete design choices, flexible timing and excluded revisions", () => {
  const p = buildProject(
    "A minimalist logo in SVG. No revisions. Deadline is flexible. Accepted when the SVG opens in Chrome.",
    { ...brand, requirements: [output("Logo", "logo")] },
  );
  expect(p.questions).toHaveLength(0);
});
it("recovers distinct client inputs with exact evidence and no developer tasks", () => {
  const source =
    "I need a bookshop website where customers can browse books by author. We will provide all photographs and written copy.";
  const p = buildProject(source, {
    ...brand,
    category: "website",
    requirements: [
      output("Bookshop", "bookshop website"),
      output("Browse books", "browse books"),
    ],
  });
  const inputs = p.requirements.filter((r) => r.category === "responsibility");
  expect(inputs.map((r) => r.title)).toEqual([
    "Client supplies photographs",
    "Client supplies written copy",
  ]);
  expect(inputs.every((r) => verifyEvidence(source, r.evidence[0]))).toBe(true);
  expect(p.deliverables.map((d) => d.title)).toEqual([
    "Bookshop",
    "Browse books by author",
  ]);
  expect(p.questions.some((q) => /who will supply/i.test(q.question))).toBe(
    false,
  );
});
it.each([0, 2, 99])(
  "recovers a unique occurrence %i without guessing a repeated match",
  (occurrence) => {
    const data = { ...brand, requirements: [{ ...logo, occurrence }] };
    expect(
      buildProject("🚀 modern logo", data).requirements[0].evidence[0]
        .startIndex,
    ).toBe(3);
    if (occurrence !== 2)
      expect(() => buildProject("modern logo modern logo", data)).toThrow();
  },
);
it("avoids redundant content ownership questions and does not infer conditional offers", () => {
  const source = "A website. I will provide photos and copy.";
  const ownership: Extraction["requirements"][number] = {
    ...output("Content ownership", ""),
    quote: null,
    occurrence: 0,
    status: "open",
    question: {
      text: "Who will supply content?",
      why: "Needed",
      simulation: null,
      options: [],
      risk: null,
    },
    deliverable: false,
  };
  const data = {
    ...brand,
    category: "website" as const,
    requirements: [output("Site", "website"), ownership],
  };
  const p = buildProject(source, data);
  expect(p.questions.some((q) => q.question.includes("supply"))).toBe(false);
  expect(
    p.requirements.filter((r) => r.category === "responsibility"),
  ).toHaveLength(2);
  const conditional = buildProject(
    "A website. I will provide photos if available.",
    data,
  );
  expect(
    conditional.requirements.some((r) => r.category === "responsibility"),
  ).toBe(false);
});
