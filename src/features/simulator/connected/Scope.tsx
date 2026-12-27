import { useRef } from "react";
import { checkRule, policies } from "./policies";
import { Button } from "@/components/ui/button";
import { Check, CircleHelp, ListChecks, Link2 } from "lucide-react";
import { scenarios, type Journey } from "./journey";
import c from "./connected.module.css";

export function Scope({
  journey: s,
  rule,
  setRule,
  saved,
  save,
  changeTiming,
}: {
  journey: Journey;
  rule: string;
  setRule: (rule: string) => void;
  saved?: Journey;
  save: () => void;
  changeTiming: () => void;
}) {
  const constraint = useRef<HTMLInputElement>(null);
  const config = scenarios[s.scenario];
  const policy = policies[s.timing];

  const conflict = checkRule(s.timing, rule);
  const active = saved?.scenario === s.scenario && saved.timing === s.timing;
  const before = s.timing === "before",
    member = s.timing === "none";
  const plan = member
    ? "Admin approval before access"
    : before
      ? "Pay before approval"
      : "Pay after approval";
  const outputs = [
    config.queue,
    "Decision history and customer status",
    ...(!member ? ["Payment status and retry"] : []),
    policy.output,
  ];
  const questions = member
    ? [
        "Who can approve an application?",
        "Can an applicant try again after rejection?",
      ]
    : before
      ? [
          "Who issues a refund after rejection?",
          "How should a failed refund be escalated?",
        ]
      : [
          "When should an unpaid reservation expire?",
          "Who is notified when payment fails?",
        ];
  return (
    <div className={c.scope}>
      <h3>
        {config.name} · {plan}
      </h3>
      <p>
        {member
          ? "Keep access locked until an admin approves the application."
          : before
            ? "Collect payment first. A rejection must cancel the request and return the payment."
            : "Only collect payment after acceptance. Hold availability until payment succeeds or expires."}
      </p>
      {!member && (
        <table>
          <caption>Payment policies</caption>
          <thead>
            <tr>
              <th>When</th>
              <th data-active={before}>Pay before {before && "✓"}</th>
              <th data-active={!before}>Pay after {!before && "✓"}</th>
            </tr>
          </thead>
          <tbody>
            {[
              ["Accepted", policies.before.approve, policies.after.approve],
              ["Rejected", policies.before.reject, policies.after.reject],
              ["Payment fails", policies.before.fail, policies.after.fail],
            ].map(([label, a, b]) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                <td data-active={before}>{a}</td>
                <td data-active={!before}>{b}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <section className={c.rule} data-conflict={!!conflict}>
        <h4>
          <CircleHelp />
          Test a client constraint
        </h4>
        <label>
          <input
            ref={constraint}
            type="checkbox"
            checked={!!rule}
            onChange={(e) => setRule(e.target.checked ? policy.rule : "")}
          />
          {policy.rule}
        </label>
        {conflict ? (
          <>
            <p role="alert">
              <strong>Conflicting rules. </strong>
              {conflict}
            </p>
            <div className={c.actions}>
              <Button
                variant="outline"
                onClick={() => {
                  setRule("");
                  constraint.current?.focus();
                }}
              >
                Remove constraint
              </Button>
              {!member && (
                <Button onClick={changeTiming}>
                  Restart with payment {before ? "after" : "before"} approval
                </Button>
              )}
            </div>
          </>
        ) : (
          <p>
            Check this box to see whether the proposed workflow still works.
          </p>
        )}
      </section>
      <div className={c.details}>
        <section>
          <h4>
            <ListChecks />
            Proposed deliverables
          </h4>
          <ul>
            {outputs.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
        <section>
          <h4>
            <CircleHelp />
            Open questions
          </h4>
          <ul>
            {questions.map((q) => (
              <li key={q}>{q}</li>
            ))}
          </ul>
        </section>
      </div>
      <h4>
        <Link2 />
        Dependencies
      </h4>
      <p>
        {config.dependency} · {config.staff} decision · {policy.dependency}
      </p>
      <div className={c.save}>
        <div role="status">
          {conflict
            ? "Resolve the conflict before saving this example."
            : active
              ? "Choice saved until you leave the demo."
              : saved
                ? "Previous demo choice · " +
                  scenarios[saved.scenario].name +
                  " (" +
                  (saved.timing === "none"
                    ? "Admin review"
                    : "Pay " + saved.timing + " approval") +
                  ")"
                : "This choice clears when you exit or refresh."}
        </div>
        {conflict ? (
          <Button variant="outline" onClick={() => constraint.current?.focus()}>
            Review conflict
          </Button>
        ) : (
          <Button disabled={active} onClick={save}>
            <Check />
            {active ? "Choice saved" : "Save demo choice"}
          </Button>
        )}
      </div>
    </div>
  );
}
