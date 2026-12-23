import { project, type Project } from "@/shared/contracts";
export const key = "briefready.projects";
export function restore(raw: string | null) {
  if (!raw) return [];
  const data = JSON.parse(raw);
  if (data?.version !== 1) throw Error("Unsupported version");
  const items = project.array().parse(data.projects);
  if (new Set(items.map((p) => p.id)).size !== items.length)
    throw Error("Duplicate project");
  // Legacy files did not record whether free text was edited. Preserve it for review.
  for (const p of items)
    if (p.originalObjective === undefined && p.requirements.length) {
      p.originalObjective = p.objective;
      p.reviewedScope = "";
    }
  return items;
}
export function serialize(projects: Project[]) {
  return JSON.stringify({ version: 1, projects });
}
