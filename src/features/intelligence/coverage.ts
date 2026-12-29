import type { Extraction } from "./extraction";

type Row = Extraction["requirements"][number];

// Add open decisions only. A missing field is never evidence of an agreement.
export function coverDecisions(data: Extraction, source: string) {
  const rows = data.requirements;
  const design = ["branding", "design"].includes(data.category);
  const web = [
    "booking",
    "website",
    "mobile_app",
    "ecommerce",
    "saas",
  ].includes(data.category);
  const outputs = rows.filter(
    (r) =>
      r.status === "confirmed" &&
      (r.deliverable || r.category === "capability"),
  );
  if (
    !rows.some((r) => r.status === "confirmed") ||
    rows.some((r) => r.category === "source_review")
  )
    return;
  const covered = (test: RegExp) =>
    rows.some((r) => test.test([r.title, r.question?.text].join(" ")));
  function ask(
    test: RegExp,
    title: string,
    text: string,
    why: string,
    category = "scope",
  ) {
    if (
      covered(test) ||
      rows.some((r) => r.title.toLowerCase() === title.toLowerCase())
    )
      return;
    rows.push({
      title,
      category,
      description: why,
      priority: "important",
      status: "open",
      quote: null,
      occurrence: 0,
      deliverable: false,
      question: { text, why, options: [], risk: null, simulation: null },
    });
  }
  if (design) {
    if (
      !/\b(?:svg|png|pdf|jpeg|jpg|psd|eps|figma|vector|canva|editable|print.ready|any format|formats? (?:are )?flexible)\b/i.test(
        source,
      )
    )
      ask(
        /formats?|file types?|file extensions?/i,
        "Final file formats",
        "Which file formats do you need for each design?",
        "File types depend on where the designs will be used.",
        "delivery",
      );
    if (
      /branding materials|collateral|brand(?:ing)? (?:kit|assets|package)|brand identity/i.test(
        source,
      ) &&
      !/\b(?:including|consists of|namely|such as|only|business cards?|templates?|letterhead)\b/i.test(
        source,
      )
    )
      ask(
        /asset list|which (?:items|materials|assets)|what (?:items|materials|assets)|specific .*materials|collateral list/i,
        "Asset list",
        "Which branded items should be delivered?",
        "Layouts depend on the agreed asset list.",
      );
    if (
      !/\b(?:brand guidelines|style guide|reference (?:provided|attached)|minimalist|monochrome|creative freedom|any style|no (?:style|design) preference|style is flexible|designer.s choice)\b/i.test(
        source,
      )
    )
      ask(
        /style|direction|visual|personality|modern|premium|playful|references?|look and feel/i,
        "Design direction",
        "Which visual references should guide the design?",
        "Agree on the intended look before drafting.",
        "design",
      );
    if (
      !/\b(?:\d+|zero|one|two|three|four|five|no|unlimited|flexible)\s+(?:rounds? of )?(?:revisions?|changes?|rounds?)\b|\brevisions? (?:are )?(?:excluded|flexible|unlimited)/i.test(
        source,
      )
    )
      ask(
        /revisions?|rounds?|iterations?|changes included/i,
        "Revision limits",
        "How many revision rounds should be included?",
        "Define when additional changes need new approval.",
      );
  }
  const substantial =
    outputs.length >= 3 || rows.some((r) => r.question?.simulation);
  if (
    web &&
    /\b(?:photos?|photographs?|written copy|page content|product descriptions?)\b/i.test(
      source,
    ) &&
    !rows.some(
      (r) =>
        r.category === "responsibility" &&
        /photo|copy|content|image/i.test(r.title),
    ) &&
    !/\b(?:no|without|exclude) (?:photos?|photographs?|copy|content)\b/i.test(
      source,
    )
  )
    ask(
      /content owner|who .*?(?:provid|suppl|writ|creat)|asset owner/i,
      "Content ownership",
      "Who will supply the site's copy and images?",
      "Agree on who prepares content before launch.",
    );
  const contentProject =
    outputs.length > 0 &&
    ["marketing", "writing", "data_analytics"].includes(data.category);
  const webProject =
    web &&
    outputs.some((r) => r.deliverable) &&
    /\b(?:website|app|platform|portal|store)\b/i.test(source);
  if (!(design || substantial || contentProject || webProject)) return;
  if (
    !rows.some((r) => r.category === "deadline" && r.quote) &&
    !/\b(?:no (?:fixed )?(?:deadline|timeline|rush)|flexible (?:launch|timing|timeline|deadline)|(?:timeline|deadline|timing|schedule) (?:is )?flexible|whenever|by \d+|by (?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*|within \d+ (?:days?|weeks?|months?)|20\d\d-\d\d-\d\d)\b/i.test(
      source,
    )
  )
    ask(
      /deadline|timeline|launch|due date|when .*?(?:need|ready|deliver)|delivery date|schedule for delivery/i,
      "Project timeline",
      "When should the work be delivered, or is timing flexible?",
      "Confirm delivery expectations.",
      "delivery",
    );
  if (
    !rows.some((r) => r.category === "acceptance") &&
    !/\b(?:no (?:formal )?(?:sign.off|acceptance)|accepted when|sign.off when|acceptance criteria:)/i.test(
      source,
    )
  )
    ask(
      /acceptance|sign.off|success criteria|verify before|approval criteria/i,
      "Acceptance criteria",
      "Which outcomes must you be able to verify before signing off on the work?",
      "Define how the agreed outputs will be checked.",
      "acceptance",
    );
}

// Only recover affirmative first-person clauses. Preserve a single contiguous
// original span including the owner and verb for each coordinated asset.
export function coverResponsibilities(data: Extraction, source: string) {
  // Retain the requested search dimension when extraction drops it.
  const browse =
    /\b(?:customers|users|visitors) can ((?:browse|filter|search) [a-z]+ by [a-z]+)(?=[.!]|$)/i.exec(
      source,
    );
  if (
    browse &&
    !/\b(?:not|whether|if|unless|maybe|unsure)\b/i.test(source) &&
    !source.includes(browse[0] + "?") &&
    ["website", "ecommerce"].includes(data.category)
  ) {
    const title = browse[1][0].toUpperCase() + browse[1].slice(1);
    const existing = data.requirements.find((r) =>
      r.title.toLowerCase().includes(title.split(" ")[0].toLowerCase()),
    );
    if (!existing)
      data.requirements.push({
        title,
        category: "capability",
        status: "confirmed",
        description: browse[0],
        quote: browse[0],
        occurrence: 1,
        deliverable: true,
        question: null,
        priority: "critical",
      });
    else if (
      existing.status === "confirmed" &&
      existing.quote &&
      browse[0].includes(existing.quote) &&
      !/ by /i.test(existing.title)
    ) {
      existing.title = title;
      existing.quote = browse[0];
      existing.occurrence = 1;
    }
  }
  const assets = [
    ["photographs", /\b(?:photos?|photographs?|images?)\b/i],
    ["written copy", /\b(?:copy|text|written content|descriptions?)\b/i],
    ["existing data", /\b(?:data ?sets?|csv|spreadsheets?|database)\b/i],
  ] as const;
  const clauses =
    /(?:^|[.!?\n])\s*((?:we|i|the client|client)(?:['’]ll| will| shall)? (?:provide|supply|send|share) [^.!?\n]+)/gi;
  for (const [, quote] of source.matchAll(clauses)) {
    if (
      /\b(?:not|maybe|without|except|if|or|could|might|unless|only if|no|can|possibly)\b/i.test(
        quote,
      ) ||
      source.includes(quote + "?")
    )
      continue;
    // Keep mixed or conditional responsibilities for contextual extraction.
    if (
      /\b(?:but|you|they|developer|contractor|then|will need|and (?:we|i|the|want|need))\b/i.test(
        quote,
      )
    )
      continue;
    const suppliesBoth = assets[0][1].test(quote) && assets[1][1].test(quote);
    for (const [asset, pattern] of assets) {
      if (!pattern.test(quote)) continue;
      const existing = data.requirements.find(
        (r) =>
          (pattern.test(r.title) ||
            (r.status === "open" &&
              (pattern.test(r.question?.text ?? "") ||
                (suppliesBoth &&
                  /content|assets/i.test(r.question?.text ?? ""))))) &&
          ((r.status === "confirmed" && r.quote && quote.includes(r.quote)) ||
            (r.status === "open" &&
              !r.quote &&
              /who (?:will |is |should )?(?:provid|suppl|responsible for)/i.test(
                r.question?.text ?? "",
              ) &&
              !assets.some(
                ([, test]) =>
                  test.test(r.question?.text ?? "") && !test.test(quote),
              ) &&
              !r.question?.simulation)),
      );
      if (existing) {
        existing.category = "responsibility";
        existing.deliverable = false;
        existing.question = null;
        existing.capability = 0;
        existing.status = "confirmed";
        existing.description = quote;
        existing.quote = quote;
        existing.occurrence = 1;
        existing.title = "Client supplies " + asset;
        continue;
      }
      if (
        data.requirements.some(
          (r) =>
            pattern.test(r.title) &&
            (r.status === "excluded" ||
              (r.category === "responsibility" && r.status === "confirmed")),
        )
      )
        continue;
      const row: Row = {
        title: "Client supplies " + asset,
        description: quote,
        category: "responsibility",
        status: "confirmed",
        quote,
        occurrence: 1,
        deliverable: false,
        priority: "important",
        question: null,
      };
      data.requirements.push(row);
    }
  }
}
