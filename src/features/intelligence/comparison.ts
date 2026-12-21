import type { Project, Simulation } from "@/shared/contracts";
import { path } from "@/shared/fixtures/create";

export function comparison(
  p: Project,
  type: Simulation["simulationType"] | null,
  requirementId: string,
  questionId: string,
  title: string,
): Simulation | undefined {
  if (
    (type !== "payment" && type !== "booking") ||
    !["website", "ecommerce", "mobile_app", "booking", "saas"].includes(
      p.projectType,
    )
  )
    return;
  const alternatives =
    type === "booking"
      ? [
          path(
            "instant",
            "Instant booking",
            "Confirm an available slot immediately.",
            "medium",
            [
              ["calendar", "Choose an available slot", "Reserve"],
              ["confirmation", "Booking confirmed", "Restart"],
            ],
            ["Instant reservation"],
            ["Current availability"],
            "Scheduling conflicts",
            "Availability stays current",
          ),
          path(
            "review",
            "Manual approval",
            "Review each request before confirmation.",
            "low",
            [
              ["booking_form", "Choose a slot", "Request"],
              ["approval_pending", "Waiting for approval", "Restart"],
            ],
            ["Booking request queue"],
            ["Reviewer availability"],
            "Approval delays",
            "Someone reviews requests",
          ),
        ]
      : [
          path(
            "link",
            "Payment link",
            "Send a separate payment link.",
            "low",
            [
              ["message_preview", "Payment link received", "Open link"],
              ["payment_screen", "Hosted payment", "Restart"],
            ],
            ["Payment link workflow"],
            ["Hosted payment service"],
            "Unmatched payments",
            "Customers can open external links",
          ),
          path(
            "integrated",
            "Integrated payment",
            "Take payment directly in the product.",
            "high",
            [
              ["payment_screen", "Complete payment", "Pay · demo"],
              ["confirmation", "Payment confirmed", "Restart"],
            ],
            ["Integrated payment flow"],
            ["Payment integration"],
            "Failed transactions",
            "An integration is available",
          ),
        ];
  for (const a of alternatives) {
    a.id = questionId + "-" + a.id;
    a.scopeImpact.affected = [requirementId];
    a.scopeImpact.removed = alternatives
      .filter((x) => x !== a)
      .flatMap((x) => x.scopeImpact.additionalDeliverables);
  }
  return {
    id: "S-" + questionId,
    requirementId,
    questionId,
    simulationType: type,
    title,
    description: "Compare proposed workflows before approval.",
    projectContext: p.title,
    alternatives,
  };
}
