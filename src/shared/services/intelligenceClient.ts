import type { IntelligenceClient } from "@/shared/contracts";
import * as actions from "@/features/intelligence";
export class AnalysisFailure extends Error {}
export const intelligenceClient: IntelligenceClient = {
  ...actions,
  async analyseRequest(input) {
    const result = await actions.submitAnalysis(input);
    if (!result.ok) throw new AnalysisFailure(result.error);
    return result.data;
  },
};
