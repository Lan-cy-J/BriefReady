"use client";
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
import { motion } from "motion/react";
import { samples } from "@/shared/constants/samples";
import { limit } from "@/shared/contracts";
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
export function LandingPage() {
  const [value, set] = useState("");
  const router = useRouter();
  const s = useProjectStore(),
    projects = s.getRecentProjects();
  const { loading, currentError } = s.ui,
    custom = value.trim() && !examples.some((e) => e[2] === value);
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
      <main className="wrap landing">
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
        <motion.form
          initial={{ opacity: 0.85, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          className="sheet"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!value.trim() || loading || value.length > limit) return;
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
                  type="button"
                  className="flex items-center gap-1"
                  onClick={() => {
                    set("");
                    s.clearAnalysisError();
                  }}
                >
                  <X size={14} />
                  Clear
                </button>
              )}
              <span className="mono muted">{value.length} / 5,000</span>
            </div>
          </div>
          <textarea
            id="source"
            disabled={loading}
            value={value}
            onChange={(e) => set(e.target.value)}
            placeholder="Paste your client’s email, chat, or project request here…"
          />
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
              disabled={loading || value.length > limit || !s.hydrated}
              onClick={() => {
                if (!value.trim())
                  s.setAnalysisError(
                    "Paste a request or choose an example to start.",
                  );
              }}
            >
              {loading ? (
                <>
                  <LoaderCircle className="animate-spin" />
                  Analysing…
                </>
              ) : (
                <>
                  Analyse request
                  <ArrowRight />
                </>
              )}
            </Button>
          </div>
        </motion.form>
        <div aria-live="polite">
          {value.length > limit ? (
            <p role="alert">Shorten your request to 5,000 characters.</p>
          ) : currentError ? (
            <p role="alert">{currentError}</p>
          ) : custom ? (
            <p className="notice">
              Demo mode only analyses exact examples. This request opens a blank
              brief for manual editing.
            </p>
          ) : null}
        </div>
        <div className="row footnote">
          <span>
            <HardDrive size={15} />
            Saved in this browser only. Clearing data removes projects.
          </span>
          <span className="mono">
            <b />
            Demo mode
          </span>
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
