import { locate, verifyEvidence, type Evidence } from "@/shared/contracts";
import { AnalysisError } from "./errors";
import type { Extraction } from "./extraction";

type Reason =
  | "quote_not_found"
  | "invalid_occurrence"
  | "unsupported_interpretation"
  | "incorrect_source_reference"
  | "invalid_offsets";
export class EvidenceError extends AnalysisError {
  constructor(readonly reason: Reason) {
    super("evidence");
  }
}

export function checked(source: string, evidence: Evidence) {
  if (evidence.source !== "originalRequest")
    throw new EvidenceError("incorrect_source_reference");
  if (
    !Number.isSafeInteger(evidence.startIndex) ||
    !Number.isSafeInteger(evidence.endIndex) ||
    !verifyEvidence(source, evidence)
  )
    throw new EvidenceError("invalid_offsets");
  return evidence;
}

const fold = (s: string) =>
  s
    .normalize("NFC")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/gu, " ");

// Map only complete grapheme boundaries. Collapsed spaces cover the whole run.
function mapped(source: string) {
  let text = "";
  const boundaries = new Map([[0, 0]]);
  for (const { segment, index } of new Intl.Segmenter().segment(source)) {
    const part = fold(segment);
    if (part !== " " || !text.endsWith(" ")) text += part;
    boundaries.set(text.length, index + segment.length);
  }
  return { text, boundaries };
}

export function resolveEvidence(
  source: string,
  row: Pick<
    Extraction["requirements"][number],
    "quote" | "occurrence" | "status"
  >,
) {
  const { quote } = row;
  let { occurrence } = row;
  if (quote === null) {
    if (row.status !== "open")
      throw new EvidenceError("incorrect_source_reference");
    if (occurrence !== 0) throw new EvidenceError("invalid_occurrence");
    return;
  }
  const first = source.indexOf(quote);
  if (first >= 0 && source.indexOf(quote, first + 1) < 0) occurrence = 1;
  if (source.includes(quote)) {
    if (
      !Number.isSafeInteger(occurrence) ||
      occurrence < 1 ||
      occurrence > source.length
    )
      throw new EvidenceError("invalid_occurrence");
    let exact;
    try {
      exact = locate(source, quote, occurrence - 1);
    } catch {
      throw new EvidenceError("invalid_occurrence");
    }
    return checked(source, exact);
  }
  const { text, boundaries } = mapped(source);
  let needle = fold(quote).trim();
  if (!text.includes(needle) && /^(["']).+\1$/u.test(needle))
    needle = needle.slice(1, -1).trim();
  const at = text.indexOf(needle);
  if (!needle || at < 0) throw new EvidenceError("quote_not_found");
  if (text.indexOf(needle, at + 1) >= 0)
    throw new EvidenceError("invalid_occurrence");
  const startIndex = boundaries.get(at),
    endIndex = boundaries.get(at + needle.length);
  if (startIndex === undefined || endIndex === undefined)
    throw new EvidenceError("invalid_offsets");
  const original = source.slice(startIndex, endIndex);
  if (fold(original) !== needle) throw new EvidenceError("invalid_offsets");
  return checked(source, {
    source: "originalRequest",
    quote: original,
    startIndex,
    endIndex,
  });
}
