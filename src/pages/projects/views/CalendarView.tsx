import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { statusDotClass } from "../components/badges";
import { useProjectsFilters } from "../ProjectsContext";
import type { Project } from "@/api/projects";

export default function CalendarView() {
  const { projects, isLoading } = useProjectsFilters();
  const [cursor, setCursor] = useState(() => new Date());

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstDay = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const leading = firstDay.getDay();

  const byDay = useMemo(() => {
    const map = new Map<number, Project[]>();
    for (const p of projects) {
      if (!p.due_date) continue;
      const d = new Date(p.due_date);
      if (d.getFullYear() !== year || d.getMonth() !== month) continue;
      const day = d.getDate();
      if (!map.has(day)) map.set(day, []);
      map.get(day)!.push(p);
    }
    return map;
  }, [projects, year, month]);

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading…</p>;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-base">
          {cursor.toLocaleDateString(undefined, { month: "long", year: "numeric" })} · due dates
        </CardTitle>
        <div className="flex gap-1">
          <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setCursor(new Date(year, month - 1, 1))}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setCursor(new Date(year, month + 1, 1))}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
            <div key={d} className="py-1">{d}</div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: leading }).map((_, i) => (
            <div key={`e${i}`} className="min-h-[86px] rounded-md bg-muted/20" />
          ))}
          {Array.from({ length: daysInMonth }).map((_, i) => {
            const day = i + 1;
            const items = byDay.get(day) ?? [];
            return (
              <div key={day} className="min-h-[86px] space-y-1 rounded-md border p-1">
                <div className="text-xs text-muted-foreground">{day}</div>
                {items.map((p) => (
                  <div
                    key={p.id}
                    className="flex w-full items-center gap-1 rounded bg-muted/50 px-1 py-0.5 text-left text-[11px]"
                  >
                    <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", statusDotClass(p.status))} />
                    <span className="truncate">{p.title}</span>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
