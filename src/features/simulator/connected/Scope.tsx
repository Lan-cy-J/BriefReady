import { Button } from "@/components/ui/button";
import { Check, CircleHelp, ListChecks, Link2 } from "lucide-react";
import { scenarios, type Journey } from "./journey";
import c from "./connected.module.css";

export function Scope({
  journey: s,
  saved,
  save,
}: {
  journey: Journey;
  saved?: Journey;
  save: () => void;
}) {
  const config = scenarios[s.scenario];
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
    ...(member
      ? ["Role-based access controls"]
      : [
          "Payment status and retry",
          before
            ? "Refund processing and tracking"
            : "Payment deadline and release of held capacity",
        ]),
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
              ["Accepted", "Keep payment", "Collect payment"],
              ["Rejected", "Cancel and refund", "Cancel without charge"],
              [
                "Payment fails",
                "Pause before review",
                "Hold until retry or expiry",
              ],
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
        {config.dependency} · {config.staff} decision ·{" "}
        {member
          ? "Account permissions"
          : before
            ? "Payment gateway and refund support"
            : "Payment gateway and expiry rules"}
      </p>
      <div className={c.save}>
        <div role="status">
          {active
            ? "Demo choice saved for this session."
            : saved
              ? "Previous demo choice · " +
                scenarios[saved.scenario].name +
                " (" +
                (saved.timing === "none"
                  ? "Admin review"
                  : "Pay " + saved.timing + " approval") +
                ")"
              : "This choice lasts until you exit the connected demo."}
        </div>
        <Button disabled={active} onClick={save}>
          <Check />
          {active ? "Choice saved" : "Save demo choice"}
        </Button>
      </div>
    </div>
  );
}
