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

// Apply only this tab's mutations while holding the origin-wide write lock.
// Absence on disk is a deletion, never permission to recreate an old record.
export function mergeChanges(
  disk: Project[],
  before: Project[],
  after: Project[],
) {
  const latest = new Map(disk.map((p) => [p.id, p]));
  const next = new Map(after.map((p) => [p.id, p]));
  const old = new Map(before.map((p) => [p.id, p]));
  for (const p of before) {
    const changed = next.get(p.id);
    if (changed === p) continue;
    const saved = latest.get(p.id);
    if (!saved && !changed) continue;
    if (
      !saved ||
      saved.revision !== p.revision ||
      !sameRecord(saved,p)
    )
      return;
    if (changed) latest.set(p.id, changed);
    else latest.delete(p.id);
  }
  const added = after.filter((p) => !old.has(p.id));
  if (added.some((p) => latest.has(p.id))) return;
  return [...added, ...latest.values()];
}

// Zod orders optional fields differently after legacy defaults are populated.
export function sameRecord(a: Project,b?: Project){
 return !!b && JSON.stringify(project.parse(a))===JSON.stringify(project.parse(b));
}
