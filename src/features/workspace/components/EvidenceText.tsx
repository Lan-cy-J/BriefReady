import type { Evidence } from "@/shared/contracts";

export function EvidenceText({
  source,
  evidence = [],
}: {
  source: string;
  evidence?: Evidence[];
}) {
  const parts = [];
  let cursor = 0;
  // Offsets disambiguate repeated text. Only emit the uncovered suffix of overlapping ranges.
  for (const { startIndex, endIndex } of [...evidence].sort(
    (a, b) => a.startIndex - b.startIndex,
  )) {
    if (endIndex <= cursor) continue;
    if (startIndex > cursor) parts.push(source.slice(cursor, startIndex));
    parts.push(
      <mark key={endIndex}>
        {source.slice(Math.max(cursor, startIndex), endIndex)}
      </mark>,
    );
    cursor = endIndex;
  }
  return (
    <>
      {parts}
      {source.slice(cursor)}
    </>
  );
}
