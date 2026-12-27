export const scenarios = {
  fitness: {
    name: "Fitness booking",
    item: "Morning yoga",
    detail: "Studio A · 60 min",
    staff: "Trainer",
    customer: "Customer",
    subject: "Booking",
    choice: "Class time",
    options: ["09:00", "10:30", "11:45"],
    reasons: ["Class is full", "Trainer unavailable"],
    success: "Booking confirmed",
    request: "Request a place",
    check: "Check class capacity",
    dependency: "Class availability",
    queue: "Trainer review queue",
  },
  bakery: {
    name: "Bakery order",
    item: "Lemon drizzle cake",
    detail: "Bakery counter · Pickup",
    staff: "Baker",
    customer: "Customer",
    subject: "Order",
    choice: "Pickup time",
    options: ["12:00", "14:00", "16:00"],
    reasons: ["Out of stock", "Pickup slot full"],
    success: "Order confirmed",
    request: "Request an order",
    check: "Check stock and pickup availability",
    dependency: "Stock availability",
    queue: "Order review queue",
  },
  member: {
    name: "Membership",
    item: "Studio membership",
    detail: "Demo profile · Alex",
    staff: "Admin",
    customer: "Applicant",
    subject: "Application",
    choice: "Access level",
    options: ["Member", "Contributor"],
    reasons: ["Invitation required", "Profile incomplete"],
    success: "Access granted",
    request: "Apply for access",
    check: "Check eligibility",
    dependency: "Member permissions",
    queue: "Application review queue",
  },
};
export type Scenario = keyof typeof scenarios;
export type Timing = "before" | "after" | "none";
type Stage =
  | "choose"
  | "pay"
  | "failed"
  | "review"
  | "confirmed"
  | "rejected"
  | "refunding"
  | "refunded";
export type Role = "customer" | "staff";
export type Journey = {
  scenario: Scenario;
  timing: Timing;
  stage: Stage;
  choice: string;
  reason: string;
  role: Role;
};
export function start(scenario: Scenario, timing: Timing = "before"): Journey {
  const config = scenarios[scenario];
  return {
    scenario,
    timing:
      scenario === "member" ? "none" : timing === "after" ? "after" : "before",
    stage: "choose",
    choice: config.options[0],
    reason: config.reasons[0],
    role: "customer",
  };
}
type Event =
  "request" | "paid" | "fail" | "accept" | "reject" | "refund" | "complete";
export function move(s: Journey, event: Event): Journey {
  const next = (stage: Stage): Journey => ({ ...s, stage });
  if (s.role === "customer") {
    if (s.stage === "choose" && event === "request")
      return next(s.timing === "before" ? "pay" : "review");
    if (s.stage === "pay" || s.stage === "failed") {
      if (event === "fail" && s.stage !== "failed") return next("failed");
      if (event === "paid")
        return next(s.timing === "before" ? "review" : "confirmed");
    }
  } else {
    if (s.stage === "review") {
      if (event === "accept")
        return next(s.timing === "after" ? "pay" : "confirmed");
      if (event === "reject") return next("rejected");
    }
    if (s.stage === "rejected" && s.timing === "before" && event === "refund")
      return next("refunding");
    if (s.stage === "refunding" && event === "complete")
      return next("refunded");
  }
  return s;
}
export function status(s: Journey) {
  const { stage, timing } = s;
  const declined =
    stage === "rejected" || stage === "refunding" || stage === "refunded";
  const accepted =
    stage === "confirmed" ||
    (timing === "after" && (stage === "pay" || stage === "failed"));
  const paid =
    stage === "confirmed" ||
    (timing === "before" && (stage === "review" || declined));
  const payment =
    stage === "refunded"
      ? "Returned"
      : paid
        ? "Paid"
        : stage === "failed"
          ? "Failed"
          : declined
            ? "No charge"
            : "Unpaid";
  const review = declined
    ? "Rejected"
    : accepted
      ? "Accepted"
      : stage === "review"
        ? "Pending"
        : "Not started";
  const refund =
    stage === "refunded"
      ? "Completed"
      : stage === "refunding"
        ? "Processing"
        : declined && paid
          ? "Required"
          : "Not needed";
  const result =
    stage === "confirmed"
      ? "Confirmed"
      : declined
        ? "Cancelled"
        : stage === "choose"
          ? "Draft"
          : stage === "review"
            ? "In review"
            : "Awaiting payment";
  return { declined, accepted, payment, review, refund, result };
}
export function path(s: Journey) {
  const { declined } = status(s);
  const steps: Stage[] = ["choose"];
  if (s.timing === "before") steps.push("pay");
  steps.push("review");
  if (declined) {
    steps.push("rejected");
    if (s.timing === "before") steps.push("refunding", "refunded");
  } else {
    if (s.timing === "after") steps.push("pay");
    steps.push("confirmed");
  }
  const labels: Record<Stage, string> = {
    choose: "Request",
    pay: "Payment",
    failed: "Payment failed",
    review: scenarios[s.scenario].staff + " review",
    confirmed: "Confirmation",
    rejected: "Rejection",
    refunding: "Refund",
    refunded: "Returned",
  };
  return {
    labels: steps.map((step) =>
      step === "pay" && s.stage === "failed" ? labels.failed : labels[step],
    ),
    index: steps.indexOf(s.stage === "failed" ? "pay" : s.stage),
  };
}
