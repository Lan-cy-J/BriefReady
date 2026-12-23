import type { IntelligenceClient } from "@/shared/contracts";
import * as actions from "@/features/intelligence";
export class AnalysisFailure extends Error {
  constructor(
    message: string,
    readonly retryAfterMs?: number,
  ) {
    super(message);
  }
}
// Bound the browser wait even when the transport never delivers an action response.
async function bounded<T>(action: Promise<T>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      action,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new AnalysisFailure("Request timed out. Please retry.")),
          70000,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
export const intelligenceClient: IntelligenceClient = {
  ...actions,
  async clarifyRequirement(input) {
    const result = await bounded(actions.submitClarification(input));
    if (!result.ok)
      throw new AnalysisFailure(result.error, result.retryAfterMs);
    return result.data;
  },
  async analyseRequest(input) {
    const result = await bounded(actions.submitAnalysis(input));
    if (!result.ok)
      throw new AnalysisFailure(result.error, result.retryAfterMs);
    return result.data;
  },
};
