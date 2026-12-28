import { it, expect, vi } from "vitest";
import { decode, detect } from "./scopeChange";
import { bakery } from "@/shared/fixtures/bakery";
import { branding } from "@/shared/fixtures/branding";
import { snapshot } from "@/features/workspace/review/model";
import { revise } from "@/shared/domain/scopeChanges";
import { restore, serialize } from "@/shared/store/persistence";
import { readiness } from "@/shared/domain/readiness";
import { answer } from "@/shared/domain/decisions";
import type { ChangeSet } from "@/shared/contracts/scopeChange";
vi.mock("server-only", () => ({}));
const p = structuredClone(bakery),
  sim = p.simulations[0],
  link = sim.alternatives[0];
answer(p, sim.questionId, link.proposedDecision, link);
const brief = snapshot(p),
  a = { brief, id: crypto.randomUUID(), at: new Date().toISOString() };
const client =
  "Instead of sending payment links, I want customers to pay directly during checkout.";
const target = brief.items.findIndex((i) => i.id === "q/" + sim.questionId) + 1;
const row = {
  kind: "modification",
  title: "Checkout",
  target,
  quote: client,
  value: "Integrated checkout",
  workflow: "checkout",
  affected: [],
  questions: [],
  risks: [],
  reason: "Replace links",
  conflict: true,
};
function proposal(): ChangeSet {
  return {
    projectId: p.id,
    id: crypto.randomUUID(),
    revision: p.revision,
    baseline: p.revision,
    share: a.id,
    agreed: a.at,
    created: a.at,
    message: client,
    changes: decode(brief, client, { changes: [row] }).map((c) => ({
      ...c,
      choice: "accepted",
    })),
  };
}
it.each([{ target: 999 }, { affected: [-1] }, { quote: "invented payment" }])(
  "rejects unsupported output %o",
  (patch) => {
    expect(() =>
      decode(brief, client, { changes: [{ ...row, ...patch }] }),
    ).toThrow();
  },
);
it("previews selective replacement and preserves history on reload", () => {
  const old = structuredClone({ p, a }),
    s = proposal();
  s.changes.push({ ...s.changes[0], choice: "rejected", kind: "removal" });
  const preview = revise(p, s, a),
    d = revise(p, s, a).next;
  expect(readiness(d.requirements)).toEqual(preview.projected);
  expect(preview.addedDeliverables.length).toBeGreaterThan(0);
  expect(d.decisions.at(-1)?.alternativeId).toBe("cart");
  expect(d.decisions.slice(0, -1)).toEqual(p.decisions);
  expect(restore(serialize([d]))[0].scopeReviews).toEqual(d.scopeReviews);
  expect({ p, a }).toEqual(old);
  expect(() => revise(d, s, a)).toThrow();
});
it("records rejection without advancing scope and prevents duplicate application", () => {
  const s = proposal();
  s.changes[0].choice = "rejected";
  const d = revise(p, s, a).next;
  expect({ ...d, scopeReviews: undefined }).toEqual(p);
  expect(() => revise(d, s, a)).toThrow();
});
it("blocks stale, conflicting and ambiguous edits", () => {
  const s = proposal();
  expect(() => revise(p, { ...s, revision: 99 }, a)).toThrow();
  expect(() =>
    revise(p, { ...s, changes: [...s.changes, ...s.changes] }, a),
  ).toThrow();
  s.changes[0].target = "d/0";
  s.changes[0].before = "Duplicate";
  expect(() =>
    revise(p, s, {
      ...a,
      brief: { ...brief, deliverables: ["Duplicate", "Duplicate"] },
    }),
  ).toThrow(/Ambiguous/);
});
it.each([
  "addition",
  "modification",
  "removal",
  "contradiction",
  "clarification",
  "no_change",
] as const)("text project handles %s", (kind) => {
  const b = snapshot(branding);
  const changes = decode(b, client, {
    changes: [
      {
        ...row,
        title: "Brand variants",
        kind,
        workflow: "",
        target: ["addition", "no_change"].includes(kind) ? 0 : 1,
      },
    ],
  });
  const s = {
    ...proposal(),
    projectId: branding.id,
    revision: branding.revision,
    baseline: b.revision,
    changes,
  };
  changes[0].choice = "accepted";
  const d = revise(branding, s, { ...a, brief: b }).next;
  expect(d.requirements.length).toBe(
    branding.requirements.length + Number(kind === "addition"),
  );
  if (kind === "removal") expect(d.requirements[0].status).toBe("excluded");
  if (kind === "no_change") expect(d.revision).toBe(branding.revision);
});
it("separates a compound message and ignores acknowledgements and repetitions", async () => {
  vi.stubEnv("AI_MODE", "mock");
  try {
    expect(
      (
        await detect(
          brief,
          client +
            " Also remove the cake catalogue and allow customers to see their previous bookings.",
        )
      ).map((x) => x.kind),
    ).toEqual(["modification", "removal", "addition"]);
    for (const m of ["Thanks!", brief.items[0].title])
      expect((await detect(brief, m))[0].kind).toBe("no_change");
  } finally {
    vi.unstubAllEnvs();
  }
});
