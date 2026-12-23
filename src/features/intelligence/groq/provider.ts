import "server-only";
import { classify, models, modelLabel, remainingCooldown } from "./models";
import { guarded, checkSharedLimit } from "./guard";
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

async function infer<T>(
  system: string,
  user: string,
  format: typeof responseFormat | typeof clarificationFormat,
  parse: (raw: unknown) => T,
  repair: string,
): Promise<T> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) throw new AnalysisError("key");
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
  const chain = models();
  return guarded(system, user, timeout, async (signal, deadline) => {
    let index = 0;
    let correction = "";
    let retryUsed = false;
    let last = new AnalysisError("unavailable");
    // Transport recovery and output repair spend the same call budget as fallback.
    for (let attempt = 0; attempt < 3; attempt++) {
      checkSharedLimit();
      while (index < chain.length && remainingCooldown(chain[index])) {
        if (correction) throw last;
        index++;
      }
      if (index === chain.length) {
        const wait = Math.min(...chain.map(remainingCooldown));
        if (wait) throw new AnalysisError("busy", wait);
        throw last;
      }
      const model = chain[index];
      const remaining = deadline - Date.now();
      if (signal.aborted || remaining <= 0) throw new AnalysisError("timeout");
      const start = Date.now();
      let usage:
        | {
            prompt_tokens?: number;
            completion_tokens?: number;
            total_tokens?: number;
          }
        | undefined;
      const count = (n?: number) =>
        n !== undefined && Number.isSafeInteger(n) && n >= 0 ? n : null;
      function report(error?: AnalysisError) {
        console.info("groq.attempt", {
          operation: format.json_schema.name,
          model: modelLabel(model),
          inputTokens: count(usage?.prompt_tokens),
          outputTokens: count(usage?.completion_tokens),
          totalTokens: count(usage?.total_tokens),
          latencyMs: Date.now() - start,
          fallback: index > 0,
          error: error?.code ?? null,
        });
      }
      // The guard may finish before a stalled transport settles.
      const abort = () => report(new AnalysisError("timeout"));
      signal.addEventListener("abort", abort, { once: true });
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
        usage = response.usage;
        content = response.choices[0]?.message.content;
      } catch (error) {
        if (signal.aborted) throw new AnalysisError("timeout");
        const { failure, next, retry } = classify(error, model, signal);
        report(failure);
        if (correction) throw failure;
        if (next) {
          if (attempt < 2 && index + 1 < chain.length) {
            last = failure;
            index++;
            continue;
          }
          const wait = Math.min(...chain.map(remainingCooldown));
          throw wait ? new AnalysisError(failure.code, wait) : failure;
        }
        if (
          attempt < 2 &&
          !retryUsed &&
          retry !== undefined &&
          retry <= 2000 &&
          Date.now() + retry < deadline
        ) {
          retryUsed = true;
          signal.removeEventListener("abort", abort);
          await new Promise((resolve) => setTimeout(resolve, retry));
          continue;
        }
        throw failure;
      } finally {
        signal.removeEventListener("abort", abort);
      }
      if (signal.aborted) throw new AnalysisError("timeout");
      try {
        const result = parse(JSON.parse(content ?? ""));
        if (Date.now() >= deadline) throw new AnalysisError("timeout");
        report();
        return result;
      } catch (error) {
        const invalid =
          error instanceof AnalysisError ? error : new AnalysisError("invalid");
        report(invalid);
        if (invalid.code === "timeout" || retryUsed || attempt === 2)
          throw invalid;
        last = invalid;
        retryUsed = true;
        correction = "\n" + repair;
      }
    }
    throw last;
  });
}

export const live: IntelligenceClient = {
  async analyseRequest({ originalRequest }) {
    return infer(
      analysisPrompt,
      originalRequest,
      responseFormat,
      (raw) => buildProject(originalRequest, raw),
      "Regenerate with verbatim quotes, occurrence 1 for the first match, null and zero for missing. Only open rows have questions. Use unique titles, 0 for independent capability references and separate confirmed outputs from absent workflow decisions. Keep vague preferences open and quote the relevant words. Use related [] unless necessary.",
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
