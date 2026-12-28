import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogTrigger,
  DialogTitle,
  DialogDescription,
  DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useProjectStore } from "@/shared/store";
import type { Project } from "@/shared/contracts";
import {
  kind,
  message,
  rows,
  type ChangeSet,
  type Change,
} from "@/shared/contracts/scopeChange";
import { revise, type Agreement } from "@/shared/domain/scopeChanges";
import { includedDeliverables } from "@/shared/domain/scope";
import { snapshot } from "../review/model";
type Base = Agreement & { name: string };
function links(id: string): { id: string; owner: string }[] {
  return JSON.parse(localStorage.getItem("briefready:reviews:" + id) || "[]");
}
async function baseline(project: string, id: string, text?: string) {
  const key = links(project).find((l) => l.id === id)?.owner;
  if (!key) throw Error("Owner access unavailable.");
  const res = await fetch("/api/review", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "baseline", id, key, message: text }),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error);
  return { ...data, id } as Base & { changes: Change[]; revision: number };
}
function impact(p: Project, s: ChangeSet, a: Base) {
  try {
    const t = revise(p, s, a);
    return (
      <div className="rounded-lg bg-white border p-3 space-y-1">
        <b>
          Readiness {t.current.score}% → {t.projected.score}% · Critical
          blockers {t.current.criticalBlockers.length} →{" "}
          {t.projected.criticalBlockers.length}
        </b>
        {Object.entries({
          "Updated deliverables": t.renamed,
          "Added deliverables": t.addedDeliverables.map((x) => x.title),
          "Removed deliverables": t.removedDeliverables.map((x) => x.title),
          Dependencies: t.dependencies,
          Activated: t.newlyApplicableRequirements.map((x) => x.title),
          Deactivated: t.off.map((x) => x.title),
          "New questions": t.newlyApplicableQuestions.map((x) => x.question),
          Risks: [...t.workflowRisks, ...t.newRisks.map((x) => x.title)],
        }).map(([k, v]) =>
          v.length ? (
            <p key={k}>
              <b>{k}</b> · {v.join(" · ")}
            </p>
          ) : null,
        )}
      </div>
    );
  } catch (e) {
    return (
      <p role="alert" className="orange">
        {(e as Error).message}
      </p>
    );
  }
}
export function ScopeChangeReview({ project: p }: { project: Project }) {
  const save = useProjectStore((x) => x.saveScope);
  const [bases, setBases] = useState<Base[]>([]),
    [id, select] = useState(""),
    [text, write] = useState(""),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [status, note] = useState(""),
    [confirm, check] = useState(false);
  const history = p.scopeReviews ?? [],
    a = bases.find((x) => x.id === id);
  const s = history.findLast(
    (x) =>
      !x.finished &&
      x.share === id &&
      x.revision === p.revision &&
      x.message === text,
  );
  const accepted = s?.changes.filter((c) => c.choice === "accepted") ?? [];
  async function run(fn: () => Promise<void>) {
    wait(true);
    fail("");
    note("");
    try {
      await fn();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  function load() {
    void run(async () => {
      const list = links(p.id);
      const results = await Promise.allSettled(
        list.map((l) => baseline(p.id, l.id)),
      );
      const valid = results.flatMap((r) =>
        r.status === "fulfilled" ? [r.value] : [],
      );
      setBases(valid);
      if (results.length > valid.length)
        fail(
          "Some shares are pending, revoked or unavailable. Refresh to retry.",
        );
      if (valid.length === 1 && !id) {
        select(valid[0].id);
        if (!text)
          write(
            history.findLast(
              (x) =>
                !x.finished &&
                x.share === valid[0].id &&
                x.revision === p.revision,
            )?.message ?? "",
          );
      }
    });
  }
  function analyse() {
    if (a)
      void run(async () => {
        const data = await baseline(p.id, id, text);
        if (data.at !== a.at || data.revision !== a.brief.revision)
          throw Error("Refresh agreements first.");
        check(false);
        save({
          id: crypto.randomUUID(),
          share: id,
          projectId: p.id,
          revision: p.revision,
          baseline: a.brief.revision,
          agreed: a.at,
          message: text,
          created: new Date().toISOString(),
          changes: data.changes,
        });
      });
  }
  function apply() {
    if (s && a)
      void run(async () => {
        const fresh = await baseline(p.id, id);
        if (JSON.stringify(fresh.brief) !== JSON.stringify(a.brief))
          throw Error("Agreement changed. Refresh and retry.");
        save(s, fresh);
        note(
          accepted.length
            ? "These changes have been applied to a revised draft. Client approval is still required. Close and choose Share brief."
            : "Review saved. Scope unchanged.",
        );
        write("");
        check(false);
      });
  }
  const current = rows(snapshot(p));
  return (
    <Dialog
      onOpenChange={(open) => {
        if (open) load();
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">Analyse scope change</Button>
      </DialogTrigger>
      <DialogContent className="!w-[94vw] !max-w-3xl">
        <DialogTitle>Analyse scope change</DialogTitle>
        <DialogDescription>
          Compare a new message with a signed-off brief. Only selected changes
          enter your draft.
        </DialogDescription>
        <fieldset
          disabled={busy}
          className="mt-4 min-w-0 space-y-4 text-sm wrap-anywhere"
        >
          <div className="flex flex-wrap gap-2 items-center">
            <b>Agreed brief</b>
            <Button size="sm" variant="ghost" onClick={load}>
              Refresh agreements
            </Button>
          </div>
          {!bases.length && !busy && (
            <p>
              Approve a project brief through Client Review before comparing new
              requests.
            </p>
          )}
          {!!bases.length && (
            <select
              aria-label="Agreed brief"
              className="field w-full"
              value={id}
              onChange={(e) => {
                select(e.target.value);
                check(false);
                const old = history.findLast(
                  (x) =>
                    !x.finished &&
                    x.share === e.target.value &&
                    x.revision === p.revision,
                );
                if (old) write(old.message);
              }}
            >
              <option value="">Choose an agreement</option>
              {bases.map((b, i) => (
                <option key={b.id} value={b.id}>
                  {i + 1} · {b.brief.title} · Revision {b.brief.revision} ·{" "}
                  {b.name} · {new Date(b.at).toLocaleString()}
                </option>
              ))}
            </select>
          )}
          {a && (
            <>
              <details>
                <summary className="cursor-pointer font-semibold">
                  Approved scope · {a.brief.items.length} items
                </summary>
                {rows(a.brief).map((r) => (
                  <p key={r.id}>{r.text}</p>
                ))}
              </details>
              <label className="block font-semibold">
                New client message
                <Textarea
                  className="mt-2 min-h-24"
                  value={text}
                  onChange={(e) => {
                    write(e.target.value);
                    check(false);
                  }}
                />
              </label>
              {!message.safeParse(text).success && (
                <p>Enter 1–5,000 characters of client feedback.</p>
              )}
              <Button
                disabled={!message.safeParse(text).success}
                onClick={analyse}
              >
                Analyse changes
              </Button>
              {s && (
                <>
                  <p className="mono">
                    {kind.options
                      .map((k) => [
                        k,
                        s.changes.filter((c) => c.kind === k).length,
                      ])
                      .filter((x) => x[1])
                      .map((x) => x.join(" · "))
                      .join(" / ")}
                  </p>
                  {s.changes.every((c) => c.kind === "no_change") ? (
                    <p role="status">No scope change detected.</p>
                  ) : (
                    s.changes.map((c, i) => {
                      if (c.kind === "no_change") return null;
                      const choose = (
                        choice: Change["choice"],
                        mapped = c.mapped,
                      ) => {
                        check(false);
                        save({
                          ...s,
                          changes: s.changes.map((x, j) =>
                            i === j
                              ? {
                                  ...x,
                                  choice,
                                  mapped,
                                  confirmedConflict:
                                    choice === "accepted" &&
                                    (x.conflict || x.kind === "contradiction"),
                                }
                              : x,
                          ),
                        });
                      };
                      return (
                        <section
                          key={i}
                          className="rounded-xl border p-4 space-y-2"
                        >
                          <div className="mono blue">
                            {c.kind} · {c.choice}{" "}
                            {c.conflict ? " · Conflicts with agreement" : ""}
                          </div>
                          <h3 className="font-semibold text-lg">{c.title}</h3>
                          <p>{c.reason}</p>
                          <blockquote className="border-l-2 pl-3 italic whitespace-pre-wrap">
                            “{c.quote}”
                          </blockquote>
                          <p>
                            <b>Agreed</b> · {c.before || "New request"}
                          </p>
                          {c.target.startsWith("d/") ? (
                            <label>
                              Match current deliverable
                              <select
                                className="field"
                                value={c.mapped ?? ""}
                                onChange={(e) =>
                                  choose("pending", e.target.value || undefined)
                                }
                              >
                                <option value="">
                                  Use unique exact title only
                                </option>
                                {includedDeliverables(p).map((d, j) =>
                                  d.title === c.before &&
                                  !d.alternativeId &&
                                  !d.parentDecisionId ? (
                                    <option value={d.id} key={d.id}>
                                      {j + 1} · {d.title} ·{" "}
                                      {p.requirements
                                        .filter((r) =>
                                          d.relatedRequirementIds.includes(
                                            r.id,
                                          ),
                                        )
                                        .map((r) => r.title)
                                        .join(", ")}
                                    </option>
                                  ) : null,
                                )}
                              </select>
                            </label>
                          ) : (
                            c.target && (
                              <p>
                                <b>Current</b> ·{" "}
                                {current.find((r) => r.id === c.target)?.text ??
                                  "Unavailable"}
                              </p>
                            )
                          )}
                          <p>
                            <b>Proposed</b> ·{" "}
                            {c.kind === "removal"
                              ? "Remove from scope"
                              : c.value}
                          </p>
                          {c.kind === "clarification" && (
                            <p>
                              Clarification required. Confirm the wording before
                              accepting.
                            </p>
                          )}
                          <details>
                            <summary className="cursor-pointer font-semibold">
                              Requirements, dependencies and risks
                            </summary>
                            <p>
                              {[...c.affected, ...c.questions, ...c.risks].join(
                                " · ",
                              )}
                            </p>
                            {impact(
                              p,
                              { ...s, changes: [{ ...c, choice: "accepted" }] },
                              a,
                            )}
                          </details>
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              aria-pressed={c.choice === "accepted"}
                              onClick={() => choose("accepted")}
                            >
                              {c.conflict || c.kind === "contradiction"
                                ? "Confirm conflict and accept"
                                : "Accept"}
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              aria-pressed={c.choice === "rejected"}
                              onClick={() => choose("rejected")}
                            >
                              Reject
                            </Button>
                          </div>
                        </section>
                      );
                    })
                  )}
                  {accepted.length > 0 && (
                    <>
                      <h3 className="font-semibold">
                        Combined impact · {accepted.length} accepted
                      </h3>
                      {impact(p, s, a)}
                      {a.brief.revision !== p.revision && (
                        <label className="block orange">
                          <input
                            type="checkbox"
                            checked={confirm}
                            onChange={(e) => check(e.target.checked)}
                          />{" "}
                          I reviewed differences from revision{" "}
                          {a.brief.revision} and agree to replace the selected
                          values in draft {p.revision}.
                        </label>
                      )}
                    </>
                  )}
                  {s.changes.some((c) => c.kind !== "no_change") && (
                    <>
                      <p>Accept or reject each suggestion before finishing.</p>
                      <Button
                        disabled={
                          s.changes.some(
                            (c) =>
                              c.kind !== "no_change" && c.choice === "pending",
                          ) ||
                          (!!accepted.length &&
                            a.brief.revision !== p.revision &&
                            !confirm)
                        }
                        onClick={apply}
                      >
                        {accepted.length
                          ? "Create revised draft"
                          : "Save review"}
                      </Button>
                    </>
                  )}
                </>
              )}
            </>
          )}
          {busy && <p role="status">Checking agreement and scope…</p>}
          {error && (
            <p role="alert" className="orange">
              {error}
            </p>
          )}
          {status && (
            <p role="status" className="green">
              {status}
            </p>
          )}
          <details>
            <summary className="cursor-pointer">
              Change history ({history.length})
            </summary>
            {history
              .slice()
              .reverse()
              .map((h) => (
                <div className="my-3 border-t py-2" key={h.id}>
                  <b>
                    Agreement {h.baseline} →{" "}
                    {h.finished ? "Draft " + h.result : "Pending"} ·{" "}
                    {new Date(h.finished ?? h.created).toLocaleString()}
                  </b>
                  <p>{h.message}</p>
                  {h.changes.map((c, i) => (
                    <p key={i}>
                      {c.choice} · {c.before} →{" "}
                      {c.kind === "removal" ? "Removed" : c.value}
                    </p>
                  ))}
                </div>
              ))}
          </details>
          <DialogClose asChild>
            <Button variant="outline">Back to workspace · Share brief</Button>
          </DialogClose>
        </fieldset>
      </DialogContent>
    </Dialog>
  );
}
