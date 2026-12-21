import Link from "next/link";
import { useRouter } from "next/navigation";
import { Copy, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useProjectStore, readinessScore } from "@/shared/store";
import type { Project } from "@/shared/contracts";
export function History({ projects }: { projects: Project[] }) {
  const s = useProjectStore(),
    router = useRouter();
  if (!projects.length)
    return <p className="my-6">Analyse your first request to see it here.</p>;
  return projects.map((p) => (
    <div key={p.id} className="row history">
      <Link className="grow" href={"/project/" + p.id}>
        {p.title}
        <small className="block muted">
          {new Date(p.updatedAt).toLocaleString()} · {readinessScore(p).score}%
          ready
        </small>
      </Link>
      <Button
        size="icon"
        variant="ghost"
        aria-label={"Rename " + p.title}
        onClick={() => {
          const title = prompt("Project title", p.title);
          if (title?.trim()) s.renameProject(p.id, title.trim());
        }}
      >
        <Pencil />
      </Button>
      <Button
        size="icon"
        variant="ghost"
        aria-label={"Duplicate " + p.title}
        onClick={() => router.push("/project/" + s.duplicateProject(p.id))}
      >
        <Copy />
      </Button>
      <Button
        size="icon"
        variant="ghost"
        aria-label={"Delete " + p.title}
        onClick={() => {
          if (confirm("Delete " + p.title + " from this browser?"))
            s.deleteProject(p.id);
        }}
      >
        <Trash2 />
      </Button>
    </div>
  ));
}
