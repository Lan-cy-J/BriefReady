"use server";
import {
  analysisInput,
  analysisResult,
  clarificationInput,
  clarificationResult,
  simulationInput,
  simulationResult,
  type IntelligenceClient,
} from "@/shared/contracts";
import { needsDetails, requestHint } from "@/shared/domain/request";
import { analysisMode } from "./mode";
import { mock } from "./mock";
import { AnalysisError, messages } from "./errors";
async function provider(): Promise<IntelligenceClient> {
  return analysisMode() === "mock"
    ? mock
    : (await import("./groq/provider")).live;
}
function failure(error: unknown): {
  ok: false;
  error: string;
  retryAfterMs?: number;
} {
  if (!(error instanceof AnalysisError))
    return { ok: false, error: messages.unexpected } as const;
  return {
    ok: false,
    error: messages[error.code],
    ...(error.retryAfterMs ? { retryAfterMs: error.retryAfterMs } : {}),
  } as const;
}
// Expected errors must survive production Server Action error redaction.
export async function submitAnalysis(
  input: Parameters<IntelligenceClient["analyseRequest"]>[0],
) {
  const parsed = analysisInput.safeParse(input);
  if (!parsed.success) return failure(new AnalysisError("input"));
  if (needsDetails(parsed.data.originalRequest))
    return { ok: false, error: requestHint, retryAfterMs: undefined } as const;
  try {
    const data = analysisResult.parse(
      await (await provider()).analyseRequest(parsed.data),
    );
    if (data.originalRequest !== parsed.data.originalRequest)
      throw new AnalysisError("invalid");
    return { ok: true, data } as const;
  } catch (error) {
    return failure(error);
  }
}
export async function analyseRequest(
  input: Parameters<IntelligenceClient["analyseRequest"]>[0],
) {
  const result = await submitAnalysis(input);
  if (!result.ok) throw Error(result.error);
  return result.data;
}
export async function submitClarification(
  input: Parameters<IntelligenceClient["clarifyRequirement"]>[0],
) {
  const parsed = clarificationInput.safeParse(input);
  if (!parsed.success) return failure(new AnalysisError("context"));
  try {
    const client = await provider();
    const data = clarificationResult.parse(
      await client.clarifyRequirement(parsed.data),
    );
    return { ok: true, data } as const;
  } catch (e) {
    const result = failure(e);
    if (
      !(e instanceof AnalysisError) ||
      ["evidence", "invalid", "unexpected", "timeout", "unavailable"].includes(
        e.code,
      )
    )
      return {
        ...result,
        error:
          "We couldn't verify this answer. Check it and retry the clarification.",
      };
    return result;
  }
}
export async function clarifyRequirement(
  input: Parameters<IntelligenceClient["clarifyRequirement"]>[0],
) {
  const result = await submitClarification(input);
  if (!result.ok) throw Error(result.error);
  return result.data;
}
export async function generateSimulation(
  input: Parameters<IntelligenceClient["generateSimulation"]>[0],
) {
  const parsed = simulationInput.safeParse(input);
  if (!parsed.success) throw Error(messages.input);
  return simulationResult.parse(
    await (await provider()).generateSimulation(parsed.data),
  );
}
