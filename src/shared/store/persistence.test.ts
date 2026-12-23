import { expect, it } from "vitest";
import { fixtures } from "@/shared/fixtures";
import { mergeChanges, restore, serialize } from "./persistence";

const [a, b] = restore(serialize(fixtures));
const renamed = { ...a, title: "Edited", revision: a.revision + 1 };
const copy = { ...a, id: "duplicate" };
it("keeps a duplicate and an unrelated stale rename in either order", () => {
  const saved = mergeChanges([a], [a], [copy, a])!;
  expect(mergeChanges(restore(serialize(saved)), [a], [renamed])).toEqual([
    copy,
    renamed,
  ]);
  expect(mergeChanges([renamed], [a], [copy, a])).toEqual([copy, renamed]);
});
it("retains independent edits without restoring deleted projects", () => {
  const edit = { ...b, title: "Updated", revision: b.revision + 1 };
  expect(mergeChanges([a, edit], [a, b], [renamed, b])).toEqual([
    renamed,
    edit,
  ]);
  expect(mergeChanges([b], [a, b], [a, edit])).toEqual([edit]);
  expect(mergeChanges([a, b], [a, b], [b])).toEqual([b]);
});
it("refuses a stale edit or deletion, including equal revision collisions", () => {
  expect(mergeChanges([], [a], [renamed])).toBeUndefined();
  expect(mergeChanges([renamed], [a], [])).toBeUndefined();
  expect(
    mergeChanges([{ ...a, title: "Concurrent" }], [a], [renamed]),
  ).toBeUndefined();
});
