import "server-only";
import Groq from "groq-sdk";
import { AnalysisError } from "../errors";
import { blockSharedLimit } from "./guard";

const primary = "openai/gpt-oss-120b";
const defaults = ["openai/gpt-oss-20b", "qwen/qwen3.8-27b"];
const supported = new Set([primary, ...defaults]);
const cooldown = new Map<string, number>();

export function models() {
  const first = process.env.GROQ_MODEL?.trim() || primary;
  const configured =
    process.env.GROQ_FALLBACK_MODELS?.split(",") ??
    (first === primary ? defaults : []);
  const eligible = configured
    .map((x) => x.trim())
    .filter((x) => supported.has(x));
  return [...new Set([first, ...eligible])].slice(0, 3);
}

export function modelLabel(model: string) {
  return supported.has(model) ? model : "custom";
}

export function remainingCooldown(model: string) {
  return Math.max(0, (cooldown.get(model) ?? 0) - Date.now());
}

type APIError = InstanceType<typeof Groq.APIError>;

function retryAfter(error: APIError) {
  const h = error.headers;
  const guidance = h?.get("retry-after")?.trim();
  if (guidance) {
    const ms = Number.isFinite(Number(guidance))
      ? Number(guidance) * 1000
      : Date.parse(guidance) - Date.now();
    if (Number.isFinite(ms) && ms >= 0) return Math.ceil(ms);
  }
  const ms = Number(h?.get("retry-after-ms"));
  if (Number.isFinite(ms) && ms > 0) return Math.ceil(ms);
}

// Groq names the model even when the bucket belongs to an organisation.
// A generic 429 or a shared bucket must never trigger more requests.
function limitScope(
  error: APIError,
  model: string,
): "model" | "shared" | "unknown" {
  const body = error.error as {
    error?: unknown;
    code?: unknown;
    message?: unknown;
    scope?: unknown;
  };
  const detail =
    body?.error && typeof body.error === "object"
      ? (body.error as typeof body)
      : body;
  const scopes = [
    error.headers?.get("x-ratelimit-scope"),
    detail?.scope,
    body?.scope,
  ].filter(Boolean);
  const message = typeof detail?.message === "string" ? detail.message : "";
  if (
    scopes.some((scope) => scope !== "model") ||
    detail?.code === "organization_rate_limit_exceeded" ||
    /organi[sz]ation[- ]wide|shared (?:quota|limit)|across (?:all )?models/i.test(
      message,
    )
  )
    return "shared";
  const named = /^rate limit reached for model\s+([^\s]+)/i.exec(
    message.replace(/[`'"]/g, ""),
  );
  return scopes.includes("model") ||
    detail?.code === "model_rate_limit_exceeded" ||
    detail?.code === "model_unavailable" ||
    named?.[1] === model
    ? "model"
    : "unknown";
}

export function classify(error: unknown, model: string, signal: AbortSignal) {
  if (signal.aborted || error instanceof Groq.APIConnectionTimeoutError)
    return { failure: new AnalysisError("timeout") };
  if (!(error instanceof Groq.APIError))
    return { failure: new AnalysisError("unavailable") };
  const { status } = error;
  if (status === 401 || status === 403)
    return { failure: new AnalysisError("auth") };
  if (status === 400 || status === 404)
    return { failure: new AnalysisError("model") };
  const delay = retryAfter(error);
  const scope = limitScope(error, model);
  if (status === 429 && scope !== "model") {
    const wait = delay ?? 15000;
    blockSharedLimit(wait);
    return { failure: new AnalysisError("busy", wait) };
  }
  if (
    status === 429 ||
    (Number(status) >= 500 && scope === "model") ||
    (status === 503 && scope === "unknown" && delay === undefined)
  ) {
    const wait = delay ?? (status === 429 ? 15000 : 500);
    if (wait > 0)
      cooldown.set(
        model,
        Date.now() + Math.max(wait, remainingCooldown(model)),
      );
    return {
      failure: new AnalysisError(status === 429 ? "busy" : "unavailable", wait),
      next: true,
    };
  }
  const transient =
    error instanceof Groq.APIConnectionError ||
    status === 408 ||
    Number(status) >= 500;
  if (transient && delay) blockSharedLimit(delay);
  return {
    failure: new AnalysisError(
      status === 408 ? "timeout" : "unavailable",
      transient ? delay : undefined,
    ),
    retry: transient ? (delay ?? 500) : undefined,
  };
}
