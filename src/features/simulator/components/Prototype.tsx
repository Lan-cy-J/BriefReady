import { useState } from "react";
import {
  CakeSlice,
  CalendarDays,
  ShoppingCart,
  CreditCard,
  CheckCircle,
  Mail,
  Clock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Alternative } from "@/shared/contracts";
const icons = {
  product_listing: CakeSlice,
  shopping_cart: ShoppingCart,
  payment_screen: CreditCard,
  confirmation: CheckCircle,
  message_preview: Mail,
  approval_pending: Clock,
};
export function Prototype({
  alternative,
  context,
}: {
  alternative: Alternative;
  context: string;
}) {
  const [i, set] = useState(0);
  const steps = alternative.screens,
    step = steps[i],
    kind = step.componentType;
  const Icon = Object.hasOwn(icons, kind)
    ? icons[kind as keyof typeof icons]
    : CalendarDays;
  return (
    <section className="stage">
      <span className="label">
        Preview · {i + 1} / {steps.length}
      </span>
      <Icon size={62} strokeWidth={1.2} />
      <strong>{context}</strong>
      <h2 aria-live="polite">{step.title}</h2>
      {kind === "checkout_form" && (
        <Input aria-label="Demo address" defaultValue="14 Garden Road" />
      )}
      {kind === "contact_form" && (
        <Input aria-label="Demo order" defaultValue="One cake for pickup" />
      )}
      <Button onClick={() => set((i + 1) % steps.length)}>
        {step.availableActions[0]}
      </Button>
      <Button variant="ghost" disabled={!i} onClick={() => set(i - 1)}>
        Back
      </Button>
    </section>
  );
}
