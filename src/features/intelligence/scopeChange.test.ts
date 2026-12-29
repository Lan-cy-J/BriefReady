import { it, expect, vi } from "vitest";
import { decode, detect } from "./scopeChange";
import { bakery } from "@/shared/fixtures/bakery";
import { branding } from "@/shared/fixtures/branding";
import { brief as exported } from "@/features/workspace/format";
import { agreedBrief, snapshot } from "@/features/workspace/review/model";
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
it.each([null, "", "  "])(
  "accepts absent removal values %j but rejects empty modifications",
  (value) => {
    const removal = { ...row, kind: "removal", workflow: "", value };
    expect(decode(brief, client, { changes: [removal] })[0].value).toBe("");
    expect(() =>
      decode(brief, client, { changes: [{ ...row, value }] }),
    ).toThrow();
    expect(() =>
      decode(brief, client, { changes: [{ ...removal, target: 0 }] }),
    ).toThrow();
    expect(
      decode(brief, client, {
        changes: [{ ...removal, kind: "no_change", target: 0 }],
      })[0].kind,
    ).toBe("no_change");
  },
);
it.each(["addition", "modification"])(
  "recovers account exclusion from %s within a compound message",
  (kind) => {
    const item = {
      id: "r/accounts",
      label: "Accounts",
      title: "Customer accounts",
      detail: "Excluded · No customer accounts",
    };
    const b = { ...brief, items: [...brief.items, item] };
    const account = {
      ...row,
      kind,
      workflow: "",
      title: "Account registration",
      quote: "create accounts",
      value: "Create customer accounts",
      target: kind === "addition" ? 0 : b.items.length,
      conflict: false,
    };
    const message =
      client + " create accounts, see booking history, remove links";
    const changes = decode(b, message, {
      changes: [
        row,
        account,
        {
          ...account,
          kind: "addition",
          target: 0,
          title: "History",
          quote: "see booking history",
          value: "View previous bookings",
        },
        {
          ...row,
          kind: "removal",
          quote: "remove links",
          workflow: "",
          value: null,
        },
      ],
    });
    expect(changes.map((x) => x.kind)).toEqual([
      "modification",
      "contradiction",
      "addition",
      "removal",
    ]);
    expect(changes[1]).toMatchObject({
      target: item.id,
      conflict: true,
      quote: account.quote,
      choice: "pending",
    });
    expect(changes[1].before).toContain(item.detail);
  },
);
it("reconciles newsletter wording across preview, draft, export and checklist without editing the agreement", () => {
  const draft = structuredClone(branding);
  const r = draft.requirements[0];
  r.title = r.description = "Four monthly newsletters";
  const item = {
    id: "letters",
    title: r.title,
    description: r.title,
    origin: "client_request" as const,
    includedInScope: true,
    editable: true,
    checked: false,
    relatedRequirementIds: [r.id],
  };
  draft.deliverables = [
    item,
    { ...item, id: "manual", title: "Independent artwork", origin: "reviewer" },
  ];
  const b = snapshot(draft),
    original = structuredClone(b),
    message = "Six monthly newsletters";
  const changes = decode(b, message, {
    changes: [
      {
        ...row,
        workflow: "",
        target: 1,
        value: message,
        quote: message,
        conflict: false,
      },
    ],
  });
  changes[0].choice = "accepted";
  const s = {
    ...proposal(),
    message,
    changes,
    projectId: draft.id,
    revision: draft.revision,
    baseline: b.revision,
  };
  const t = revise(draft, s, { ...a, brief: b });
  expect(t.renamed).toEqual([item.title + " → " + message]);
  expect(snapshot(t.next).deliverables).toEqual([
    message,
    "Independent artwork",
  ]);
  expect(t.next.requirements[0]).toMatchObject({
    title: message,
    description: message,
  });
  expect(t.next.objective).toContain(message);
  expect(exported(t.next)).not.toContain(item.title);
  expect(b).toEqual(original);
  expect(() => revise(t.next, s, { ...a, brief: b })).toThrow();
});
it("blocks dependent account access when the account reversal is declined", () => {
  const b = {
    ...brief,
    items: [
      ...brief.items,
      {
        id: "r/accounts",
        title: "Customer accounts",
        label: "Accounts",
        detail: "Excluded · No customer accounts",
      },
    ],
  };
  const s = proposal();
  s.changes = [
    {
      ...s.changes[0],
      kind: "addition",
      target: "",
      before: "",
      workflow: "",
      value: "View past bookings in their account",
    },
  ];
  expect(() => revise(p, s, { ...a, brief: b })).toThrow(/excluded accounts/);
});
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
it("rejects an old link tag attached to a checkout replacement", () => {
  expect(() =>
    decode(brief, client, { changes: [{ ...row, workflow: "link" }] }),
  ).toThrow(/replacement/);
});
it("keeps a historical answer separate from a new follow-up and restores the original context", () => {
  const draft = structuredClone(p);
  const historical = draft.questions.find((q) =>
    q.dependencies.some((dep) => dep.alternativeId === "cart"),
  )!;
  const cart = sim.alternatives[1];
  answer(draft, sim.questionId, cart.proposedDecision, cart);
  answer(draft, historical.id, "Earlier provider");
  answer(draft, sim.questionId, link.proposedDecision, link);
  expect(historical.status).toBe("inactive");
  const s = proposal();
  s.changes = [
    {
      ...s.changes[0],
      kind: "addition",
      target: "",
      before: "",
      workflow: "",
      title: "Separate billing",
      value: "Separate billing",
      questions: [historical.question, historical.question.toUpperCase()],
    },
  ];
  const next = revise(draft, s, a).next;
  const active = () =>
    next.questions.filter(
      (q) => q.question === historical.question && q.status !== "inactive",
    );
  expect(active()).toHaveLength(1);
  const fresh = active()[0];
  expect(fresh.id).not.toBe(historical.id);
  expect(fresh.answer).toBeUndefined();
  answer(next, sim.questionId, cart.proposedDecision, cart);
  expect(active().map((q) => q.id)).toEqual([historical.id]);
  expect(active()[0].answer).toBe("Earlier provider");
  answer(next, sim.questionId, link.proposedDecision, link);
  expect(active()).toEqual([fresh]);
});
it.each([{ target: 999 }, { affected: [-1] }, { quote: "invented payment" }])(
  "rejects unsupported output %o",
  (patch) => {
    expect(() =>
      decode(brief, client, { changes: [{ ...row, ...patch }] }),
    ).toThrow();
  },
);
it("separates a revised answer from its original prompt and rejected alternatives", () => {
  const draft = structuredClone(bakery);
  const q = draft.questions.find((x) => x.id === "Q-06")!;
  q.question = "Is 15 March 2027 the final delivery deadline?";
  answer(draft, q.id, "15 March 2027");
  const before = snapshot(draft);
  const old = structuredClone(before);
  const value = "Deliver by 22 March 2027";
  const s = proposal();
  s.message = value + " or 30 March 2027";
  s.projectId = draft.id;
  s.revision = s.baseline = draft.revision;
  s.changes = decode(before, s.message, {
    changes: [
      {
        ...row,
        workflow: "",
        title: "Delivery deadline",
        quote: value,
        value,
        target: before.items.findIndex((i) => i.id === "q/" + q.id) + 1,
      },
    ],
  });
  s.changes[0].choice = "accepted";
  s.changes.push({
    ...s.changes[0],
    choice: "rejected",
    quote: "30 March 2027",
    value: "30 March 2027",
  });
  const { next } = revise(draft, s, { ...a, brief: before });
  const fresh = snapshot(restore(serialize([next]))[0]);
  expect(fresh.items.find((i) => i.id === "q/" + q.id)?.detail).toBe(value);
  const download = agreedBrief({
    brief: fresh,
    created: a.at,
    revoked: false,
    events: [{ kind: "agreed", name: "QA", at: a.at }],
  });
  expect(download).toContain(value);
  expect(download).not.toMatch(/15 March|30 March/);
  expect(exported(next)).toContain(value);
  expect(exported(next)).not.toContain("30 March");
  expect(next.decisions.at(-1)?.supersedes).toBe(draft.decisions[0].id);
  expect(next.requirements.map((r) => r.evidence)).toEqual(
    draft.requirements.map((r) => r.evidence),
  );
  expect(next.questions.find((x) => x.id === q.id)?.question).toBe(q.question);
  expect(before).toEqual(old);
});
it("previews selective replacement and preserves history on reload", () => {
  const staleLink = proposal();
  staleLink.changes[0].workflow = "link";
  expect(() => revise(p, staleLink, a)).toThrow(/workflow association/);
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
