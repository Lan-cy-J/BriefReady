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
function provider(): IntelligenceClient {
  if ((process.env.AI_MODE ?? "mock") !== "mock")
    throw Error("Live analysis is not configured.");
  return mock;
}
export async function analyseRequest(
  input: Parameters<IntelligenceClient["analyseRequest"]>[0],
) {
  return analysisResult.parse(
    await provider().analyseRequest(analysisInput.parse(input)),
  );
}
export async function clarifyRequirement(
  input: Parameters<IntelligenceClient["clarifyRequirement"]>[0],
) {
  return clarificationResult.parse(
    await provider().clarifyRequirement(clarificationInput.parse(input)),
  );
}
export async function generateSimulation(
  input: Parameters<IntelligenceClient["generateSimulation"]>[0],
) {
  return simulationResult.parse(
    await provider().generateSimulation(simulationInput.parse(input)),
  );
}
