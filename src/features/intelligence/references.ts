// Display numbering belongs to the workspace. Never rewrite source evidence,
// reviewer text or the structured IDs used for validation and decisions.
export function withoutReferences(prose: string) {
  return prose
    .replace(
      /\b(?:Q|Question)\s*[-‐‑–—#]\s*\d+(?:[.-]\d+)*\b|\bQuestion\s+\d+\b/gi,
      "the question",
    )
    .replace(
      /\b(?:R|Requirement)\s*[-‐‑–—#]\s*\d+(?:[.-]\d+)*\b|\bRequirement\s+\d+\b/gi,
      "the requirement",
    );
}
