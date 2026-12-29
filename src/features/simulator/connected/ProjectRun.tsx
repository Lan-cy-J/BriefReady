import { useRef, useState } from "react";
import { ArrowRight, ClipboardCheck, Undo2, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { steps, type Plan } from "./projectPlan";
import c from "./project.module.css";

type Run = { index: number; rejected: boolean; failed: boolean };
const first = { index: 0, rejected: false, failed: false };
const names: Record<string, string> = {
  request: "Request",
  payment: "Payment",
  review: "Staff review",
  refund: "Refund due",
  processing: "Refund processing",
  cancelled: "Cancelled",
  confirmed: "Confirmed",
};

export function ProjectRun({ plan: p }: { plan: Plan }) {
  const [run, set] = useState(first);
  const [slot, setSlot] = useState("10:30");
  const title = useRef<HTMLHeadingElement>(null);
  const { index, rejected, failed } = run;
  const path = steps(p, rejected);
  const step = path[index];
  const end = step === "confirmed" || step === "cancelled";
  const staff = ["review", "refund", "processing"].includes(step);
  const paid = path.slice(0, index).includes("payment");
  const reviewed = path.slice(0, index).includes("review");
  const Role = staff ? ClipboardCheck : UserRound;
  const payment = failed
    ? "Failed · no charge"
    : step === "refund"
      ? "Refund due"
      : step === "processing"
        ? "Refund in progress"
        : paid
          ? rejected
            ? "Refunded"
            : "Paid"
          : rejected
            ? "No charge"
            : "Unpaid";
  const booking = rejected
    ? "Cancelled"
    : end
      ? "Confirmed"
      : step === "review"
        ? "Awaiting review"
        : reviewed
          ? "Accepted"
          : "Pending";
  function jump(next: Run) {
    set(next);
    title.current?.focus({ preventScroll: true });
    title.current?.closest("section")?.scrollIntoView?.({ block: "start" });
  }
  function next() {
    jump({ ...run, index: index + 1, failed: false });
  }
  function replay() {
    jump({ ...first, index: path.indexOf("review") });
  }
  const outcome = p.pay ? "no charge is made" : "no place is reserved";
  const accept =
    p.pay && !paid
      ? "The customer pays after approval."
      : "Approval confirms the request.";
  return (
    <section
      className={c.run}
      aria-label="Project journey"
      onClickCapture={(event) => {
        if (event.detail > 1 && (event.target as Element).closest("button")) {
          event.stopPropagation();
        }
      }}
    >
      <div className={c.stepInfo}>
        <div className={c.runHeader}>
          <span className={c.role} data-staff={staff}>
            <Role size={16} aria-hidden="true" />
            {staff
              ? p.reviewer.charAt(0).toUpperCase() + p.reviewer.slice(1)
              : "Customer"}
          </span>
          <span className={c.meta}>
            Step {index + 1} of {path.length}
          </span>
        </div>
        <h3 aria-live="polite" ref={title} tabIndex={-1}>
          {failed ? "Payment failed" : names[step]}
        </h3>
        <p>
          {p.item}
          {index > 0 && p.booking ? " · " + slot : ""}
        </p>
        <dl className={c.ledger} aria-live="polite" aria-atomic="true">
          <div>
            <dt>{p.booking ? "Booking" : "Order"}</dt>
            <dd>{booking}</dd>
          </div>
          {p.pay && (
            <div>
              <dt>Payment</dt>
              <dd>{payment}</dd>
            </div>
          )}
        </dl>
        <ol aria-label="Proposed sequence">
          {path.map((label, i) => (
            <li key={label} aria-current={index === i ? "step" : undefined}>
              {names[label]}
            </li>
          ))}
        </ol>
      </div>
      <div className={c.stepControls}>
        {step === "request" && (
          <>
            {p.booking && (
              <label>
                Sample time
                <select value={slot} onChange={(e) => setSlot(e.target.value)}>
                  {["09:00", "10:30", "16:00"].map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </label>
            )}
            {p.canChooseTiming && (
              <p className={c.hint}>
                {p.before
                  ? "Payment comes first. A rejected booking will need a refund."
                  : "Staff review comes first. A rejected booking won’t be charged."}
              </p>
            )}
            <Button onClick={next}>
              {p.before
                ? "Continue to payment"
                : p.review
                  ? "Send for staff review"
                  : p.pay
                    ? "Continue to payment"
                    : "Reserve time"}
              <ArrowRight />
            </Button>
          </>
        )}
        {step === "review" && (
          <>
            <p>
              {accept}{" "}
              {paid
                ? "If you reject, refund the customer."
                : "If you reject, " + outcome + "."}
            </p>
            <div className={c.actions}>
              <Button
                variant="outline"
                onClick={() =>
                  jump({ ...run, rejected: true, index: index + 1 })
                }
              >
                Reject request
              </Button>
              <Button onClick={next}>Accept request</Button>
            </div>
          </>
        )}
        {step === "payment" && (
          <>
            <p>
              {failed
                ? "No charge was made. Try again."
                : reviewed
                  ? "Staff accepted. The customer can now pay."
                  : p.before
                    ? "If staff reject this paid request, a refund will be needed."
                    : "Try checkout with a sample payment."}
            </p>
            <div className={c.actions}>
              {!failed && (
                <Button
                  variant="ghost"
                  onClick={() => jump({ ...run, failed: true })}
                >
                  Simulate failure
                </Button>
              )}
              <Button onClick={next}>
                {failed ? "Retry payment" : "Pay with demo card"}
              </Button>
            </div>
          </>
        )}
        {step === "refund" && (
          <>
            <p>Staff rejected the paid request. The customer needs a refund.</p>
            <Button onClick={next}>Start refund</Button>
          </>
        )}
        {step === "processing" && (
          <>
            <p>The customer is waiting for the money to return.</p>
            <Button onClick={next}>Complete refund</Button>
          </>
        )}
        {end && (
          <>
            <p role="status">
              {rejected
                ? paid
                  ? "Payment returned to the customer."
                  : p.pay
                    ? "Request declined. No charge or refund."
                    : "Request declined. No place reserved."
                : (p.booking ? "Booking confirmed." : "Order confirmed.") +
                  (paid ? " Payment received." : "")}
            </p>
            {p.review && (
              <Button variant="outline" onClick={replay}>
                Try the other outcome
              </Button>
            )}
          </>
        )}
        {index > 0 && (
          <div className={c.actions}>
            <Button
              variant="ghost"
              onClick={() =>
                jump(
                  failed
                    ? { ...run, failed: false }
                    : {
                        ...run,
                        index: index - 1,
                        rejected:
                          rejected && index - 1 > path.indexOf("review"),
                      },
                )
              }
            >
              <Undo2 />
              Back one step
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setSlot("10:30");
                jump(first);
              }}
            >
              Restart
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
