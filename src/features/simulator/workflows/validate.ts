import { alternative, type Alternative, type Screen } from "@/shared/contracts";

const allowed: Record<Screen["componentType"], string[]> = {
  product_listing: ["item"],
  product_details: ["item"],
  shopping_cart: ["item"],
  checkout_form: [],
  payment_screen: [],
  confirmation: [],
  calendar: ["session"],
  time_slot_picker: ["session"],
  booking_form: ["session"],
  approval_pending: ["reviewer"],
  login_form: [],
  signup_form: [],
  contact_form: ["prompt"],
  message_preview: ["message"],
  admin_dashboard: ["page"],
  content_editor: ["page"],
};

// Actions are display text. A target may only advance within this alternative.
export function validPath(a: Alternative) {
  if (!alternative.safeParse(a).success || !a.proposedDecision.trim())
    return false;
  const ids = a.screens.map((s) => s.id);
  return (
    new Set(ids).size === ids.length &&
    a.screens.every((s, i) => {
      const { props, availableActions: actions } = s;
      return (
        s.id.trim() &&
        s.title.trim() &&
        actions.length === 1 &&
        actions[0].trim() &&
        Object.entries(props).every(
          ([key, value]) =>
            value.trim() &&
            value.length <= 200 &&
            (key === "nextId"
              ? ids.indexOf(value) > i
              : allowed[s.componentType].includes(key)),
        )
      );
    })
  );
}
