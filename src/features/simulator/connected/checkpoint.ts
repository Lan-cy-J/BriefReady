import { move, scenarios, start, type Journey, type Scenario } from "./journey";

// Only replay fixed example actions. Never serialize project data or UI state.
export function checkpointKey(projectId: string, simulationId: string) {
  return "briefready:journey:v1:" + JSON.stringify([projectId, simulationId]);
}
export function record(key: string, history: Journey[]) {
  try {
    if (history.length < 2) {
      sessionStorage.removeItem(key);
      return true;
    }
    const { scenario, timing, choice, reason } = history[history.length - 1];
    sessionStorage.setItem(
      key,
      JSON.stringify({
        scenario,
        timing,
        choice,
        reason,
        steps: history.slice(1).map((h) => h.stage),
      }),
    );
    return true;
  } catch {
    return false;
  }
}
const events = [
  "request",
  "paid",
  "fail",
  "accept",
  "reject",
  "refund",
  "complete",
] as const;
function actor(s: Journey): Journey {
  return {
    ...s,
    role: ["review", "rejected", "refunding"].includes(s.stage)
      ? "staff"
      : "customer",
  };
}
export function restore(key: string): Journey[] | undefined {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw || raw.length > 1024) return;
    const { scenario, timing, choice, reason, steps } = JSON.parse(raw);
    if (
      typeof scenario !== "string" ||
      !Object.hasOwn(scenarios, scenario) ||
      !Array.isArray(steps) ||
      steps.length < 1 ||
      steps.length > 7
    )
      return;
    const initial = start(scenario as Scenario, timing);
    const config = scenarios[initial.scenario];
    if (
      initial.timing !== timing ||
      !config.options.includes(choice) ||
      !config.reasons.includes(reason)
    )
      return;
    const history: Journey[] = [{ ...initial, choice, reason }];
    for (const stage of steps) {
      const prev = history[history.length - 1];
      const next = events
        .map((event) => move(prev, event))
        .find((n) => n !== prev && n.stage === stage);
      if (!next) return;
      history.push(actor(next));
    }
    return history;
  } catch {
    return;
  }
}
