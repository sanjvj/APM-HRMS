import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DateCell, PriorityCell, StatusCell, TextCell, UrlCell } from "../components/inline/cells";
import { ownerName, useProjectsFilters } from "../ProjectsContext";

export default function GalleryView() {
  const { projects, isLoading } = useProjectsFilters();

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (projects.length === 0) return <p className="text-sm text-muted-foreground">No projects match your filters.</p>;

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {projects.map((p) => (
        <Card key={p.id}>
          <CardContent className="space-y-3 p-4">
            <div className="flex items-start justify-between gap-2">
              <TextCell project={p} field="title" className="font-medium leading-snug" />
              <div className="flex items-center gap-1">
                <StatusCell project={p} />
                <Button variant="ghost" size="icon" className="h-7 w-7" asChild>
                  <Link to="/project/$projectId" params={{ projectId: p.id }} aria-label="Open project">
                    <ArrowUpRight className="h-4 w-4" />
                  </Link>
                </Button>
              </div>
            </div>
            <TextCell
              project={p}
              field="description"
              multiline
              placeholder="Add description"
              className="text-sm text-muted-foreground"
            />
            <div className="flex flex-wrap items-center gap-2">
              <PriorityCell project={p} />
              <UrlCell project={p} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>{ownerName(p) ?? "Unassigned"}</span>
              <DateCell project={p} field="due_date" placeholder="Set due date" />
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
