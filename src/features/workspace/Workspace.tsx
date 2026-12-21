"use client";
import { useEffect, useState } from "react";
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
} from "@/shared/store";
import { Simulator } from "@/features/simulator";
import { Brief, Editable } from "./components/Brief";
import { Questions } from "./components/Questions";
import { brief, clientMessage } from "./format";
export function Workspace({ id }: { id: string }) {
  const s = useProjectStore(),
    { hydrated, loadProject, ui } = s,
    p = activeProject(s);
  const [fallback, setFallback] = useState("");
  useEffect(() => {
    if (hydrated) loadProject(id);
  }, [id, hydrated, loadProject]);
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
    e = selected?.evidence[0];
  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copied to clipboard");
    } catch {
      setFallback(text);
    }
  }
  return (
    <>
      <header className="projectbar">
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
              <Check size={16} /> Saved locally
            </>
          )}
        </span>
        <strong className="blue">{score.score}% ready</strong>
        <Button
          variant="outline"
          size="icon"
          aria-label="Print brief"
          onClick={() => window.print()}
        >
          <Printer />
        </Button>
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
      <main className="desk" data-panel={ui.activePanel}>
        <aside className="source">
          <div className="label">01 / Original request</div>
          <blockquote>
            {e ? (
              <>
                {p.originalRequest.slice(0, e.startIndex)}
                <mark>{e.quote}</mark>
                {p.originalRequest.slice(e.endIndex)}
              </>
            ) : (
              p.originalRequest
            )}
          </blockquote>
          {selected && (
            <p className="mono blue">
              {selected.id} · {e ? "Source evidence" : "No direct quote"}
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
          <h3>Critical blockers · {score.criticalBlockers.length}</h3>
          {score.criticalBlockers.map((r) => (
            <button
              className="block text-left py-2 orange"
              key={r.id}
              onClick={() => s.selectRequirement(r.id)}
            >
              {r.id} · {r.title}
            </button>
          ))}
          <hr />
          <h2>Scope risks</h2>
          {activeRisks(p).map((k) => (
            <div key={k.id} className="mt-4">
              <b>{k.title}</b> <span className="mono orange">{k.severity}</span>
              <p>
                {k.description} {k.recommendedAction}
              </p>
            </div>
          ))}
        </aside>
        <Brief project={p} />
        <Questions project={p} copy={() => copy(clientMessage(p))} />
      </main>
      <pre className="print">{brief(p)}</pre>
      {sim && (
        <Simulator
          simulation={sim}
          alternativeId={ui.alternativeId!}
          onSelect={s.selectSimulationAlternative}
          onClose={s.closeSimulator}
          onApprove={s.approveWorkflow}
        />
      )}
      <Dialog open={!!fallback} onOpenChange={() => setFallback("")}>
        <DialogContent>
          <DialogTitle>Copy manually</DialogTitle>
          <DialogDescription>
            Clipboard access failed. Select and copy the text below.
          </DialogDescription>
          <textarea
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
