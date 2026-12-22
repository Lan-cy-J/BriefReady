import type {
  Project,
  Screen,
  Simulation,
  Alternative,
} from "@/shared/contracts";
import { path } from "@/shared/fixtures/create";

type Family = Simulation["simulationType"];
type Steps = Parameters<typeof path>[4];
type Follow = [string, string];
type Choice = { option: Alternative; follow: Follow[] };
function choice(args: Parameters<typeof path>, ...follow: Follow[]): Choice {
  return { option: path(...args), follow };
}

export function templates(type: Family, p: Project): Choice[] {
  const cart = p.requirements.some(
    (r) =>
      r.status === "confirmed" &&
      r.evidence.some((e) => /shopping cart|basket/i.test(e.quote)),
  );
  const item: Steps = [
    ["product_listing", "Select an example item", "Continue"],
  ];
  const slot: Steps = [
    ["calendar", "Choose a day", "See times"],
    ["time_slot_picker", "Choose a time", "Continue"],
    ["booking_form", "Review session", "Submit"],
  ];
  const manage: Steps = [["admin_dashboard", "Choose a page", "Edit draft"]];
  switch (type) {
    case "payment":
      return [
        choice(
          [
            "link",
            "Payment after approval",
            "Review the request before sending payment instructions.",
            "medium",
            [
              ...item,
              ["approval_pending", "Review request", "Simulate approval"],
              ["message_preview", "Payment instructions sent", "Restart"],
            ],
            ["Order request capture", "Payment instructions"],
            ["Customer contact details", "Approval process"],
            "Manual checks can delay matching a payment to an order.",
            "Staff can review requests before payment.",
          ],
          ["Order approval", "Who approves requests before payment?"],
          [
            "Payment verification",
            "How will a payment be matched to its request?",
          ],
        ),
        choice(
          [
            "checkout",
            "Integrated checkout",
            "Collect payment inside the product.",
            "high",
            [
              ...item,
              ...(cart
                ? [
                    [
                      "shopping_cart",
                      "Review basket",
                      "Checkout",
                    ] as Steps[number],
                  ]
                : []),
              ["checkout_form", "Review checkout", "Continue"],
              ["payment_screen", "Choose demo payment", "Pay"],
              ["confirmation", "Payment received", "Restart"],
            ],
            [
              "Checkout interface",
              "Payment integration",
              "Payment status feedback",
            ],
            ["Payment service access"],
            "Failed payments may leave orders in an uncertain state.",
            "A supported payment service is available.",
          ],
          ["Payment provider", "Which payment service should be used?"],
          ["Failed payments", "What happens when payment fails?"],
          ["Refund handling", "What refund rules apply?"],
        ),
      ];
    case "booking":
      return [
        choice(
          [
            "review",
            "Manual booking approval",
            "Hold requests for review.",
            "low",
            [...slot, ["approval_pending", "Awaiting review", "Restart"]],
            ["Booking request queue"],
            ["Reviewer availability"],
            "Overlapping requests may wait for approval.",
            "Someone reviews each request.",
          ],
          ["Booking reviewer", "Who approves pending bookings?"],
        ),
        choice(
          [
            "instant",
            "Instant booking",
            "Confirm open slots immediately.",
            "medium",
            [...slot, ["confirmation", "Booking confirmed", "Restart"]],
            ["Instant reservation"],
            ["Current availability"],
            "Concurrent reservations can conflict.",
            "Availability updates immediately.",
          ],
          ["Availability source", "Which calendar determines availability?"],
        ),
      ];
    case "authentication":
      return [
        choice(
          [
            "invite",
            "Existing members only",
            "Sign in with a provisioned account.",
            "medium",
            [
              ["login_form", "Choose an existing demo profile", "Sign in"],
              ["confirmation", "Access granted", "Restart"],
            ],
            ["Member sign-in", "Account provisioning"],
            ["Approved member list"],
            "Outdated access lists can lock out members.",
            "An owner manages invitations.",
          ],
          ["Invitation owner", "Who can invite or remove members?"],
        ),
        choice(
          [
            "join",
            "Self-service registration",
            "Members create their own accounts.",
            "high",
            [
              ["signup_form", "Choose a new demo profile", "Join"],
              ["confirmation", "Account created", "Restart"],
            ],
            ["Registration form", "Account recovery"],
            ["Eligibility rules"],
            "Unverified signups may access restricted resources.",
            "Members can register independently.",
          ],
          ["Member eligibility", "How should new members prove eligibility?"],
        ),
      ];
    case "enquiry":
      return [
        choice(
          [
            "direct",
            "Direct submission",
            "Send the enquiry immediately.",
            "low",
            [
              ["contact_form", "Write an enquiry", "Send"],
              ["confirmation", "Enquiry received", "Restart"],
            ],
            ["Enquiry submission"],
            ["Receiving inbox"],
            "Accidental submissions reach staff.",
            "The message needs no final check.",
          ],
          ["Enquiry routing", "Who receives new enquiries?"],
        ),
        choice(
          [
            "preview",
            "Review before sending",
            "Let the sender check the draft first.",
            "medium",
            [
              ["contact_form", "Write an enquiry", "Review"],
              ["message_preview", "Review draft", "Send"],
              ["confirmation", "Enquiry received", "Restart"],
            ],
            ["Enquiry submission", "Draft review"],
            ["Receiving inbox", "Temporary draft"],
            "An extra step can increase abandonment.",
            "Senders want a final check.",
          ],
          ["Draft review", "Which details should appear for review?"],
        ),
      ];
    case "content_management":
      return [
        choice(
          [
            "publish",
            "Direct publishing",
            "Publish edits immediately.",
            "low",
            [
              ...manage,
              ["content_editor", "Edit content", "Publish"],
              ["confirmation", "Changes published", "Restart"],
            ],
            ["Content editor", "Direct publishing"],
            ["Publishing permissions"],
            "Mistakes can go public immediately.",
            "Editors can publish independently.",
          ],
          ["Publishing rights", "Who may publish content directly?"],
        ),
        choice(
          [
            "editorial",
            "Editorial approval",
            "Review drafts before publication.",
            "medium",
            [
              ...manage,
              ["content_editor", "Edit content", "Request review"],
              ["approval_pending", "Awaiting editorial approval", "Restart"],
            ],
            ["Content editor", "Draft approval queue"],
            ["Review permissions"],
            "Unassigned drafts can delay publication.",
            "A reviewer is available.",
          ],
          ["Editorial reviewer", "Who signs off on each draft?"],
        ),
      ];
  }
}

const keys: Partial<Record<Screen["componentType"], string>> = {
  product_listing: "item",
  product_details: "item",
  shopping_cart: "item",
  calendar: "session",
  time_slot_picker: "session",
  booking_form: "session",
  approval_pending: "reviewer",
  contact_form: "prompt",
  message_preview: "message",
  admin_dashboard: "page",
  content_editor: "page",
};
export function labelScreens(a: Alternative, p: Project, type: Family) {
  const text = p.originalRequest;
  const photo = /photograph/i.test(text);
  const session = photo
    ? "Portrait photography session"
    : /fitness/i.test(text)
      ? "Fitness session"
      : "Sample appointment";
  const labels: Record<string, string> = {
    item: photo
      ? session
      : /bakery|cake/i.test(text)
        ? "Custom chocolate cake"
        : /canteen/i.test(text)
          ? "Lunch order"
          : "Sample item",
    session,
    reviewer:
      type === "content_management"
        ? "editor"
        : photo
          ? "studio staff"
          : "staff",
    page: /portfolio/i.test(text)
      ? "Portfolio"
      : /blog|article/i.test(text)
        ? "Article"
        : /class schedule/i.test(text)
          ? "Class schedule"
          : /product/i.test(text)
            ? "Product listing"
            : "Sample page",
    prompt: "What would you like to ask about " + p.title.slice(0, 120) + "?",
    message:
      type === "payment"
        ? "Example payment instructions"
        : "Draft enquiry about " + p.title.slice(0, 120),
  };
  for (const screen of a.screens) {
    const key = keys[screen.componentType];
    if (key) screen.props = { [key]: labels[key] };
  }
}
