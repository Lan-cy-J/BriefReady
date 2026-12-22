import type { AnalysisMode } from "@/shared/contracts";
import { AnalysisError } from "./errors";
export function analysisMode(): AnalysisMode {
  const mode = process.env.AI_MODE ?? "mock";
  if (mode !== "mock" && mode !== "live") throw new AnalysisError("mode");
  return mode;
}
