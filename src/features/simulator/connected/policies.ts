import type { Timing } from "./journey";

export const policies = {
  before: {
    approve: "Keep payment",
    reject: "Cancel and refund",
    fail: "Pause before review",
    rule: "Refunds are unavailable",
    conflict:
      "A rejected request has already been paid for. Enable refunds or take payment after approval.",
    question: "Who issues a refund if staff reject a paid request?",
    output: "Refund processing and tracking",
    dependency: "Payment gateway and refund support",
  },
  after: {
    approve: "Collect payment",
    reject: "Cancel without charge",
    fail: "Hold until retry or expiry",
    rule: "Release availability immediately on approval",
    conflict:
      "The customer needs time to pay. Reserve availability until payment or expiry, or collect payment first.",
    question: "How long can an approved request stay unpaid?",
    output: "Payment deadline and release of held capacity",
    dependency: "Payment gateway and expiry rules",
  },
  none: {
    approve: "Grant access",
    reject: "Keep access locked",
    fail: null,
    rule: "Allow access before review",
    conflict:
      "An applicant could sign in even if the admin rejects them. Keep access locked until approval.",
    question: "Who can approve an application?",
    output: "Role-based access controls",
    dependency: "Account permissions",
  },
} satisfies Record<Timing, Record<string, string | null>>;
export function checkRule(timing: Timing, rule: string) {
  return policies[timing].rule === rule ? policies[timing].conflict : undefined;
}
