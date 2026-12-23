import { locate } from "@/shared/contracts";
import type { Extraction } from "./extraction";
import { EvidenceError, resolveEvidence } from "./evidence";
import { normal } from "@/shared/domain/followUp";

const preference =
  /\b(modern|premium|simple|user[- ]friendly|professional|intuitive|easy to use|asap|quickly|pretty soon)\b/i;
const definition =
  /\b(?:means?|defined as|specifically|like|within|by \d|at most|under \d|no more than|using|with)\b|\d+\s*(?:clicks?|steps?|seconds?|days?)|[:=]/i;
const concepts = [
  [
    /\b(?:payments?|checkout)\b/i,
    /\b(?:pay\w*|checkout|upi|cards?|transactions?)\b/i,
  ],
  [
    /\b(?:bookings?|reservations?)\b/i,
    /\b(?:book\w*|reserv\w*|appointments?|slots?|schedul\w*)\b/i,
  ],
  [
    /\b(?:publishing|self.service edit\w*)\b/i,
    /\b(?:edit\w*|updat\w*|manag\w*|publish\w*|chang\w*|upload\w*)\b/i,
  ],
];

// Reject unsupported commitments for the existing bounded correction pass.
// A precise output can coexist with a vague modifier in the same source span.
export function validateMeaning(
  data: Extraction,
  source: string,
  partial = false,
  onRecovery?: () => void,
) {
  const rejected = new Set<number>();
  for (const [index, row] of data.requirements.entries()) {
    if (row.capability === index + 1 || row.status !== "open")
      row.capability = 0;
    try {
      const span = resolveEvidence(source, row);
      if (span && span.quote !== row.quote) {
        row.quote = span.quote;
        onRecovery?.();
      }
      checkMeaning(row, source);
    } catch (error) {
      if (
        !(error instanceof EvidenceError) ||
        !partial ||
        // An open output marked for delivery has conflicting scope as well as bad evidence.
        (row.status === "open" && row.deliverable)
      )
        throw error;
      rejected.add(index + 1);
    }
  }
  if (rejected.size) isolate(data, rejected);
  separatePreferences(data, source);
  // Recover an omitted, explicitly requested UI quality only in an unqualified clause.
  const quality =
    /\b(?:want|need|prefer|make|keep)\s+(?:a |an |the |it )?(simple|intuitive|user-friendly|modern|professional|premium) (?:interface|ui|design|layout|look|style)\b(?=[.!?]|$)/i.exec(
      source,
    );
  if (
    quality &&
    !data.requirements.some((r) =>
      r.quote?.toLowerCase().includes(quality[1].toLowerCase()),
    ) &&
    !definition.test(source) &&
    !/\b(?:not|never|don't|don’t|avoid|without)\b/i.test(source)
  ) {
    const quote = quality[1],
      at = quality.index + quality[0].indexOf(quote);
    data.requirements.push({
      title: "Clarify “" + quote + "”",
      description: "The requested quality needs a concrete reference.",
      category: "design",
      priority: "important",
      status: "open",
      quote,
      occurrence: source.slice(0, at).split(quote).length,
      deliverable: false,
      question: {
        text:
          "Which examples or measurable criteria would make the result feel “" +
          quote +
          "” to you?",
        why: "Agree on a way to review the result.",
        options: [],
        risk: null,
        simulation: null,
      },
    });
  }
  for (const row of data.requirements) {
    if (
      row.question &&
      /acceptance (?:tests?|criteria)|how (?:will|should) .*verify|sign.off criteria/i.test(
        row.question.text,
      )
    ) {
      row.category = "acceptance";
      row.question.simulation = null;
    }
  }
  completeWorkflows(data, source);
  // Choosing a route does not establish how the delivered work will be tested.
  for (const r of data.requirements)
    if (r.question?.simulation) r.category = "workflow";
  if (
    data.requirements.filter(
      (r) =>
        r.status === "confirmed" &&
        (r.category === "capability" || r.deliverable),
    ).length >= 3 &&
    data.requirements.some((r) => r.question) &&
    !data.requirements.some(
      (r) =>
        r.category === "acceptance" ||
        /acceptance|sign.off|success criteria/i.test(r.title),
    )
  ) {
    data.requirements.push({
      title: "Acceptance criteria",
      category: "acceptance",
      status: "open",
      quote: null,
      occurrence: 0,
      priority: "important",
      description: "The conditions for sign-off are still open.",
      deliverable: false,
      question: {
        text: "Which outcomes must you be able to verify before signing off on the work?",
        why: "Define how the agreed outputs will be checked.",
        options: [],
        risk: null,
        simulation: null,
      },
    });
  }
  const seen = new Set<string>();
  for (const row of data.requirements) {
    const { quote, question, title, status, capability } = row;
    const key = normal(title);
    if (seen.has(key)) throw Error("Duplicate requirement");
    seen.add(key);
    if (capability !== undefined && capability !== 0) {
      const parent = data.requirements[capability - 1];
      if (
        !Number.isInteger(capability) ||
        parent?.status !== "confirmed" ||
        !question
      )
        throw Error("Invalid capability");
    }
    if (!quote || status === "excluded" || row.category === "contradiction")
      continue;
    checkMeaning(row, source);
    if (
      question?.simulation &&
      capability &&
      !/\b(maybe|possibly|either|prefer|unsure|or)\b/i.test(quote)
    ) {
      // The capability already owns this quote. Its absent workflow has no evidence.
      const parent = data.requirements[capability - 1];
      if (
        parent.quote?.includes(quote) &&
        row.occurrence === parent.occurrence
      ) {
        row.quote = null;
        row.occurrence = 0;
      }
    }
  }
}

function checkMeaning(row: Extraction["requirements"][number], source: string) {
  const { quote, title, status } = row;
  if (
    !quote ||
    status === "excluded" ||
    (status === "open" && row.category === "contradiction")
  )
    return;
  if (status === "confirmed") {
    const start = locate(source, quote, row.occurrence - 1).startIndex;
    const prefix = source.slice(0, start);
    if (
      /\b(?:no|not|never|without|avoid|don['’]t|doesn['’]t|can['’]t|won['’]t)\s+(?:(?:include|need|want|allow|support|any|a|an|the|online)\s+)*["“‘']?$/i.test(
        prefix,
      ) ||
      /\b(?:no|not|never|without|avoid|\w+n['’]t)\b/i.test(quote)
    )
      throw new EvidenceError("unsupported_interpretation");
  }
  const term = title.match(preference)?.[0];
  if (
    term &&
    !quote.toLowerCase().replace(/\s+/gu, " ").includes(term.toLowerCase())
  )
    throw new EvidenceError("unsupported_interpretation");
  if (status === "confirmed") {
    if (term && !definition.test(quote))
      throw new EvidenceError("unsupported_interpretation");
    if (
      concepts.some(
        ([claim, support]) => claim.test(title) && !support.test(quote),
      )
    )
      throw new EvidenceError("unsupported_interpretation");
  }
}

// Preserve one-based slots so surviving references cannot shift to a different row.
function isolate(data: Extraction, rejected: Set<number>) {
  const rows = data.requirements;
  // A valid capability edge always points directly to a confirmed row.
  // Reject malformed chains before replacing any slots.
  rows.forEach((row, i) => {
    if (!row.capability) return;
    if (rows[row.capability - 1]?.status !== "confirmed")
      throw new EvidenceError("incorrect_source_reference");
    if (rejected.has(row.capability)) rejected.add(i + 1);
  });
  if (
    !rows.some(
      (row, i) =>
        !rejected.has(i + 1) && row.status === "confirmed" && row.quote,
    )
  )
    throw new EvidenceError("incorrect_source_reference");
  data.title = "Partial draft";
  data.objective = "Review the verified scope against the original request.";
  rows.forEach((row, i) => {
    if (rejected.has(i + 1)) {
      rows[i] = {
        title: "Source review " + (i + 1),
        description:
          "An interpretation could not be verified. Check the original request for omitted scope.",
        category: "source_review",
        status: "open",
        priority: "critical",
        quote: null,
        occurrence: 0,
        deliverable: false,
        question: {
          text:
            "What should be included or ruled out for unverified item " +
            (i + 1) +
            "?",
          why: "Compare the draft with the original request before agreeing scope.",
          options: [],
          simulation: null,
          risk: null,
        },
      };
    } else if (row.question?.risk?.related.some((id) => rejected.has(id)))
      row.question.risk = null;
  });
}

function separatePreferences(data: Extraction, source: string) {
  for (const r of [...data.requirements]) {
    if (
      !r.question ||
      !r.quote ||
      r.question.simulation ||
      r.category === "contradiction" ||
      definition.test(r.quote)
    )
      continue;
    const pair =
      /\b(modern|premium|professional)\s+(?:and|&)\s+(easy to use|user-friendly|intuitive)\b/i.exec(
        r.quote,
      );
    if (!pair) continue;
    const start =
      locate(source, r.quote, r.occurrence - 1).startIndex + pair.index;
    const occurrence = (text: string, offset: number) =>
      source.slice(0, offset).split(text).length;
    const style = pair[1],
      usability = pair[2];
    data.requirements.push({
      ...r,
      title: "Usability expectations",
      description: "The intended ease of use needs a concrete test.",
      quote: usability,
      occurrence: occurrence(usability, start + pair[0].lastIndexOf(usability)),
      question: {
        text: "Which tasks should a first-time user be able to complete without help?",
        why: "Identify the tasks to test for ease of use.",
        risk: null,
        options: [],
        simulation: null,
      },
    });
    Object.assign(r, {
      title: "Visual direction",
      description: "The visual style needs a reference.",
      quote: style,
      occurrence: occurrence(style, start),
      question: {
        ...r.question,
        text: "Which visual references best represent the style you want?",
        why: "A shared reference makes the design easier to review.",
        options: [],
      },
    });
  }
}

// Fill only absent workflow choices for a uniquely evidenced capability.
// A workflow never establishes agreement to a technology or a specific route.
const workflows = [
  {
    type: "booking",
    subject: /\b(bookings?|reservations?|appointments?)\b/i,
    evidence:
      /\b(book (?:a |an )?(?:sessions?|appointments?|slots?|classes?|visits?|rooms?|tickets?)|make reservations?)\b/i,
    choice: /instant|manual|approval|automatically confirm/i,
    title: "Booking approval",
    text: "Should bookings be confirmed instantly or reviewed before confirmation?",
  },
  {
    type: "payment",
    subject: /\b(payments?|checkout)\b/i,
    evidence: /\b(pay online|online payments?)\b/i,
    choice: /payment link|checkout|gateway|pay via|stripe|razorpay/i,
    title: "Payment workflow",
    text: "Should customers receive a payment link or pay through integrated checkout?",
  },
  {
    type: "content_management",
    subject:
      /portfolio|content|publishing|editorial|articles?|blog|pages?|products?|catalogue/i,
    evidence: /\b(edit|update|publish|manage|change|upload)\b/i,
    choice:
      /publish\w* (immediately|directly|automatically)|editorial|review before|publishing workflow|approval before/i,
    title: "Publishing workflow",
    text: "Should edits go live immediately or wait for review before publication?",
  },
] as const;
function completeWorkflows(data: Extraction, source: string) {
  if (
    !["website", "booking", "mobile_app", "saas", "ecommerce"].includes(
      data.category,
    )
  )
    return;
  const rows = data.requirements;
  for (const w of workflows) {
    if (
      rows.some(
        (r) =>
          (r.status === "excluded" || r.category === "contradiction") &&
          w.subject.test(r.title),
      )
    )
      continue;
    const supports = (r: (typeof rows)[number]) =>
      !!r.quote &&
      w.evidence.test(r.quote) &&
      w.subject.test(r.title + " " + r.quote) &&
      !/\b(maybe|possibly|might|optional|no|not|without|if|could|later)\b/i.test(
        r.quote,
      );
    const matches = rows.filter((r) => r.status === "confirmed" && supports(r));
    const decisions = rows.filter((r) => r.question?.simulation === w.type);
    if (decisions.length > 1) throw Error("Duplicate workflow");
    let decision = decisions[0];
    if (
      !matches.length &&
      decision &&
      supports(decision) &&
      decision.quote &&
      !w.choice.test(source)
    ) {
      const at = locate(
        source,
        decision.quote,
        decision.occurrence - 1,
      ).startIndex;
      const clause = source.slice(
        Math.max(0, source.lastIndexOf(".", at) + 1),
        at +
          decision.quote.length +
          (source.slice(at + decision.quote.length).match(/^[^.!?]*/)?.[0]
            .length ?? 0),
      );
      if (
        /\b(should|must|need|want|shall)\b/i.test(clause) &&
        !/\b(no|not|maybe|possibly|might|optional|without|unsure|undecided|whether|if|could|later|considering)\b/i.test(
          clause,
        )
      ) {
        const parent = {
          ...decision,
          title: decision.quote,
          description: decision.quote,
          category: "capability",
          status: "confirmed" as const,
          question: null,
          deliverable: true,
          capability: 0,
        };
        rows.push(parent);
        matches.push(parent);
        Object.assign(decision, {
          title: w.title,
          quote: null,
          occurrence: 0,
          description: w.text,
        });
      } else if (
        decision.question &&
        /\b(maybe|possibly|might|optional|unsure|undecided|whether|if|could|later|considering)\b/i.test(
          clause,
        )
      ) {
        decision.question.simulation = null;
      }
    }
    if (matches.length !== 1) continue;
    const parent = matches[0],
      capability = rows.indexOf(parent) + 1;
    parent.deliverable = true;
    for (const r of rows)
      if (
        r.question &&
        !r.capability &&
        w.subject.test(r.title) &&
        workflows.filter((x) => x.subject.test(r.title)).length === 1
      )
        r.capability = capability;
    if (!decision) {
      const existing = rows.find(
        (r) =>
          r.question &&
          !r.quote &&
          r.category !== "acceptance" &&
          w.subject.test(r.title + " " + r.question.text) &&
          w.choice.test(r.title + " " + r.question.text),
      );
      if (existing?.question) {
        decision = existing;
        existing.question.simulation = w.type;
      }
    }
    if (decision) {
      decision.capability = capability;
      continue;
    }
    if (
      w.choice.test(source) ||
      rows.some(
        (r) =>
          r.question &&
          r.category !== "acceptance" &&
          w.subject.test(r.title) &&
          /workflow|method|process|publishing|approval/i.test(r.title),
      )
    )
      continue;
    rows.push({
      title: w.title,
      category: "workflow",
      description: "Choose how this capability should work.",
      status: "open",
      capability,
      priority: "important",
      quote: null,
      occurrence: 0,
      deliverable: false,
      question: {
        text: w.text,
        why:
          "This choice determines the steps and responsibilities for " +
          parent.title +
          ".",
        options: [],
        simulation: w.type,
        risk: null,
      },
    });
  }
}
