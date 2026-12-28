"use client";
import { ScopeChangeReview } from "./components/ScopeChangeReview";
import { ShareReview } from "./review/Review";
import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Copy, Printer, ArrowLeft, Check } from "lucide-react";
import { Brand } from "@/components/shell/Frame";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  useProjectStore,
  activeProject,
  readinessScore,
  activeRisks,
  criticalBlockers,
} from "@/shared/store";
import { Simulator } from "@/features/simulator";
import { EvidenceText } from "./components/EvidenceText";
import { Editable } from "./components/Editable";
import styles from "./workspace.module.css";
import { Brief } from "./components/Brief";
import { Questions } from "./components/Questions";
import { reviewRequired } from "@/shared/domain/scope";
import { brief, clientMessage, displayId, sections } from "./format";
export function Workspace({ id }: { id: string }) {
  const s = useProjectStore(),
    { hydrated, loadProject, ui } = s,
    p = activeProject(s);
  const [fallback, setFallback] = useState("");
  useEffect(() => {
    if (hydrated) loadProject(id);
  }, [id, hydrated, loadProject]);
  const desk = useRef<HTMLElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const source = desk.current?.querySelector("blockquote");
    if (source?.clientHeight)
      (source.querySelector("mark") ?? source).scrollIntoView?.({
        block: "nearest",
      });
  }, [ui.selectedRequirementId, ui.activePanel]);
  if (!hydrated || ui.activeId !== id)
    return (
      <main className="empty" role="status">
        Opening brief…
      </main>
    );
  if (!p)
    return (
      <main className="empty">
        <h1>Project unavailable</h1>
        <p>Projects are local. Open this link in the browser that saved it.</p>
        <Link className="blue" href="/">
          Back to projects
        </Link>
      </main>
    );
  const score = readinessScore(p),
    sim = p.simulations.find((x) => x.id === ui.activeSimulationId);
  const selected = p.requirements.find(
      (r) => r.id === ui.selectedRequirementId,
    ),
    blockers = criticalBlockers(p),
    risks = activeRisks(p);
  async function copy(text: string) {
    returnFocus.current = document.activeElement as HTMLElement;
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copied to clipboard");
    } catch {
      setFallback(text);
    }
  }
  return (
    <>
      <header className={"projectbar " + styles.bar}>
        <Brand />
        <Link href="/" className="flex items-center gap-1">
          <ArrowLeft size={16} />
          Projects
        </Link>
        <Editable
          value={p.title}
          label="Project title"
          save={s.updateProjectTitle}
        />
        <span className="muted flex items-center">
          {!s.storageError && (
            <>
              <Check size={16} /> {s.saving ? "Saving…" : "Saved locally"}
            </>
          )}
        </span>
        <strong className="blue">
          {score.score}%{" "}
          {reviewRequired(p) ? "clarity · Review required" : "ready"}
        </strong>
        <Button
          variant="outline"
          size="icon"
          aria-label="Print brief"
          onClick={() => window.print()}
        >
          <Printer />
        </Button>
        <ShareReview project={p} />
        <ScopeChangeReview key={p.id} project={p} />
        <Button onClick={() => copy(brief(p))}>
          <Copy />
          Copy brief
        </Button>
      </header>
      <nav aria-label="Project panels">
        {(["Source", "Brief", "Questions"] as const).map((x) => (
          <Button
            variant="ghost"
            key={x}
            aria-pressed={ui.activePanel === x}
            onClick={() => s.setPanel(x)}
          >
            {x}
          </Button>
        ))}
      </nav>
      <main
        ref={desk}
        className={"desk " + styles.desk}
        data-panel={ui.activePanel}
      >
        <aside className="source" aria-label="Source and readiness">
          <div className="label">01 / Original request</div>
          <blockquote>
            <EvidenceText
              source={p.originalRequest}
              evidence={selected?.evidence}
            />
          </blockquote>
          {selected && (
            <p role="status" className="mono blue">
              {displayId(p, selected.id)} ·{" "}
              {selected.evidence.length ? "Source evidence" : "No direct quote"}
            </p>
          )}
          <hr />
          <div className="flex items-center gap-4">
            <div
              className="dial"
              style={{
                background:
                  "conic-gradient(var(--blue) " +
                  score.score +
                  "%,var(--border) 0)",
              }}
            >
              <strong>{score.score}%</strong>
            </div>
            <h2>Readiness</h2>
          </div>
          <p className="muted my-3">{score.explanation}</p>
          <h3>Critical blockers · {blockers.length}</h3>
          {blockers.map((r) => (
            <button
              className="block text-left py-2 orange"
              key={r.id}
              onClick={() => s.selectRequirement(r.id)}
            >
              {displayId(p, r.id)} · {r.title}
            </button>
          ))}
          <hr />
          <h2>Scope risks</h2>
          {!risks.length && (
            <p className="muted mt-3">No open risks recorded.</p>
          )}
          {risks.map((k) => (
            <div key={k.id} className="mt-4">
              <b>{k.title}</b> <span className="mono orange">{k.severity}</span>
              {k.description !== k.potentialImpact && <p>{k.description}</p>}
              <p>
                <b>Impact</b> · {k.potentialImpact}
              </p>
              <p>
                <b>Next step</b> · {k.recommendedAction}
              </p>
            </div>
          ))}
        </aside>
        <Brief key={p.id} project={p} />
        <Questions
          key={"questions-" + p.id}
          project={p}
          copy={() => copy(clientMessage(p))}
        />
      </main>
      <div className={"print " + styles.output}>
        {sections(p).map(({ heading, rows }, i) => (
          <section key={i}>
            {i === 0 ? <h1>{heading}</h1> : <h2>{heading}</h2>}
            {rows.map((row, j) => (
              <p key={j}>{row}</p>
            ))}
          </section>
        ))}
      </div>
      {sim && (
        <Simulator
          simulation={sim}
          alternativeId={ui.alternativeId!}
          onSelect={s.selectSimulationAlternative}
          onClose={s.closeSimulator}
          onApprove={s.approveWorkflow}
        />
      )}
      <Dialog
        open={!!fallback}
        onOpenChange={() => {
          setFallback("");
          requestAnimationFrame(() => returnFocus.current?.focus());
        }}
      >
        <DialogContent>
          <DialogTitle>Copy manually</DialogTitle>
          <DialogDescription>
            Clipboard access failed. Select and copy the text below.
          </DialogDescription>
          <textarea
            autoFocus
            aria-label="Text to copy"
            className="field h-72"
            readOnly
            value={fallback}
            onFocus={(e) => e.target.select()}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
