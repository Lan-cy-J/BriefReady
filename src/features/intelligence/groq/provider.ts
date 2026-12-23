import "server-only";
import { guarded } from "./guard";
import Groq from "groq-sdk";
import type { IntelligenceClient } from "@/shared/contracts";
import { responseFormat } from "../extraction";
import { analysisPrompt } from "../prompts/analysis";
import { buildProject } from "../projectBuilder";
import { clarificationPrompt } from "../prompts/clarification";
import {
  clarificationFormat,
  buildClarification,
  knownAnswer,
} from "../clarification";
import { AnalysisError } from "../errors";

function retryDelay(error: InstanceType<typeof Groq.APIError>) {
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
  return error.status === 429 ? 15000 : 500;
}

async function infer<T>(
  system: string,
  user: string,
  format: typeof responseFormat | typeof clarificationFormat,
  parse: (raw: unknown) => T,
  repair: string,
): Promise<T> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) throw new AnalysisError("key");
  const model = process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-120b";
  const timeout = Math.min(
    60000,
    Math.max(1000, Number(process.env.GROQ_TIMEOUT_MS) || 25000),
  );
  const client = new Groq({
    apiKey,
    baseURL: "https://api.groq.com",
    maxRetries: 0,
    timeout,
    logLevel: "off",
  });
  return guarded(system, user, timeout, async (signal, deadline) => {
    let invalid = new AnalysisError("invalid");
    let correction = "";
    // Share a single retry between transport and validation failures.
    for (let attempt = 0; attempt < 2; attempt++) {
      const remaining = deadline - Date.now();
      if (signal.aborted || remaining <= 0) throw new AnalysisError("timeout");
      let content;
      try {
        const response = await client.chat.completions.create(
          {
            model,
            messages: [
              { role: "system", content: system + correction },
              { role: "user", content: user },
            ],
            response_format: format,
            max_completion_tokens: 4096,
            ...(model.startsWith("openai/gpt-oss-")
              ? { reasoning_effort: "low" as const }
              : {}),
            temperature: 0.1,
          },
          { signal, timeout: remaining },
        );
        content = response.choices[0]?.message.content;
      } catch (error) {
        if (signal.aborted || error instanceof Groq.APIConnectionTimeoutError)
          throw new AnalysisError("timeout");
        if (!(error instanceof Groq.APIError))
          throw new AnalysisError("unavailable");
        const status = error.status;
        if (status === 401 || status === 403) throw new AnalysisError("auth");
        if (status === 429) throw new AnalysisError("busy", retryDelay(error));

        if (status === 400 || status === 404) throw new AnalysisError("model");
        const delay = retryDelay(error);
        if (
          !attempt &&
          (error instanceof Groq.APIConnectionError ||
            status === 408 ||
            Number(status) >= 500) &&
          delay >= 0 &&
          delay <= 2000 &&
          Date.now() + delay < deadline
        ) {
          await new Promise((resolve) => setTimeout(resolve, delay));
          continue;
        }
        throw new AnalysisError(status === 408 ? "timeout" : "unavailable");
      }
      try {
        return parse(JSON.parse(content ?? ""));
      } catch (error) {
        invalid =
          error instanceof AnalysisError ? error : new AnalysisError("invalid");
        correction = "\n" + repair;
      }
    }
    throw invalid;
  });
}

export const live: IntelligenceClient = {
  async analyseRequest({ originalRequest }) {
    return infer(
      analysisPrompt,
      originalRequest,
      responseFormat,
      (raw) => buildProject(originalRequest, raw),
      "Regenerate with verbatim quotes, occurrence 1 for the first match, null and zero for missing. Only open rows have questions. Use related [] unless necessary.",
    );
  },
  async clarifyRequirement(input) {
    if (!input.context) throw new AnalysisError("context");
    const known = knownAnswer(input);
    if (known) return known;
    return infer(
      clarificationPrompt,
      JSON.stringify({
        questionId: input.questionId,
        requirementId: input.requirementId,
        answer: input.answer,
        projectType: input.context.projectType,
        objective: input.context.objective,
        originalRequest: input.context.originalRequest,
        relevantRequirements: input.context.relevantRequirements,
        relevantQuestions: input.context.relevantQuestions,
        relevantDecisions: input.context.relevantDecisions,
      }),
      clarificationFormat,
      (raw) => buildClarification(input, raw),
      "Use exact prior evidence only for genuine contradictions. Refining an open decision is not a conflict. Limit arrays to three entries.",
    );
  },
  async generateSimulation() {
    throw Error("Dynamic simulation generation is unavailable.");
  },
};
