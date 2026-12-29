import type { Simulation, Alternative } from "../contracts";
type ReplayPick = {
  flow: { simulation: Pick<Simulation, "simulationType" | "projectContext"> };
  option: {
    screens: Pick<Alternative["screens"][number], "componentType" | "props">[];
  };
};
// Follow the same forward jumps as the single-workflow renderer. Client
// snapshots already contain only reachable steps and have no screen props.
function reachable(pick: ReplayPick) {
  const screens = pick.option.screens;
  const path: typeof screens = [];
  for (let i = 0; i < screens.length;) {
    const current = screens[i];
    path.push(current);
    const target = current.props.nextId;
    if (target === undefined) i++;
    else {
      const next = screens.findIndex((s) => "id" in s && s.id === target);
      if (next <= i) return [];
      i = next;
    }
  }
  return path;
}
export function plan(picks: ReplayPick[], payFirst: boolean) {
  const booking = picks.find(
    (x) => x.flow.simulation.simulationType === "booking",
  );
  const payment = picks.find(
    (x) => x.flow.simulation.simulationType === "payment",
  );
  const bookingPath = booking && reachable(booking);
  const paymentPath = payment && reachable(payment);
  const approval = bookingPath?.find(
    (s) => s.componentType === "approval_pending",
  );
  const linkReview = paymentPath?.find(
    (s) => s.componentType === "approval_pending",
  );
  const checkout = paymentPath?.some(
    (s) => s.componentType === "payment_screen",
  );
  if (!booking && !payment) return;
  if (payment && !checkout && !linkReview) return;
  if (
    booking &&
    !approval &&
    !bookingPath?.some((s) => s.componentType === "confirmation")
  )
    return;
  const base = booking ?? payment!;
  const item =
    (bookingPath ?? paymentPath ?? [])
      .map((s) => s.props.session || s.props.item)
      .find(Boolean) ?? base.flow.simulation.projectContext;
  return {
    item,
    booking: !!booking,
    review: !!(approval || linkReview),
    reviewer: approval?.props.reviewer ?? linkReview?.props.reviewer ?? "Staff",
    pay: !!payment,
    canChooseTiming: !!(approval && checkout && !linkReview),
    before: !!(approval && checkout && !linkReview && payFirst),
    conflict: !!(booking && !approval && linkReview),
  };
}
