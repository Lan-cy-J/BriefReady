import { vi, expect, it, beforeEach, afterEach } from "vitest";
import { submitAnalysis, submitClarification } from "./actions";
import { messages } from "./errors";
import { fixtures } from "@/shared/fixtures";
import { clarificationFor } from "@/shared/domain/context";
import { project } from "@/shared/contracts";
import { responseFormat } from "./extraction";
import { clarificationFormat } from "./clarification";

vi.mock("server-only", () => ({}));
const primary = "openai/gpt-oss-120b",
  secondary = "openai/gpt-oss-20b",
  third = "qwen/qwen3.8-27b";
const input = { originalRequest: "Private gallery" };
const row = {
  title: "Gallery",
  description: "Gallery",
  category: "scope",
  priority: "important",
  status: "confirmed",
  quote: "gallery",
  occurrence: 1,
  deliverable: true,
  question: null,
};
const data = {
  title: "Private project",
  category: "website",
  objective: "Show photos",
  requirements: [row],
};
const http = vi.fn<typeof fetch>();
const log = vi.fn();
function success(value: unknown = data) {
  return Response.json({
    choices: [{ message: { content: JSON.stringify(value) } }],
    usage: { prompt_tokens: 18, completion_tokens: 12, total_tokens: 30 },
  });
}
function limited(model: string, seconds = 10) {
  return Response.json(
    {
      error: {
        code: "rate_limit_exceeded",
        message:
          "Rate limit reached for model `" +
          model +
          "` in organization private on tokens per minute",
      },
    },
    { status: 429, headers: { "retry-after": String(seconds) } },
  );
}
function unavailable() {
  return Response.json(
    { error: { code: "model_unavailable" } },
    { status: 503 },
  );
}
const requests = () =>
  http.mock.calls.map(([, init]) => JSON.parse(String(init?.body)));
const used = () => requests().map((r) => r.model);
it("uses one eligible Qwen correction, then keeps only verified independent output", async () => {
  const bad = {
    ...data,
    requirements: [row, { ...row, title: "Other", quote: "sentinel" }],
  };
  http.mockImplementation(async () => success(bad));
  const result = await submitAnalysis(input);
  expect(used()).toEqual([primary, third]);
  expect(result.ok && result.data.requirements.map((r) => r.status)).toEqual([
    "confirmed",
    "missing",
  ]);
  expect(log.mock.calls[0][1].reason).toBe("quote_not_found");
  expect(log.mock.calls[1][1].corrective).toBe(true);
  expect(JSON.stringify(log.mock.calls)).not.toMatch(
    /sentinel|gallery|private/i,
  );
});
it("prefers a complete correction over the first partial candidate", async () => {
  http
    .mockResolvedValueOnce(
      success({ ...data, requirements: [row, { ...row, title: "Payment" }] }),
    )
    .mockResolvedValueOnce(success());
  const result = await submitAnalysis(input);
  expect(used()).toEqual([primary, third]);
  expect(log.mock.calls[0][1].reason).toBe("unsupported_interpretation");
  expect(result.ok && result.data.requirements).toHaveLength(1);
});
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(Date.now() + 60000 * ++sequence);
  vi.stubEnv("AI_MODE", "live");
  vi.stubEnv("GROQ_API_KEY", "private-key");
  vi.stubEnv("GROQ_MODEL", primary);
  vi.stubEnv("GROQ_FALLBACK_MODELS", undefined);
  vi.stubGlobal("fetch", http.mockReset());
  vi.spyOn(console, "info").mockImplementation(log.mockReset());
});
let sequence = 0;
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
it("records only safe primary metrics", async () => {
  http.mockResolvedValueOnce(success());
  const result = await submitAnalysis(input);
  expect(result.ok && project.safeParse(result.data).success).toBe(true);
  expect(used()).toEqual([primary]);
  expect(log.mock.calls).toEqual([
    [
      "groq.attempt",
      {
        operation: "brief",
        model: primary,
        inputTokens: 18,
        outputTokens: 12,
        totalTokens: 30,
        latencyMs: 0,
        fallback: false,
        error: null,
      },
    ],
  ]);
});
it("keeps a model limit across operations and restores priority on expiry", async () => {
  http
    .mockResolvedValueOnce(limited(primary))
    .mockImplementation(async () => success());
  expect((await submitAnalysis(input)).ok).toBe(true);
  expect(log.mock.calls[1][1]).toMatchObject({
    model: secondary,
    fallback: true,
  });
  expect(JSON.stringify(log.mock.calls)).not.toMatch(/private/i);
  await submitAnalysis(input);
  vi.setSystemTime(Date.now() + 10001);
  await submitAnalysis(input);
  expect(used()).toEqual([primary, secondary, secondary, primary]);
});
it("reaches Qwen once and keeps identical strict formats, key and verified evidence", async () => {
  vi.stubEnv(
    "GROQ_FALLBACK_MODELS",
    [primary, secondary, "", secondary, "unknown", " " + third].join(","),
  );
  http
    .mockResolvedValueOnce(limited(primary))
    .mockResolvedValueOnce(unavailable())
    .mockResolvedValueOnce(success());
  const result = await submitAnalysis(input);
  expect(result.ok && result.data.requirements[0].evidence[0]).toMatchObject({
    quote: "gallery",
    startIndex: 8,
    endIndex: 15,
  });
  expect(used()).toEqual([primary, secondary, third]);
  for (const [i, r] of requests().entries()) {
    expect(r.response_format).toEqual(responseFormat);
    expect(r.reasoning_effort).toBe(i === 2 ? undefined : "low");
    expect(
      new Headers(http.mock.calls[i][1]?.headers).get("authorization"),
    ).toBe("Bearer private-key");
  }
});
it("applies the same policy to a proposed clarification", async () => {
  http
    .mockResolvedValueOnce(limited(primary))
    .mockResolvedValueOnce(unavailable())
    .mockResolvedValueOnce(
      success({
        interpretation: "Cash after pickup",
        status: "resolved",
        assumptions: [],
        deliverables: [],
        followUps: [],
        conflicts: [],
        risks: [],
      }),
    );
  const result = await submitClarification(
    clarificationFor(fixtures[0], "Q-07", "Cash after pickup"),
  );
  expect(result.ok && result.data.proposal?.interpretation).toBe(
    "Cash after pickup",
  );
  expect(used()).toEqual([primary, secondary, third]);
  for (const r of requests())
    expect(r.response_format).toEqual(clarificationFormat);
});
it("stops at three calls when all models are unavailable", async () => {
  http.mockImplementation(async () => unavailable());
  expect(await submitAnalysis(input)).toMatchObject({
    ok: false,
    error: messages.unavailable,
  });
  expect(used()).toEqual([primary, secondary, third]);
});
it("reports the earliest eligible model without clearing longer limits", async () => {
  http
    .mockResolvedValueOnce(limited(primary, 20))
    .mockResolvedValueOnce(limited(secondary, 5))
    .mockResolvedValueOnce(limited(third, 30))
    .mockResolvedValueOnce(success());
  expect(await submitAnalysis(input)).toEqual({
    ok: false,
    error: messages.busy,
    retryAfterMs: 5000,
  });
  vi.setSystemTime(Date.now() + 5001);
  expect((await submitAnalysis(input)).ok).toBe(true);
  expect(used()).toEqual([primary, secondary, third, secondary]);
});
it("stops on shared limits during fallback even if the error names a model", async () => {
  http.mockResolvedValueOnce(limited(primary)).mockResolvedValueOnce(
    Response.json(
      {
        error: {
          message:
            "Rate limit reached for model " + secondary + " across all models",
        },
      },
      { status: 429, headers: { "retry-after-ms": "12000" } },
    ),
  );
  expect(await submitAnalysis(input)).toEqual({
    ok: false,
    error: messages.busy,
    retryAfterMs: 12000,
  });
  expect(used()).toEqual([primary, secondary]);
});
it("never sends a repair prompt to another model", async () => {
  http.mockResolvedValueOnce(success({})).mockResolvedValueOnce(unavailable());
  expect((await submitAnalysis(input)).ok).toBe(false);
  expect(used()).toEqual([primary, primary]);
});
it.each([401, 403, 400, 422])("never switches on HTTP %i", async (status) => {
  http.mockResolvedValueOnce(Response.json({ error: "private" }, { status }));
  expect((await submitAnalysis(input)).ok).toBe(false);
  expect(used()).toEqual([primary]);
});
it("rejects bad input before transport and keeps mock projects offline", async () => {
  expect((await submitAnalysis({ originalRequest: " " })).ok).toBe(false);
  vi.stubEnv("AI_MODE", "mock");
  const result = await submitAnalysis(input);
  expect(result.ok && result.data.analysisMode).toBe("mock");
  expect(http).not.toHaveBeenCalled();
  expect(log).not.toHaveBeenCalled();
});
it.each(["organization", "unknown"])(
  "preserves %s cooldown across operations",
  async (scope) => {
    http.mockResolvedValueOnce(
      Response.json(
        { error: { scope, code: "rate_limit_exceeded" } },
        { status: 429, headers: { "retry-after": "7" } },
      ),
    );
    expect(await submitAnalysis(input)).toEqual({
      ok: false,
      error: messages.busy,
      retryAfterMs: 7000,
    });
    vi.setSystemTime(Date.now() + 2000);
    expect(await submitAnalysis(input)).toMatchObject({ retryAfterMs: 5000 });
    expect(used()).toEqual([primary]);
  },
);
it("does not restart the deadline on fallback", async () => {
  vi.stubEnv("GROQ_TIMEOUT_MS", "1000");
  http
    .mockImplementationOnce(async () => {
      vi.setSystemTime(Date.now() + 750);
      return limited(primary);
    })
    .mockImplementationOnce(async () => {
      vi.setSystemTime(Date.now() + 251);
      return unavailable();
    });
  expect(await submitAnalysis(input)).toMatchObject({
    ok: false,
    error: messages.timeout,
  });
  expect(used()).toEqual([primary, secondary]);
});
it.each([
  { ...data, requirements: [{ ...row, quote: "invented" }] },
  { ...data, unexpected: true },
])("pins validation repair to the same model", async (bad) => {
  http
    .mockResolvedValueOnce(limited(primary))
    .mockImplementation(async () => success(bad));
  expect((await submitAnalysis(input)).ok).toBe(false);
  expect(used()).toEqual([primary, secondary, secondary]);
});
it("respects a service-wide Retry-After date without trying other models", async () => {
  const deadline = Math.ceil(Date.now() / 1000) * 1000 + 4000;
  http.mockResolvedValueOnce(
    Response.json(
      { error: { scope: "organization" } },
      {
        status: 503,
        headers: { "retry-after": new Date(deadline).toUTCString() },
      },
    ),
  );
  expect(await submitAnalysis(input)).toEqual({
    ok: false,
    error: messages.unavailable,
    retryAfterMs: deadline - Date.now(),
  });
  expect(await submitAnalysis(input)).toMatchObject({ error: messages.busy });
  expect(used()).toEqual([primary]);
});
it("honours an explicitly selected primary and skips it in the fallback list", async () => {
  vi.stubEnv("GROQ_MODEL", secondary);
  vi.stubEnv("GROQ_FALLBACK_MODELS", secondary + "," + third);
  http.mockResolvedValueOnce(unavailable()).mockResolvedValueOnce(success());
  expect((await submitAnalysis(input)).ok).toBe(true);
  expect(used()).toEqual([secondary, third]);
});
it("can disable fallback explicitly", async () => {
  vi.stubEnv("GROQ_FALLBACK_MODELS", "");
  http.mockResolvedValueOnce(limited(primary));
  expect(await submitAnalysis(input)).toMatchObject({
    error: messages.busy,
    retryAfterMs: 10000,
  });
  expect(used()).toEqual([primary]);
});
