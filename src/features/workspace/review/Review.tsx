"use client";
import { WorkflowReplay } from "./WorkflowReplay";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogTrigger,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import type { Project } from "@/shared/contracts";
import {
  agreedBrief,
  eventText,
  vote,
  canAgree,
  type ResponseEvent,
  type Review,
} from "./model";

type LinkKeys = { id: string; owner: string; client: string; revision: number };
async function request(body: unknown, signal?: AbortSignal) {
  const res = await fetch("/api/review", {
    signal,
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error);
  return data as { record: Review } & Omit<LinkKeys, "revision">;
}
const date = (at: string) => new Date(at).toLocaleString();
function ReviewSheet({
  id,
  access,
  owner = false,
  clientUrl = "",
}: {
  id: string;
  access: string;
  owner?: boolean;
  clientUrl?: string;
}) {
  const [feedback, message] = useState("");
  const [record, set] = useState<Review>();
  const [name, identify] = useState("");
  const [busy, pending] = useState(false);
  const [error, report] = useState("");
  const [attempt, reload] = useState(0);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    // Leave time for the server's 10s database timeout and network transit.
    const timer = setTimeout(() => controller.abort(), 15000);
    request({ action: "read", id, key: access }, controller.signal)
      .then((d) => {
        if (active) {
          set(d.record);
          report("");
        }
      })
      .catch((e) => {
        if (active) {
          set(undefined);
          report(
            controller.signal.aborted
              ? "The review took too long to load. Refresh to try again."
              : e.message,
          );
        }
      })
      .finally(() => {
        clearTimeout(timer);
        if (active) pending(false);
      });
    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [id, access, attempt]);
  async function submit(event?: ResponseEvent) {
    pending(true);
    report("");
    try {
      const data = await request({
        id,
        key: access,
        ...(event
          ? { action: "respond", event, version: record?.events.length }
          : { action: "revoke" }),
      });
      set(data.record);
    } catch (e) {
      report((e as Error).message);
    } finally {
      pending(false);
    }
  }
  const refresh = (
    <Button
      variant="outline"
      size="sm"
      disabled={busy}
      onClick={() => {
        pending(true);
        reload((x) => x + 1);
      }}
    >
      Refresh review
    </Button>
  );
  if (!record)
    return error ? (
      <div role="alert">
        {error}
        {refresh}
      </div>
    ) : (
      <p role="status">Opening review…</p>
    );
  const { brief: b, events, revoked } = record;
  const locked = events.at(-1)?.kind === "agreed";
  const respond = !owner && !locked;
  const approved = b.items.filter(
    (i) => vote(record, i.id) === "approved",
  ).length;
  const disabled = busy || !name.trim();
  const preview = (
    <WorkflowReplay key={record.created} workflows={b.workflows} />
  );
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="mono blue">
          Revision {b.revision} · {date(record.created)}
        </span>
        {refresh}
      </div>
      {owner && !revoked && (
        <>
          {" "}
          <div className="flex gap-2">
            <Input
              aria-label="Client link"
              readOnly
              value={clientUrl}
              onFocus={(e) => e.target.select()}
            />
            <Button
              variant="outline"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(clientUrl);
                  message("Client link copied.");
                } catch {
                  message("Select the link to copy it manually.");
                }
              }}
            >
              Copy link
            </Button>
          </div>
          {feedback && <p role="status">{feedback}</p>}
        </>
      )}
      <h1>{b.title}</h1>
      {!owner && preview}
      <p className="whitespace-pre-wrap">{b.objective}</p>
      <div className="border-y border-[var(--border)] py-3" role="status">
        <b>
          {locked
            ? "Agreed brief"
            : revoked
              ? "Closed review"
              : "Client review"}{" "}
          · {approved} of {b.items.length} approved
        </b>
        {revoked && <p>Client access revoked.</p>}
        {locked && (
          <p>
            Signed off by {events.at(-1)?.name} · {date(events.at(-1)!.at)}
          </p>
        )}
        {(b.needsRevision || b.questions.length > 0) && (
          <p>
            Questions and unresolved scope need a revised brief before final
            approval. Answers are recorded for the freelancer to review.
          </p>
        )}
      </div>
      {locked && (
        <Button
          variant="outline"
          onClick={() => {
            const text = agreedBrief(record);
            const a = document.createElement("a");
            a.href = URL.createObjectURL(
              new Blob([text], { type: "text/plain;charset=utf-8" }),
            );
            a.download = "brief-revision-" + b.revision + ".txt";
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 1000);
          }}
        >
          Download agreed brief
        </Button>
      )}
      {respond && (
        <label className="block">
          Your name (required)
          <Input
            maxLength={80}
            value={name}
            disabled={busy}
            onChange={(e) => identify(e.target.value)}
          />
          <small>
            Both parties see this name with each response. Names are
            self-reported.
          </small>
        </label>
      )}
      {b.questions.length > 0 && <h2>Open questions</h2>}
      {b.questions.map((q) => {
        const prior = events.findLast(
          (e) => e.kind === "answer" && e.id === q.id,
        );
        return (
          <section key={q.id} className="space-y-2">
            <h3>
              {q.label} · {q.text}
            </h3>
            {prior?.kind === "answer" && (
              <p className="whitespace-pre-wrap">
                {prior.name} · {prior.text}
              </p>
            )}
            {respond && (
              <form
                key={prior?.at}
                onSubmit={(e) => {
                  e.preventDefault();
                  const text = String(
                    new FormData(e.currentTarget).get("answer"),
                  ).trim();
                  if (text)
                    void submit({ kind: "answer", text, id: q.id, name });
                }}
              >
                <Textarea
                  name="answer"
                  aria-label={q.text}
                  required
                  maxLength={2000}
                  disabled={busy}
                />
                <Button disabled={disabled} size="sm">
                  {prior ? "Update answer" : "Send answer"}
                </Button>
              </form>
            )}
          </section>
        );
      })}
      {owner && preview}
      <h2>Scope & decisions</h2>
      {b.items.map((i) => {
        const status = vote(record, i.id);
        return (
          <section
            key={i.id}
            className="border-b border-[var(--border)] pb-4 space-y-2"
          >
            <div className="flex justify-between flex-wrap gap-2 mono">
              <span>{i.label}</span>
              <b
                className={
                  status === "rejected"
                    ? "orange"
                    : status
                      ? "text-[var(--green)]"
                      : "muted"
                }
              >
                {status ?? "pending"}
              </b>
            </div>
            <h3>{i.title}</h3>
            <p className="whitespace-pre-wrap">{i.detail}</p>
            {respond && (
              <div className="flex gap-2">
                {(["approved", "rejected"] as const).map((kind) => (
                  <Button
                    key={kind}
                    size="sm"
                    variant={kind === "approved" ? "default" : "outline"}
                    disabled={disabled || status === kind}
                    onClick={() => submit({ kind, id: i.id, name })}
                  >
                    {kind === "approved" ? "Approve" : "Reject"}
                  </Button>
                ))}
              </div>
            )}
          </section>
        );
      })}
      {!!b.deliverables.length && (
        <>
          <h2>Deliverables</h2>
          <ul className="list-disc pl-5">
            {b.deliverables.map((d, i) => (
              <li key={i}>{d}</li>
            ))}
          </ul>
        </>
      )}
      {b.criteria && (
        <>
          <h2>Acceptance criteria</h2>
          <p className="whitespace-pre-wrap">{b.criteria}</p>
        </>
      )}
      {respond && canAgree(record) && (
        <div>
          <p>Final approval locks this version for both parties.</p>
          <Button
            disabled={disabled}
            onClick={() => submit({ kind: "agreed", name })}
          >
            Approve final brief
          </Button>
        </div>
      )}
      {events.length > 0 && (
        <details>
          <summary className="cursor-pointer font-semibold">
            Response history ({events.length})
          </summary>
          {events
            .slice()
            .reverse()
            .map((e, i) => (
              <div
                key={i}
                className="border-b border-[var(--border)] py-3 whitespace-pre-wrap"
              >
                <b>
                  {e.name} · {e.kind}
                </b>{" "}
                · {date(e.at)}
                <p>{eventText(b, e)}</p>
              </div>
            ))}
        </details>
      )}
      {owner && !revoked && (
        <Button
          variant="destructive"
          disabled={busy}
          onClick={() => {
            if (
              confirm(
                "Permanently disable this client link? Your copy will remain available.",
              )
            )
              void submit();
          }}
        >
          Revoke client link
        </Button>
      )}
      {error && (
        <div
          className="sticky bottom-2 bg-[var(--paper)] p-3 orange"
          role="alert"
        >
          {error} {refresh}
        </div>
      )}
    </div>
  );
}
export function ClientReview() {
  const [link, change] = useState("");
  useEffect(() => {
    function update() {
      change(location.hash.slice(1) || "invalid");
    }
    update();
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  const [id, access] = link.split(".");
  return (
    <main className="sheet mx-auto my-6 max-w-3xl w-[94%]">
      <div className="label mb-6">BriefReady / Private client review</div>
      {link ? (
        <ReviewSheet key={link} id={id} access={access} />
      ) : (
        <p role="status">Opening review…</p>
      )}
    </main>
  );
}

function Manager({ project }: { project: Project }) {
  const key = "briefready:reviews:" + project.id;
  const [links, update] = useState<LinkKeys[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) || "[]");
    } catch {
      return [];
    }
  });
  const [selected, choose] = useState(links[0]);
  const [busy, pending] = useState(false);
  const [notice, notify] = useState("");
  async function share() {
    pending(true);
    notify("");
    try {
      const { id, client, owner, record } = await request({
        action: "create",
        project: { ...project, scopeReviews: undefined },
      });
      const link = { id, client, owner, revision: record.brief.revision };
      let next = [link, ...links];
      update(next);
      choose(link);
      try {
        next = [link, ...JSON.parse(localStorage.getItem(key) || "[]")];
        localStorage.setItem(key, JSON.stringify(next));
        update(next);
      } catch {
        notify(
          "Browser storage failed. Revoke this link before closing or you may lose management access.",
        );
      }
    } catch (e) {
      notify((e as Error).message);
    } finally {
      pending(false);
    }
  }
  const url = selected
    ? location.origin + "/review#" + selected.id + "." + selected.client
    : "";
  return (
    <div className="space-y-4 mt-4">
      <p>
        Anyone with a link can read and respond. Share privately. Each link
        keeps a separate snapshot. Save edits first and revoke outdated links.
        Keep this browser’s data to manage them.
      </p>
      <Button disabled={busy} onClick={share}>
        {busy
          ? "Sharing…"
          : "Create private link · revision " + project.revision}
      </Button>
      {notice && <p role="status">{notice}</p>}
      {selected && (
        <>
          <label className="block">
            Shared versions
            <select
              className="field"
              value={selected.id}
              onChange={(e) => {
                choose(links.find((l) => l.id === e.target.value)!);
                notify("");
              }}
            >
              {links.map((l, i) => (
                <option key={l.id} value={l.id}>
                  Share {links.length - i} · Revision {l.revision}
                </option>
              ))}
            </select>
          </label>
          <ReviewSheet
            key={selected.id}
            id={selected.id}
            access={selected.owner}
            clientUrl={url}
            owner
          />
        </>
      )}
    </div>
  );
}
export function ShareReview({ project }: { project: Project }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">Share brief</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>Client review</DialogTitle>
        <DialogDescription>
          Share saved scope, deliverables, acceptance criteria and questions.
          The server validates the project. Clients see the shared brief without
          the source panel or editing history.
        </DialogDescription>
        <Manager project={project} />
      </DialogContent>
    </Dialog>
  );
}
