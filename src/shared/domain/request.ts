export const requestHint =
  "Please describe what you would like built, designed or delivered. For example, a website for your bakery with online ordering.";

export function needsDetails(value: string) {
  const words = value.replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  return (
    !words ||
    /^(?:(?:hi|hey|hello|greetings|good (?:morning|afternoon|evening))(?: there| everyone| team)?|test|testing)$/i.test(
      words,
    )
  );
}
