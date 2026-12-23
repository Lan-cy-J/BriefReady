import { reviewRequired } from "@/shared/domain/scope";
import styles from "../workspace.module.css";
import { Editable } from "./Editable";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
  DialogClose,
} from "@/components/ui/dialog";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Copy, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useProjectStore, readinessScore } from "@/shared/store";
import type { Project } from "@/shared/contracts";
export function History({ projects }: { projects: Project[] }) {
  const s = useProjectStore(),
    router = useRouter();
  if (!projects.length)
    return <p className="my-6">Analyse your first request to see it here.</p>;
  return projects.map((p) => (
    <div key={p.id} className={"row history " + styles.history}>
      <Link className="grow" href={"/project/" + p.id}>
        {p.title}
        <small className="block muted">
          {new Date(p.updatedAt).toLocaleString()} · {readinessScore(p).score}%
          {reviewRequired(p) ? "clarity · Review required" : "ready"}
        </small>
      </Link>
      <Editable
        mode="rename"
        label={"Rename " + p.title}
        value={p.title}
        save={(title) => s.renameProject(p.id, title)}
      />
      <Button
        size="icon"
        variant="ghost"
        aria-label={"Duplicate " + p.title}
        onClick={() => router.push("/project/" + s.duplicateProject(p.id))}
      >
        <Copy />
      </Button>
      <Dialog>
        <DialogTrigger asChild>
          <Button size="icon" variant="ghost" aria-label={"Delete " + p.title}>
            <Trash2 />
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogTitle>Delete {p.title}?</DialogTitle>
          <DialogDescription>
            This removes the brief and its decision history from this browser.
            You can’t undo this.
          </DialogDescription>
          <div className="flex gap-2 mt-5">
            <DialogClose asChild>
              <Button variant="outline">Cancel</Button>
            </DialogClose>
            <Button variant="destructive" onClick={() => s.deleteProject(p.id)}>
              Delete project
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  ));
}
