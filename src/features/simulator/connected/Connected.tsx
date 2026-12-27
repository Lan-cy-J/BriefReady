import { useState, useRef, useLayoutEffect } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  RotateCcw,
  UserRound,
  ClipboardCheck,
  GitBranch,
  Clock3,
  CircleCheck,
  CreditCard,
  Undo2,
  ShieldCheck,
  CakeSlice,
  IdCard,
  Sunrise,
} from "lucide-react";
import { DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  move,
  path,
  scenarios,
  start,
  status,
  type Role,
  type Scenario,
  type Journey,
} from "./journey";
import { Scope } from "./Scope";
import c from "./connected.module.css";

export function Connected({
  initial,
  exit,
}: {
  initial: Scenario;
  exit: () => void;
}) {
  const [history, setHistory] = useState(() => [start(initial)]);
  const s = history[history.length - 1],
    config = scenarios[s.scenario];
  const [review, setReview] = useState(false);
  const [saved, setSaved] = useState<Journey>();
  const panel = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const { labels, index } = path(s);
  const {
    payment,
    refund,
    result,
    review: approval,
    declined,
    accepted,
  } = status(s);
  const member = s.scenario === "member",
    staff = s.role === "staff";

  const opposite = staff ? config.customer : config.staff;
  const pay = s.stage === "pay" || s.stage === "failed";
  const finished =
    s.stage === "confirmed" ||
    s.stage === "refunded" ||
    (declined && s.timing !== "before");
  const waiting =
    (!staff && s.stage === "review") ||
    (!staff && declined && !finished) ||
    (staff && (pay || s.stage === "choose"));
  const title = pay
    ? s.stage === "failed"
      ? "Payment failed"
      : accepted
        ? "Approved · Payment due"
        : "Complete payment"
    : s.stage === "choose"
      ? staff
        ? "No request yet"
        : member
          ? "Choose your access"
          : "Choose a time"
      : s.stage === "review"
        ? staff
          ? config.check
          : "Waiting for " + config.staff.toLowerCase()
        : s.stage === "confirmed"
          ? config.success
          : s.stage === "refunded"
            ? "Refund completed"
            : s.stage === "refunding"
              ? "Refund processing"
              : member
                ? "Application declined"
                : config.subject + " cancelled";
  function otherOutcome() {
    if (member)
      return s.stage === "confirmed"
        ? "Rejecting this application would keep access locked."
        : "Approval would let Alex sign in with the selected access level.";
    if (s.stage === "confirmed")
      return s.timing === "before"
        ? "Rejecting after payment would require a refund."
        : "Rejecting before payment would cancel the request without a charge.";
    return s.timing === "before"
      ? "Approval would confirm the request and keep the payment."
      : "Approval would prompt Alex to pay before confirmation.";
  }
  const Icon = member ? IdCard : s.scenario === "bakery" ? CakeSlice : Sunrise;
  const details =
    s.stage === "choose"
      ? staff
        ? "The request will appear here when it is ready for review."
        : ""
      : s.stage === "review"
        ? staff
          ? "Review Alex’s request. Try either outcome to see what changes."
          : "Alex’s request is in the queue. Switch roles to make the decision."
        : pay
          ? s.stage === "failed"
            ? "No charge was made. Retry to continue."
            : accepted
              ? "The request was accepted. Payment is needed to confirm."
              : "Payment comes first. A rejection will require a refund."
          : s.stage === "confirmed"
            ? member
              ? "Alex can now sign in with the approved access level."
              : "Payment retained. Alex’s " +
                config.subject.toLowerCase() +
                " is confirmed."
            : s.stage === "refunded"
              ? "The payment has been returned to Alex’s demo card."
              : s.stage === "refunding"
                ? "The refund was initiated. The money has not returned yet."
                : member
                  ? "Access stays locked."
                  : s.timing === "before"
                    ? "Payment was collected. Staff must issue a refund."
                    : "No money was collected. No refund is needed.";
  function edit(patch: Partial<Journey>) {
    setHistory([...history.slice(0, -1), { ...s, ...patch }]);
  }
  function run(event: Parameters<typeof move>[1]) {
    const next = move(s, event);
    if (next !== s) setHistory([...history, next]);
  }
  function switchRole(role: Role) {
    edit({ role });
  }
  function restart() {
    setHistory([start(s.scenario, s.timing)]);
  }
  function retryOutcome() {
    const i = history.findIndex((h) => h.stage === "review");
    if (i >= 0)
      setHistory([...history.slice(0, i), { ...history[i], role: "staff" }]);
  }
  useLayoutEffect(() => {
    if (panel.current) panel.current.scrollTop = 0;
    heading.current?.focus({ preventScroll: true });
  }, [review, s.scenario, s.stage]);
  const stateRows = member
    ? [
        [config.subject, approval],
        ["Access", accepted ? "Granted" : "Locked"],
      ]
    : [
        [config.subject, result],
        ["Payment", payment],
        [config.staff, approval],
        ["Refund", refund],
      ];
  return (
    <div className={c.root}>
      <header>
        <div className={c.kicker}>
          <GitBranch size={16} />
          Connected demo
        </div>
        <DialogTitle tabIndex={-1} ref={heading}>
          {review ? "What would we need to build?" : config.name}
        </DialogTitle>
        <DialogDescription>
          {review
            ? "Illustrative scope only. Your brief and readiness stay unchanged."
            : "Try both sides of one request. All actions stay in this demo."}
        </DialogDescription>
      </header>
      <div className={c.panel} ref={panel}>
        {review ? (
          <Scope journey={s} saved={saved} save={() => setSaved(s)} />
        ) : (
          <>
            <div className={c.tools}>
              <label>
                Scenario
                <select
                  value={s.scenario}
                  onChange={(e) =>
                    setHistory([start(e.target.value as Scenario)])
                  }
                >
                  {(Object.keys(scenarios) as Scenario[]).map((id) => (
                    <option key={id} value={id}>
                      {scenarios[id].name}
                    </option>
                  ))}
                </select>
              </label>
              {!member && (
                <label>
                  Payment timing
                  <select
                    value={s.timing}
                    onChange={(e) =>
                      setHistory([
                        start(
                          s.scenario,
                          e.target.value === "before" ? "before" : "after",
                        ),
                      ])
                    }
                  >
                    <option value="before">Pay before approval</option>
                    <option value="after">Pay after approval</option>
                  </select>
                </label>
              )}
              <Button variant="ghost" onClick={restart}>
                <RotateCcw />
                Restart
              </Button>
            </div>
            <ol className={c.track} aria-label="Journey progress">
              {labels.map((label, i) => (
                <li
                  key={label}
                  aria-current={i === index ? "step" : undefined}
                  data-done={i < index}
                >
                  <span>{i < index ? <Check size={14} /> : i + 1}</span>
                  {label}
                </li>
              ))}
            </ol>
            <div className={c.grid}>
              <div className={c.scene}>
                <div role="group" aria-label="View as" className={c.roles}>
                  <Button
                    aria-pressed={!staff}
                    variant="ghost"
                    onClick={() => switchRole("customer")}
                  >
                    <UserRound />
                    {config.customer}
                  </Button>
                  <Button
                    aria-pressed={staff}
                    variant="ghost"
                    onClick={() => switchRole("staff")}
                  >
                    <ClipboardCheck />
                    {config.staff}
                  </Button>
                </div>
                <div className={c.content}>
                  <div className={c.ticket}>
                    <span>
                      <Icon size={28} />
                    </span>
                    <div>
                      <b>{config.item}</b>
                      <small>
                        {config.detail}
                        {s.stage !== "choose" && " · " + s.choice}
                      </small>
                    </div>
                  </div>
                  <h3 aria-live="polite">{title}</h3>
                  {details && <p>{details}</p>}
                  {declined && (
                    <p>
                      <b>Reason</b> · {s.reason}
                    </p>
                  )}
                  {waiting ? (
                    <Button
                      className={c.wide}
                      onClick={() => switchRole(staff ? "customer" : "staff")}
                    >
                      Switch to {opposite}
                      <ArrowRight />
                    </Button>
                  ) : finished ? (
                    <div className={c.actions}>
                      {staff && (
                        <Button
                          variant="outline"
                          onClick={() => switchRole("customer")}
                        >
                          View as {config.customer}
                        </Button>
                      )}
                      <Button onClick={retryOutcome}>
                        Try the other outcome
                        <GitBranch />
                      </Button>
                    </div>
                  ) : s.stage === "choose" ? (
                    <>
                      <fieldset>
                        <legend>{config.choice}</legend>
                        <div className={c.actions}>
                          {config.options.map((choice) => (
                            <Button
                              key={choice}
                              variant="outline"
                              aria-pressed={s.choice === choice}
                              onClick={() => edit({ choice })}
                            >
                              {s.choice === choice && <Check />}
                              {choice}
                            </Button>
                          ))}
                        </div>
                      </fieldset>
                      <Button className={c.wide} onClick={() => run("request")}>
                        {s.timing === "before"
                          ? "Continue to payment"
                          : config.request}
                        <ArrowRight />
                      </Button>
                    </>
                  ) : pay ? (
                    <div className={c.actions}>
                      <Button
                        variant="outline"
                        onClick={() => run("fail")}
                        disabled={s.stage === "failed"}
                      >
                        Simulate failure
                      </Button>
                      <Button onClick={() => run("paid")}>
                        <CreditCard />
                        {s.stage === "failed"
                          ? "Retry payment"
                          : "Pay with demo card"}
                      </Button>
                    </div>
                  ) : s.stage === "review" ? (
                    <>
                      <label>
                        Reason if rejected
                        <select
                          value={s.reason}
                          onChange={(e) => edit({ reason: e.target.value })}
                        >
                          {config.reasons.map((r) => (
                            <option key={r}>{r}</option>
                          ))}
                        </select>
                      </label>
                      <div className={c.actions}>
                        <Button
                          variant="outline"
                          className={c.reject}
                          onClick={() => run("reject")}
                        >
                          Reject request
                        </Button>
                        <Button onClick={() => run("accept")}>
                          <Check />
                          Accept request
                        </Button>
                      </div>
                    </>
                  ) : (
                    <Button
                      className={c.wide}
                      onClick={() =>
                        run(s.stage === "rejected" ? "refund" : "complete")
                      }
                    >
                      <Undo2 />
                      {s.stage === "rejected"
                        ? "Start refund"
                        : "Complete refund"}
                    </Button>
                  )}
                </div>
              </div>
              <aside className={c.summary}>
                <h3>Request status</h3>
                <dl aria-live="polite">
                  {stateRows.map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd
                        data-good={[
                          "Confirmed",
                          "Accepted",
                          "Paid",
                          "Completed",
                          "Granted",
                          "Returned",
                        ].includes(value)}
                        data-warn={[
                          "Rejected",
                          "Failed",
                          "Required",
                          "Cancelled",
                          "Processing",
                          "Pending",
                        ].includes(value)}
                      >
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>
                <div className={c.insight}>
                  {finished ? (
                    <CircleCheck />
                  ) : waiting ? (
                    <Clock3 />
                  ) : (
                    <ShieldCheck />
                  )}
                  <div>
                    <b>{finished ? "What if?" : "Decision to clarify"}</b>
                    <p>
                      {finished
                        ? otherOutcome()
                        : member
                          ? "Who can grant access, and what happens after rejection?"
                          : s.timing === "before"
                            ? "If the request is rejected, who starts the refund?"
                            : "How long should staff hold the spot while waiting for payment?"}
                    </p>
                  </div>
                </div>
                {history.length > 1 && (
                  <Button
                    variant="ghost"
                    onClick={() => setHistory(history.slice(0, -1))}
                  >
                    <ArrowLeft />
                    Undo last step
                  </Button>
                )}
              </aside>
            </div>
          </>
        )}
      </div>
      <footer>
        <Button
          variant="ghost"
          onClick={() => (review ? setReview(false) : exit())}
        >
          <ArrowLeft />
          {review ? "Back to demo" : "Single workflow"}
        </Button>
        {!review && (
          <Button variant="outline" onClick={() => setReview(true)}>
            Review demo scope
            <ArrowRight />
          </Button>
        )}
        {review && (
          <span className={c.caption}>Demo only · No project changes</span>
        )}
      </footer>
    </div>
  );
}
