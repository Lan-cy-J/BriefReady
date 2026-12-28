import { it, expect, vi, afterEach } from "vitest";
import { bakery } from "@/shared/fixtures/bakery";
import { POST } from "@/app/api/review/route";
import { unlinkSync } from "node:fs";
vi.mock("server-only", () => ({}));
const ids: string[] = [];
afterEach(() => {
  for (const id of ids.splice(0)) unlinkSync(".briefready-reviews/" + id);
  vi.unstubAllEnvs();
});
async function submit(body: unknown) {
  const res = await POST(
    new Request("http://localhost/api/review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
  return { status: res.status, ...(await res.json()) };
}
async function setup(project = bakery) {
  vi.stubEnv("SUPABASE_URL", "");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
  const data = await submit({ action: "create", project });
  expect(data.status).toBe(200);
  ids.push(data.id);
  return data;
}
it("requires owner access and final agreement for comparison", async () => {
  const { id, owner, client } = await setup();
  const request = { action: "baseline", id, key: owner };
  expect((await submit(request)).status).toBe(409);
  expect((await submit({ ...request, key: client })).status).toBe(403);
  for (const message of ["  ", "x".repeat(5001)])
    expect((await submit({ ...request, message })).status).toBe(400);
});
it("isolates the shared view and enforces client, owner and revoked permissions", async () => {
  const { id, client, owner, record } = await setup();
  expect(JSON.stringify(record)).not.toContain(bakery.originalRequest);
  const read = { id, key: client, action: "read" };
  expect((await submit({ ...read, key: "0".repeat(64) })).status).toBe(404);
  expect((await submit({ ...read, action: "revoke" })).status).toBe(403);
  const answer = {
    ...read,
    action: "respond",
    event: {
      kind: "answer",
      name: "Jo",
      text: "Weekdays only",
      id: record.brief.questions[0].id,
    },
    version: 0,
  };
  expect((await submit({ ...answer, key: owner })).status).toBe(403);
  expect(
    (await submit({ ...answer, event: { ...answer.event, id: "unknown" } }))
      .status,
  ).toBe(409);
  expect((await submit(answer)).record.events[0].at).toBeTruthy();
  expect((await submit(answer)).status).toBe(409);
  expect((await submit({ ...read, key: owner, action: "revoke" })).status).toBe(
    200,
  );
  expect((await submit(read)).status).toBe(404);
  expect((await submit({ ...read, key: owner })).record.events[0].text).toBe(
    "Weekdays only",
  );
});
it("records reversals and freezes the same explicitly agreed copy for both parties", async () => {
  const p = {
    ...bakery,
    requirements: bakery.requirements
      .slice(0, 1)
      .map((r) => ({ ...r, linkedQuestionIds: [] })),
    questions: [],
    simulations: [],
    risks: [],
    deliverables: [],
    decisions: [],
  };
  const { id, client, owner, record } = await setup(p);
  const read = { id, key: client, action: "read" };
  const respond = (kind: string, version: number) =>
    submit({
      ...read,
      action: "respond",
      event: {
        name: "Bo",
        kind,
        ...(kind === "agreed" ? {} : { id: record.brief.items[0].id }),
      },
      version,
    });
  expect((await respond("agreed", 0)).status).toBe(409);
  expect((await respond("rejected", 0)).status).toBe(200);
  expect((await respond("agreed", 1)).status).toBe(409);
  expect((await respond("approved", 1)).status).toBe(200);
  expect((await respond("agreed", 2)).record.events).toHaveLength(3);
  expect((await respond("rejected", 3)).status).toBe(409);
  expect((await submit(read)).record).toEqual(
    (await submit({ ...read, key: owner })).record,
  );
});

it("uses server-only Supabase writes and reports a lost update", async () => {
  vi.stubEnv("SUPABASE_URL", "https://example.invalid");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-role");
  const rest = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", rest);
  try {
    rest.mockResolvedValueOnce(Response.json([{}]));
    const { id, client, owner, record } = await submit({
      action: "create",
      project: bakery,
    });
    const row = JSON.parse(String(rest.mock.calls[0][1]?.body));
    expect(row.id).toEqual(id);
    expect(JSON.stringify(row)).not.toContain(client);
    expect(JSON.stringify(row)).not.toContain(owner);
    rest
      .mockResolvedValueOnce(Response.json([row]))
      .mockResolvedValueOnce(Response.json([]));
    const result = await submit({
      action: "respond",
      id,
      key: client,
      version: 0,
      event: { kind: "approved", id: record.brief.items[0].id, name: "Bo" },
    });
    expect(result.status).toBe(409);
    expect(rest.mock.calls[2][0]).toContain("version=eq.0");
    expect(rest.mock.calls[2][1]?.method).toBe("PATCH");
  } finally {
    vi.unstubAllGlobals();
  }
});

it("labels every approval in the agreed copy and keeps the draft separate", async () => {
  const { agreedBrief, append, snapshot } = await import("./model");
  const draft = structuredClone(bakery);
  draft.requirements = draft.requirements.slice(0, 2);
  draft.questions = [];
  const brief = snapshot(draft);
  const initial = {
    brief,
    created: new Date().toISOString(),
    revoked: false,
    events: [],
  };
  draft.requirements[0].title = "Later edit";
  const approved = brief.items.reduce<import("./model").Review>(
    (r, i) => append(r, { kind: "approved", name: "Jo", id: i.id })!,
    initial,
  );
  expect(() => agreedBrief(approved)).toThrow("Final approval required");
  const agreed = append(approved, { kind: "agreed", name: "Jo" })!;
  const text = agreedBrief(agreed);
  expect(text).not.toContain("Later edit");
  for (const item of brief.items)
    expect(text).toContain(
      "Jo · approved · " + item.label + " · " + item.title,
    );
});
it("uses a dedicated secret key without sending it as a bearer token", async () => {
  vi.stubEnv("SUPABASE_URL", "https://example.invalid");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "sb_secret_example");
  const rest = vi.fn<typeof fetch>().mockResolvedValue(Response.json([{}]));
  vi.stubGlobal("fetch", rest);
  try {
    const response = await submit({ action: "create", project: bakery });
    expect(response.status).toBe(200);
    expect(JSON.stringify(response)).not.toContain("sb_secret_example");
    const headers = new Headers(rest.mock.calls[0][1]?.headers);
    expect(headers.get("apikey")).toBe("sb_secret_example");
    expect(headers.has("Authorization")).toBe(false);
  } finally {
    vi.unstubAllGlobals();
  }
});
it("does not silently write to disk in production without a database", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("SUPABASE_URL", "");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
  expect((await submit({ action: "create", project: bakery })).status).toBe(
    503,
  );
});

it("returns the saved workflow to a client after the owner changes options", async () => {
  const { activeProject, useProjectStore } = await import("@/shared/store");
  const store = useProjectStore.getState;
  try {
    store().createProject(bakery);
    const sim = activeProject(store())!.simulations[0];
    store().openSimulator(sim.id);
    store().selectSimulationAlternative("cart");
    store().approveWorkflow();
    const { id, client } = await setup(activeProject(store())!);
    store().openSimulator(sim.id);
    store().selectSimulationAlternative(sim.alternatives[0].id);
    store().approveWorkflow();
    const { record } = await submit({ action: "read", id, key: client });
    expect(record.brief.workflows).toMatchObject([
      { simulationId: sim.id, alternativeId: "cart" },
    ]);
    expect(record.brief.workflows[0].steps).toContainEqual(
      expect.objectContaining({ componentType: "payment_screen" }),
    );
    expect(record.events).toEqual([]);
  } finally {
    useProjectStore.setState(useProjectStore.getInitialState());
  }
});
