import type { Extraction } from "./extraction";

const months =
  "january february march april may june july august september october november december".split(
    " ",
  );
function singleDate(text: string) {
  const matches = [
    ...text.matchAll(
      /\b(?:(\d{4})-(\d{2})-(\d{2})|(\d{1,2}) ([a-z]+) (\d{4})|([a-z]+) (\d{1,2}),? (\d{4}))\b/gi,
    ),
  ];
  if (matches.length !== 1) return;
  const [, y, m, d, day, month, year, usMonth, usDay, usYear] = matches[0];
  const yy = Number(y || year || usYear),
    mm = m ? Number(m) - 1 : months.indexOf((month || usMonth).toLowerCase()),
    dd = Number(d || day || usDay);
  const date = new Date(Date.UTC(yy, mm, dd));
  if (
    date.getUTCFullYear() !== yy ||
    date.getUTCMonth() !== mm ||
    date.getUTCDate() !== dd
  )
    return;
  return { date, literal: matches[0][0] };
}
export function daysUntilDate(text: string, now = new Date()) {
  const found = singleDate(text);
  if (!found) return;
  return (
    (found.date.getTime() -
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())) /
    86400000
  );
}
// Only repair a redundant confirmation of one explicit directive. Leave other
// questions (including time of day, dependencies and competing dates) intact.
export function explicitDeadline(
  source: string,
  row: Extraction["requirements"][number],
) {
  if (
    row.status !== "open" ||
    !row.quote ||
    !row.question ||
    row.question.simulation ||
    row.deliverable ||
    row.capability ||
    !/^(deadline|timeline|timing|delivery|schedule|constraint)$/i.test(
      row.category,
    ) ||
    /\b(hopefully|hope|aim|target|ideally|around|approx\w*|maybe|prefer\w*|possible|possibly|tentative\w*|flexible|if|unless|or|asap|not|instead|depends?|subject to|pending|might|could|roughly|about)\b/i.test(
      source,
    )
  )
    return;
  const literal = singleDate(source)?.literal;
  if (!literal || !row.quote.includes(literal)) return;
  const question = row.question.text.replace(literal, "DATE");
  if (
    !/^(?:is |can you confirm |please confirm )(?:DATE )?(?:the )?(?:final |firm |fixed )?(?:delivery |launch )?(?:deadline|date)(?: of DATE| DATE)?(?: firm| final| fixed| feasible| achievable| realistic)?\??$/i.test(
      question,
    )
  )
    return;

  // A second clause can qualify or contradict the first without a second full date.
  const clause = source.trim().replace(/[.!]$/, "");
  if (!clause.endsWith(literal) || /[.!?\n]/.test(clause)) return;
  const prefix = clause.slice(0, -literal.length).trim();
  if (
    /^(?:(?:please )?(?:deliver|launch|submit|publish|complete|finish|ship|release)\b[^,;:]*\bby|(?:final |delivery |launch )?deadline(?: is|:)?|due(?: by)?)$/i.test(
      prefix,
    )
  )
    return clause;
}

export const relativeEstimate =
  /\b(?:days?|weeks?|months?|years?)\s+(?:away|from now|later|earlier|ago|out|left|remaining|until)|\b(?:over|more than|less than|only|roughly|about|approximately)\s+(?:a|one|\d+)\s+(?:day|week|month|year)s?\b/i;
