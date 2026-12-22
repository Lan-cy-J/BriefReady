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
import { mock } from "./mock";
import { AnalysisError, messages } from "./errors";
async function provider(): Promise<IntelligenceClient> {
  switch (process.env.AI_MODE ?? "mock") {
    case "mock":
      return mock;
    case "live":
      return (await import("./groq/provider")).live;
    default:
      throw new AnalysisError("mode");
  }
}
// Expected errors must survive production Server Action error redaction.
export async function submitAnalysis(
  input: Parameters<IntelligenceClient["analyseRequest"]>[0],
) {
  const parsed = analysisInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: messages.input } as const;
  try {
    const data = analysisResult.parse(
      await (await provider()).analyseRequest(parsed.data),
    );
    if (data.originalRequest !== parsed.data.originalRequest)
      throw new AnalysisError("invalid");
    return { ok: true, data } as const;
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof AnalysisError ? error.message : messages.unavailable,
    } as const;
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
  if (!parsed.success) return { ok: false, error: messages.context } as const;
  try {
    const client = await provider();
    const data = clarificationResult.parse(
      await client.clarifyRequirement(parsed.data),
    );
    return { ok: true, data } as const;
  } catch (e) {
    return {
      ok: false,
      error: e instanceof AnalysisError ? e.message : messages.unavailable,
    } as const;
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
  return simulationResult.parse(
    await (await provider()).generateSimulation(simulationInput.parse(input)),
  );
}
