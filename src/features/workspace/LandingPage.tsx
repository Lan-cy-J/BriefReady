"use client";
import { needsDetails, requestHint } from "@/shared/domain/request";
import { useRetryCountdown } from "./useRetryCountdown";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  FileText,
  FolderOpen,
  Croissant,
  Dumbbell,
  PenTool,
  X,
  LoaderCircle,
  HardDrive,
  Check,
  CircleHelp,
  CircleDashed,
} from "lucide-react";
import styles from "./workspace.module.css";
import { samples } from "@/shared/constants/samples";
import { fixtures } from "@/shared/fixtures";
import { limit, type AnalysisMode } from "@/shared/contracts";
import { useProjectStore } from "@/shared/store";
import { Brand } from "@/components/shell/Frame";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTrigger,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { History } from "./components/History";
import { Blueprint } from "./components/Blueprint";
const examples = [
  [Croissant, "Bakery website", samples.bakery],
  [Dumbbell, "Fitness booking app", samples.fitness],
  [PenTool, "Branding & logo", samples.branding],
] as const;
export function LandingPage({ mode = "mock" }: { mode?: AnalysisMode } = {}) {
  const [value, set] = useState("");
  const router = useRouter();
  const s = useProjectStore(),
    projects = s.getRecentProjects();
  const seconds = useRetryCountdown(s.ui.retryAt);
  const { loading, currentError } = s.ui;
  const prepared =
    mode === "live" &&
    currentError &&
    !loading &&
    fixtures.find((f) => f.originalRequest === value);
  return (
    <>
      <header className="top">
        <div className="wrap row">
          <Brand />
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="outline">
                <FolderOpen />
                Saved projects <span className="count">{projects.length}</span>
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogTitle>Saved projects</DialogTitle>
              <DialogDescription>
                Only on this browser. Clearing browser data can erase these
                projects.
              </DialogDescription>
              <History projects={projects} />
            </DialogContent>
          </Dialog>
        </div>
      </header>
      <main className={"wrap landing " + styles.request}>
        <section className="hero">
          <div>
            <div className="label blue flex items-center gap-3">
              <i />
              Try before you build
            </div>
            <h1>
              Before you build,
              <br />
              <em>know what you’re building.</em>
            </h1>
            <p>
              Turn a rough client message into a clear, reviewable project
              brief.
            </p>
          </div>
          <Blueprint />
        </section>
        <form
          aria-busy={loading}
          className="sheet"
          onSubmit={async (e) => {
            e.preventDefault();
            if (loading || seconds > 0 || !s.hydrated || value.length > limit)
              return;
            if (needsDetails(value)) {
              s.setAnalysisError(
                value.trim()
                  ? requestHint
                  : "Paste a request or choose an example to start.",
              );
              document.getElementById("source")?.focus();
              return;
            }
            const id = await s.analyseRequest(value);
            if (id) router.push("/project/" + id);
          }}
        >
          <div className="row">
            <label className="label flex items-center gap-2" htmlFor="source">
              <FileText className="blue" size={18} />
              Client request
            </label>
            <div className="flex items-center gap-3">
              {value && (
                <button
                  disabled={loading}
                  type="button"
                  className="flex items-center gap-1"
                  onClick={() => {
                    set("");
                    document.getElementById("source")?.focus();
                    s.clearAnalysisError();
                  }}
                >
                  <X size={14} />
                  Clear
                </button>
              )}
              <span
                id="count"
                className={value.length > limit ? "mono orange" : "mono muted"}
              >
                {value.length.toLocaleString("en-US")} /{" "}
                {limit.toLocaleString("en-US")}
              </span>
            </div>
          </div>
          <textarea
            id="source"
            aria-describedby="count processing feedback"
            aria-invalid={value.length > limit || !!currentError}
            disabled={loading}
            value={value}
            onChange={(e) => {
              set(e.target.value);
              if (currentError) s.clearAnalysisError();
            }}
            placeholder="Paste your client’s email, chat, or project request here…"
          />
          <p id="processing" className="text-sm muted mb-4">
            {mode === "live"
              ? "Groq processes your request for live AI analysis. Remove sensitive details before submitting."
              : "Demo mode uses built-in examples. Other text opens a manual draft."}
          </p>
          <div className="row action">
            <div className="samples">
              <span className="muted">Try an example</span>
              {examples.map(([Icon, name, text]) => (
                <Button
                  variant="outline"
                  type="button"
                  size="sm"
                  key={name}
                  aria-pressed={value === text}
                  disabled={loading}
                  onClick={() => {
                    set(text);
                    s.clearAnalysisError();
                  }}
                >
                  <Icon />
                  {name}
                </Button>
              ))}
            </div>
            <Button
              type="submit"
              disabled={
                loading || seconds > 0 || value.length > limit || !s.hydrated
              }
            >
              {loading ? (
                <>
                  <LoaderCircle className="animate-spin" />
                  Analysing…
                </>
              ) : seconds > 0 ? (
                <span role="timer">Retry in {seconds}s</span>
              ) : (
                <>
                  {currentError && !needsDetails(value)
                    ? "Retry analysis"
                    : "Analyse request"}
                  <ArrowRight />
                </>
              )}
            </Button>
          </div>
        </form>
        <div id="feedback" aria-live="polite">
          {value.length > limit ? (
            <p role="alert">
              Remove {value.length - limit} more{" "}
              {value.length - limit === 1 ? "character" : "characters"} to
              continue.
            </p>
          ) : currentError ? (
            <>
              <p role="alert">{currentError}</p>
              {prepared && (
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="outline"
                    type="button"
                    onClick={() =>
                      router.push("/project/" + s.createProject(prepared))
                    }
                  >
                    Open prepared example
                  </Button>
                  <span className="muted">
                    Uses a saved demo for this exact request. No live AI
                    results.
                  </span>
                </div>
              )}
            </>
          ) : null}
        </div>
        <div className="row footnote">
          <span>
            <HardDrive size={15} />
            Saved projects stay in this browser. Clearing data removes them.
          </span>
          {mode && (
            <span className="mono">
              <b />
              {mode === "mock" ? "Demo mode" : "Live analysis"}
            </span>
          )}
        </div>
        {projects.length > 0 && (
          <section className="recent">
            <h2>Recent projects</h2>
            <History projects={projects.slice(0, 3)} />
          </section>
        )}
        <section className="demo">
          <span className="label">Example review</span>
          <span>
            <Check className="green" />
            “pay online” · Confirmed
          </span>
          <span>
            <CircleHelp className="amber" />
            “modern” · Unclear
          </span>
          <span>
            <CircleDashed className="orange" />
            Payment flow · Missing
          </span>
        </section>
      </main>
    </>
  );
}
