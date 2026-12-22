import { useState, type ReactNode } from "react";
import {
  Check,
  ArrowRight,
  Package,
  CalendarDays,
  CreditCard,
  CheckCircle,
  Mail,
  Clock,
  RotateCcw,
  ArrowLeft,
  LockKeyhole,
  FileText,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { Alternative, Screen } from "@/shared/contracts";
import { validPath } from "../workflows/validate";
import styles from "./preview.module.css";

type Props = { alternative: Alternative; context: string };
const initial = {
  quantity: 1,
  day: "Mon 12",
  time: "09:00",
  address: "14 Garden Road",
  order: "One item for pickup",
  payment: "Demo card •• 4242",
  account: "Alex (demo)",
  copy: "Welcome to our new collection",
  delivery: "Pickup",
};
export function Prototype(props: Props) {
  if (!validPath(props.alternative))
    return (
      <p role="alert">This preview is unavailable. Choose another workflow.</p>
    );
  return (
    <Journey
      key={JSON.stringify([
        props.context,
        props.alternative.id,
        props.alternative.screens,
      ])}
      {...props}
    />
  );
}

function Journey({ alternative, context }: Props) {
  const [history, visit] = useState([0]);
  const defaults = {
    ...initial,
    order: alternative.screens.some(
      (s) =>
        s.componentType === "product_listing" ||
        s.componentType === "product_details",
    )
      ? initial.order
      : "Could you share more details?",
  };
  const [data, set] = useState(defaults);
  const steps = alternative.screens;
  const index = history[history.length - 1],
    step = steps[index];
  const next = step.props.nextId
    ? steps.findIndex((s) => s.id === step.props.nextId)
    : index + 1;
  const last = next === steps.length;
  function reset() {
    visit([0]);
    set(defaults);
  }
  function choices(
    key: "day" | "time" | "delivery" | "payment" | "account",
    title: string,
    values: string[],
  ) {
    return (
      <fieldset>
        <legend>{title}</legend>
        <div className={styles.choices}>
          {values.map((value) => (
            <Button
              key={value}
              size="sm"
              variant="outline"
              aria-pressed={data[key] === value}
              onClick={() => set({ ...data, [key]: value })}
            >
              {data[key] === value && <Check aria-hidden="true" />}
              {value}
            </Button>
          ))}
        </div>
      </fieldset>
    );
  }
  const seen = history.map((i) => steps[i]);
  const has = (...types: Screen["componentType"][]) =>
    seen.some((s) => types.includes(s.componentType));
  function detail(key: string) {
    return (
      seen.findLast((s) => Object.hasOwn(s.props, key))?.props[key] ?? context
    );
  }
  const item = detail("item"),
    session = detail("session");
  const dates = () =>
    choices("day", "Choose a day", ["Mon 12", "Tue 13", "Wed 14"]);
  const times = () =>
    choices("time", "Choose a time", ["09:00", "11:30", "16:00"]);
  const schedule = (
    <>
      <div className={styles.line}>
        <CalendarDays />
        {session}
      </div>
      {dates()}
      {!steps
        .slice(index + 1)
        .some((s) => s.componentType === "time_slot_picker") && times()}
    </>
  );
  const product = (
    <>
      <div className={styles.line}>
        <Package />
        {item}
      </div>
      <div className={styles.line}>
        Quantity
        <Button
          aria-label="Decrease quantity"
          variant="outline"
          size="sm"
          disabled={data.quantity === 1}
          onClick={() => set({ ...data, quantity: data.quantity - 1 })}
        >
          −
        </Button>
        <output>{data.quantity}</output>
        <Button
          aria-label="Increase quantity"
          variant="outline"
          size="sm"
          disabled={data.quantity >= 9}
          onClick={() => set({ ...data, quantity: data.quantity + 1 })}
        >
          +
        </Button>
      </div>
    </>
  );
  const summary = (
    <div className={styles.note}>
      {has("calendar", "booking_form", "time_slot_picker") ? (
        <>
          {session} · {data.day} · {data.time}
        </>
      ) : has("product_listing", "product_details", "shopping_cart") ? (
        <>
          {data.quantity} × {item}
        </>
      ) : (
        context
      )}
      {has("contact_form") && <div>{data.order}</div>}
      {has("checkout_form") && (
        <div>{data.delivery === "Delivery" ? data.address : "Pickup"}</div>
      )}
      {has("login_form", "signup_form") && <div>{data.account}</div>}
      {has("content_editor") && <div>{data.copy}</div>}
    </div>
  );
  const identity = (
    <>
      <div className={styles.line}>
        <LockKeyhole />
        Simulated account only
      </div>
      {choices("account", "Sample profile", ["Alex (demo)", "Sam (demo)"])}
    </>
  );
  const render: Record<Screen["componentType"], () => ReactNode> = {
    product_listing: () => product,
    product_details: () => product,
    shopping_cart: () => product,
    checkout_form: () => (
      <>
        {choices("delivery", "Fulfilment", ["Pickup", "Delivery"])}
        {data.delivery === "Delivery" && (
          <label>
            Sample address
            <Input
              maxLength={120}
              value={data.address}
              onChange={(e) => set({ ...data, address: e.target.value })}
            />
          </label>
        )}
      </>
    ),
    payment_screen: () => (
      <>
        {summary}
        {choices("payment", "Payment method", [
          "Demo card •• 4242",
          "Demo wallet",
        ])}
        <div className={styles.line}>
          <CreditCard />
          No money will be charged.
        </div>
      </>
    ),
    calendar: () => schedule,
    time_slot_picker: () => (
      <>
        {summary}
        {times()}
      </>
    ),
    booking_form: () => (
      <>
        {schedule}
        <div>Member · Alex (demo)</div>
      </>
    ),
    approval_pending: () => (
      <>
        {summary}
        <div className={styles.line}>
          <Clock />
          {last && has("booking_form", "calendar")
            ? "Your place is only confirmed once the trainer accepts."
            : "Waiting for " + (step.props.reviewer ?? "staff") + " approval."}
        </div>
      </>
    ),
    confirmation: () => (
      <>
        <div className={styles.line}>
          <CheckCircle />
          {has("booking_form", "calendar")
            ? "Your place is confirmed in this demo."
            : "Demo complete"}
        </div>
        {summary}
        {has("payment_screen") && <div>{data.payment}</div>}
      </>
    ),
    contact_form: () => (
      <>
        <label>
          {step.props.prompt ??
            (has("product_listing", "product_details")
              ? "Order notes"
              : "Sample enquiry")}
          <Textarea
            maxLength={240}
            value={data.order}
            onChange={(e) => set({ ...data, order: e.target.value })}
          />
        </label>
      </>
    ),
    message_preview: () => (
      <>
        <div className={styles.line}>
          <Mail />
          {step.props.message ?? "Message preview"}
        </div>
        {summary}
      </>
    ),
    login_form: () => identity,
    signup_form: () => identity,
    admin_dashboard: () => (
      <>
        <div className={styles.line}>
          <FileText />
          {detail("page")}
        </div>
        Draft · {data.copy}
      </>
    ),
    content_editor: () => (
      <label>
        {detail("page")} · Draft
        <Textarea
          maxLength={300}
          value={data.copy}
          onChange={(e) => set({ ...data, copy: e.target.value })}
        />
      </label>
    ),
  };
  return (
    <section className={styles.stage} aria-label="Workflow preview">
      <div className={styles.bar}>
        <span className="label blue">
          Demo · Step {index + 1} of {steps.length}
        </span>
        {!last && (
          <Button variant="ghost" size="sm" onClick={reset}>
            <RotateCcw />
            Reset
          </Button>
        )}
      </div>
      <progress
        value={index + 1}
        max={steps.length}
        aria-label="Preview progress"
      />
      <h2 aria-live="polite">{step.title}</h2>
      <div className={styles.body}>{render[step.componentType]()}</div>
      <div className={styles.bar}>
        <Button
          variant="ghost"
          disabled={history.length === 1}
          onClick={() => visit(history.slice(0, -1))}
        >
          <ArrowLeft />
          Back
        </Button>
        <Button
          variant="default"
          onClick={() => (last ? reset() : visit([...history, next]))}
        >
          {step.availableActions[0]}
          {last ? <RotateCcw /> : <ArrowRight />}
        </Button>
      </div>
    </section>
  );
}
