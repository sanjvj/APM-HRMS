import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ALL_STATUSES, STATUS_LABEL, type ProjectStatus } from "@/api/projects";
import { statusDotClass } from "../components/badges";
import { PriorityCell, TextCell } from "../components/inline/cells";
import { ownerName, useProjectsFilters } from "../ProjectsContext";
import { useUpdateProject } from "@/features/projects/hooks";
import { useCanManageProjects } from "../permissions";
import { cn } from "@/lib/utils";

export default function BoardView() {
  const { projects, isLoading } = useProjectsFilters();
  const update = useUpdateProject();
  const canEdit = useCanManageProjects();
  const [dragOver, setDragOver] = useState<ProjectStatus | null>(null);

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading…</p>;

  const drop = (status: ProjectStatus) => (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(null);
    if (!canEdit) return;
    const id = e.dataTransfer.getData("text/plain");
    const p = projects.find((x) => x.id === id);
    if (p && p.status !== status) update.mutate({ id, input: { status } });
  };

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-6">
      {ALL_STATUSES.map((status) => {
        const items = projects.filter((p) => p.status === status);
        return (
          <div
            key={status}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(status);
            }}
            onDragLeave={() => setDragOver((s) => (s === status ? null : s))}
            onDrop={drop(status)}
            className={cn(
              "flex min-h-[160px] flex-col gap-2 rounded-lg border bg-muted/30 p-2 transition-colors",
              dragOver === status && "border-primary bg-primary/5",
            )}
          >
            <div className="flex items-center gap-2 px-1 py-0.5">
              <span className={cn("h-2 w-2 rounded-full", statusDotClass(status))} />
              <span className="text-sm font-medium">{STATUS_LABEL[status]}</span>
              <Badge variant="secondary" className="ml-auto">{items.length}</Badge>
            </div>
            {items.map((p) => (
              <Card
                key={p.id}
                draggable={canEdit}
                onDragStart={(e) => e.dataTransfer.setData("text/plain", p.id)}
                className="space-y-2 p-3"
              >
                <TextCell project={p} field="title" className="text-sm font-medium leading-snug" />
                <div className="flex flex-wrap gap-1.5">
                  <PriorityCell project={p} />
                </div>
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span className="truncate">{ownerName(p) ?? "Unassigned"}</span>
                  {p.url && <ExternalLink className="h-3.5 w-3.5 shrink-0" />}
                </div>
              </Card>
            ))}
          </div>
        );
      })}
    </div>
  );
}
