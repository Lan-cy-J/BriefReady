export const messages = {
  context: "Check the answer and reopen the current question before retrying.",
  input: "Paste a request of 1 to 5,000 characters before analysing.",
  mode: "Set AI_MODE to mock or live on the server.",
  key: "Live analysis needs GROQ_API_KEY on the server. Configure it and restart.",
  auth: "Groq denied access. Check the server API key and model permissions.",
  busy: "The analysis service is busy. Please try again shortly.",
  timeout: "Analysis timed out. Please retry or shorten the request.",
  invalid:
    "We couldn't verify some extracted requirements. Please retry the analysis.",
  evidence:
    "We couldn't verify some extracted requirements. Please retry the analysis. Check the source wording and any conflicting instructions.",
  unexpected: "Unexpected analysis error. Please retry.",
  model:
    "Groq rejected the request. Check GROQ_MODEL and strict output support.",
  unavailable:
    "Analysis is temporarily unavailable. Your request has been preserved. Please retry.",
};
export class AnalysisError extends Error {
  constructor(
    readonly code: keyof typeof messages,
    readonly retryAfterMs?: number,
  ) {
    super(messages[code]);
  }
}
