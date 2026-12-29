// @vitest-environment jsdom
import { it, expect, vi, afterEach } from "vitest";
import {
  render,
  screen,
  fireEvent,
  cleanup,
  within,
} from "@testing-library/react";

import { POST } from "@/app/api/review/route";
import { activeProject, useProjectStore } from "@/shared/store";
import { fitness } from "@/shared/fixtures/fitness";
import { bakery } from "@/shared/fixtures/bakery";
import { Simulator } from "../Simulator";
import { feedbackFor, versions, type Feedback } from "./reviewFeedback";

import { workflow } from "./projectPlan";

const rows = vi.hoisted(() => new Map<string, unknown>());
vi.mock("@/features/workspace/review/storage", () => ({
  storage: async (id: string, write?: unknown) => {
    if (write) rows.set(id, write);
    return rows.get(id);
  },
}));

const store = useProjectStore.getState;
const active = () => activeProject(store())!;
const key = () => "briefready:reviews:" + active().id;
afterEach(() => {
  cleanup();
  rows.clear();
  localStorage.clear();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  useProjectStore.setState(useProjectStore.getInitialState());
});
async function api(body: unknown) {
  const res = await POST(
    new Request("http://localhost/api/review", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
  expect(res.status).toBe(200);
  return res.json();
}
async function share() {
  vi.stubEnv("SUPABASE_URL", "");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
  const { id, owner, client, record } = await api({
    action: "create",
    project: active(),
  });

  const version = { id, owner, client, revision: record.brief.revision };
  localStorage.setItem(
    key(),
    JSON.stringify([
      version,
      ...JSON.parse(localStorage.getItem(key()) ?? "[]"),
    ]),
  );
  return version;
}
function transport() {
  const fetcher = vi.fn(async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    expect(url).toBe("/api/review");
    expect(Object.keys(body).sort()).toEqual(["action", "id", "key"]);
    expect(body.action).toBe("read");
    return POST(new Request("http://localhost/api/review", init));
  });
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}
function click(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}
function open(id: string) {
  render(
    <Simulator
      simulation={active().simulations[0]}
      alternativeId={id}
      onSelect={vi.fn()}
      onApprove={vi.fn()}
      onClose={vi.fn()}
    />,
  );
  click("Explore connected workflows");
  click("Client feedback");
}
function save(id: string) {
  store().openSimulator(active().simulations[0].id);
  store().selectSimulationAlternative(id);
  store().approveWorkflow();
}
const find = (pattern: RegExp) =>
  screen.findByText(pattern, {}, { timeout: 12000 });
it("reads actual review votes, reversals and revocation without updating the brief", async () => {
  store().createProject(fitness);
  save("review");
  const sim = active().simulations[0];
  const s = await share();
  const draft = structuredClone(active());
  const event = {
    name: "Demo reviewer",
    kind: "approved",
    id: "q/" + sim.questionId,
  };
  const request = {
    action: "respond",
    id: s.id,
    key: s.client,
    version: 0,
    event,
  };
  await api(request);
  const read = transport();
  open("instant");
  expect(screen.getByDisplayValue(/Trainer review · current/)).toBeTruthy();
  await find(/Client approved · Demo reviewer/);
  expect(read).toHaveBeenCalledTimes(1);
  expect(document.body.textContent).not.toContain(s.owner);
  expect(document.body.textContent).not.toContain(s.client);
  fireEvent.change(screen.getByRole("combobox", { name: "Booking rules" }), {
    target: { value: "instant" },
  });
  expect(screen.queryByText(/Client approved/)).toBeNull();
  fireEvent.change(screen.getByRole("combobox", { name: "Booking rules" }), {
    target: { value: "review" },
  });
  await api({ ...request, version: 1, event: { ...event, kind: "rejected" } });
  click("Refresh feedback");
  await find(/Client rejected · Demo reviewer/);
  await api({ action: "revoke", id: s.id, key: s.owner });
  click("Refresh feedback");
  await find(/Link revoked/);
  expect(screen.queryByText(/Client rejected/)).toBeNull();
  expect(active()).toEqual(draft);
}, 60000);
it("shows only linked answers and keeps shares separate, even on the same revision", async () => {
  store().createProject(bakery);
  const s = await share();
  const sid = active().simulations[0].questionId;
  const qs = active().questions.filter((q) => q.status === "pending");
  for (const [version, q] of [
    qs.find((q) => q.id === sid)!,
    qs.find((q) => q.id !== sid)!,
  ].entries()) {
    await api({
      action: "respond",
      id: s.id,
      key: s.client,
      version,
      event: {
        kind: "answer",
        id: q.id,
        text: version ? "Unrelated answer" : "Prefer a payment link",
        name: "Demo",
      },
    });
  }
  await share();
  transport();
  open("link");
  await find(/This share does not confirm/);
  expect(screen.queryByText("Prefer a payment link")).toBeNull();
  const select = screen.getByRole("combobox", { name: "Shared version" });
  expect(within(select).getAllByRole("option")).toHaveLength(2);
  fireEvent.change(select, { target: { value: s.id } });
  await find(/Prefer a payment link/);
  expect(screen.queryByText("Unrelated answer")).toBeNull();
  cleanup();
  save("cart");
  open("cart");
  await find(/Earlier snapshot/);
  expect(screen.queryByText(/Client approved/)).toBeNull();
}, 60000);
it("handles missing shares and invalid storage locally, then recovers from a network failure", async () => {
  store().createProject(fitness);
  const read = transport();
  open("instant");
  expect(screen.getByText(/No saved review links/)).toBeTruthy();
  localStorage.setItem(key(), "{");
  click("Refresh feedback");
  expect(versions(active().id)).toBeNull();
  expect(read).not.toHaveBeenCalled();
  localStorage.removeItem(key());
  await share();
  read.mockRejectedValueOnce(Error("do not display"));
  click("Refresh feedback");
  await find(/Could not load this review/);
  expect(document.body.textContent).not.toContain("do not display");
  click("Refresh feedback");
  await find(/This share does not confirm/);
}, 60000);

it("matches explicit workflow IDs and preserves legacy text matching", async () => {
  store().createProject(fitness);
  save("review");
  const s = await share();
  const data: Feedback = (await api({ action: "read", id: s.id, key: s.owner }))
    .record;
  const flow = workflow(active(), active().simulations[0])!;
  const pick = { flow, option: flow.options.find((a) => a.id === "review")! };
  const matches = () => feedbackFor(data, active().revision, pick).matches;
  expect(matches()).toBe(true);
  const item = data.brief.items.find((i) => i.id === "q/" + flow.question.id)!;
  const original = item.detail;
  item.detail = pick.option.proposedDecision;
  expect(matches()).toBe(true);
  data.brief.workflows![0].alternativeId = "stale-id";
  expect(matches()).toBe(false);
  data.brief.workflows = [];
  expect(matches()).toBe(false);
  delete data.brief.workflows;
  expect(matches()).toBe(false);
  item.detail = original;
  expect(matches()).toBe(true);
});
