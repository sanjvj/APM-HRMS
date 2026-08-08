import { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { STATUS_LABEL, statusGroupOf } from "@/api/projects";
import { PriorityBadge, statusDotClass } from "../components/badges";
import { ownerName, useProjectsFilters } from "../ProjectsContext";
import { cn } from "@/lib/utils";

const MS_DAY = 86400000;

export default function TimelineView() {
  const { projects, isLoading } = useProjectsFilters();

  const dated = useMemo(
    () => projects.filter((p) => p.start_date || p.due_date),
    [projects],
  );

  const range = useMemo(() => {
    const dates: number[] = [];
    for (const p of dated) {
      if (p.start_date) dates.push(new Date(p.start_date).getTime());
      if (p.due_date) dates.push(new Date(p.due_date).getTime());
    }
    if (!dates.length) return null;
    const min = Math.min(...dates);
    const max = Math.max(...dates);
    return { min, max, span: Math.max(max - min, MS_DAY) };
  }, [dated]);

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (!range) return <p className="text-sm text-muted-foreground">No projects with dates to place on the timeline.</p>;

  const fmt = (t: number) => new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" });

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">
          Timeline · {fmt(range.min)} – {fmt(range.max)}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {dated.map((p) => {
          const start = new Date(p.start_date ?? p.due_date!).getTime();
          const end = new Date(p.due_date ?? p.start_date!).getTime();
          const left = ((Math.min(start, end) - range.min) / range.span) * 100;
          const width = Math.max(((Math.abs(end - start) || MS_DAY) / range.span) * 100, 2);
          return (
            <div key={p.id} className="grid grid-cols-1 items-center gap-2 md:grid-cols-[220px_1fr]">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{p.title}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {ownerName(p) ?? "Unassigned"} · {STATUS_LABEL[p.status]}
                </p>
              </div>
              <div className="relative h-7 rounded-md bg-muted/60">
                <div
                  className={cn(
                    "absolute top-1 h-5 rounded-md opacity-90",
                    statusDotClass(p.status),
                    statusGroupOf(p.status) === "COMPLETE" && "opacity-70",
                  )}
                  style={{ left: `${left}%`, width: `${width}%` }}
                  title={`${p.start_date ?? "—"} → ${p.due_date ?? "—"}`}
                />
              </div>
              <div className="hidden gap-2 md:flex md:col-span-2 md:pl-[220px]">
                <PriorityBadge priority={p.priority} />
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
