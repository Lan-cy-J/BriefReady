import { useEffect, useState } from "react";
import { ChevronDown, MessageSquareText, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Picked } from "./projectPlan";
import {
  feedbackFor,
  readFeedback,
  versions,
  type Feedback,
} from "./reviewFeedback";
import c from "./project.module.css";

type Props = { projectId: string; revision: number; picks: Picked[] };
const date = (at: string) => new Date(at).toLocaleString();

function Responses({
  data,
  revision,
  picks,
}: {
  data: Feedback;
  revision: number;
  picks: Picked[];
}) {
  const last = data.events.at(-1);
  return (
    <>
      {data.revoked ? (
        <p className={c.warning}>
          Link revoked. Responses below are historical.
        </p>
      ) : data.brief.revision !== revision ? (
        <p className={c.warning}>
          Earlier snapshot. These responses do not apply to revision {revision}.
        </p>
      ) : last?.kind === "agreed" ? (
        <p>
          Final brief agreed by {last.name} · {date(last.at)}
        </p>
      ) : null}
      {picks.map((pick) => {
        const { target, matches, vote, answers } = feedbackFor(
          data,
          revision,
          pick,
        );
        return (
          <section key={pick.option.id} className={c.reply}>
            <b>{pick.flow.requirement.title}</b>
            {target && <p>Shared · {target.detail}</p>}
            {matches ? (
              <p role="status">
                {vote
                  ? (vote.kind === "approved"
                      ? "Client approved"
                      : "Client rejected") +
                    " · " +
                    vote.name +
                    " · " +
                    date(vote.at)
                  : "Awaiting client decision"}
              </p>
            ) : (
              <>
                <p>This share does not confirm the previewed option.</p>
                {vote && (
                  <p>
                    Shared item {vote.kind} · {vote.name} · {date(vote.at)}
                  </p>
                )}
              </>
            )}
            {answers.map((answer, i) => (
              <blockquote key={i}>
                <b>{answer.question}</b>
                <p>{answer.text}</p>
                <small>
                  {answer.name} · {date(answer.at)}
                </small>
              </blockquote>
            ))}
          </section>
        );
      })}
      <p className={c.hint}>
        Names are self-reported. Review answers in the workspace. Responses
        never update your draft automatically.
      </p>
    </>
  );
}
function Panel({ projectId, revision, picks }: Props) {
  const [shares, setShares] = useState(() => versions(projectId));
  const [selected, select] = useState(shares?.[0]?.id);
  const [attempt, retry] = useState(0);
  const [result, setResult] = useState<Feedback | "error">();
  function refresh(id?: string) {
    const next = versions(projectId);
    setShares(next);
    select(next?.find((x) => x.id === id)?.id ?? next?.[0]?.id);
    setResult(undefined);
    retry((n) => n + 1);
  }
  useEffect(() => {
    if (!selected) return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    let active = true;
    readFeedback(projectId, selected, controller.signal)
      .then(
        (data) => {
          if (active) setResult(data);
        },
        () => {
          if (active) setResult("error");
        },
      )
      .finally(() => clearTimeout(timer));
    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [projectId, selected, attempt]);
  const loading = !!selected && !result;
  return (
    <div className={c.responses}>
      {selected && shares && (
        <label>
          Shared version
          <select value={selected} onChange={(e) => refresh(e.target.value)}>
            {shares.map((x) => (
              <option key={x.id} value={x.id}>
                Share {x.number} · Revision {x.revision}
              </option>
            ))}
          </select>
        </label>
      )}
      {shares === null ? (
        <p role="alert">
          Cannot read saved links. Check Share brief in the browser that created
          them.
        </p>
      ) : !selected ? (
        <p>
          No saved review links in this browser. Close the simulator and use
          Share brief to send the saved version. Preview choices stay private.
        </p>
      ) : loading ? (
        <p role="status">Checking client responses…</p>
      ) : result === "error" ? (
        <p role="alert">
          Could not load this review. Check the link in Share brief or retry.
        </p>
      ) : (
        result && <Responses data={result} revision={revision} picks={picks} />
      )}
      <Button
        variant="ghost"
        disabled={loading}
        onClick={() => refresh(selected)}
      >
        <RefreshCw />
        Refresh feedback
      </Button>
    </div>
  );
}
export function ClientFeedback(props: Props) {
  const [open, toggle] = useState(false);
  return (
    <section className={c.feedback}>
      <Button
        variant="ghost"
        aria-expanded={open}
        onClick={() => toggle(!open)}
      >
        <MessageSquareText />
        Client feedback
        <ChevronDown />
      </Button>
      {open && <Panel key={props.projectId} {...props} />}
    </section>
  );
}
