const months =
  "january february march april may june july august september october november december".split(
    " ",
  );
export function daysUntilDate(text: string, now = new Date()) {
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
  return (
    (date.getTime() -
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())) /
    86400000
  );
}
export const relativeEstimate =
  /\b(?:days?|weeks?|months?|years?)\s+(?:away|from now|later|earlier|ago|out|left|remaining|until)|\b(?:over|more than|less than|only|roughly|about|approximately)\s+(?:a|one|\d+)\s+(?:day|week|month|year)s?\b/i;
