import { useMemo, useState } from "react";
import { Trophy } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { departmentBadgeClass } from "@/lib/employeeColors";
import type { Task } from "@/api/tasks";
import { rankDepartments, rankPeople, type Breakdown } from "./scoring";

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

function rankClass(rank: number) {
  if (rank === 1) return "bg-accent/25 text-accent-foreground ring-1 ring-accent/50 shadow-sm";
  if (rank === 2) return "bg-muted text-foreground ring-1 ring-border";
  if (rank === 3) return "bg-primary/10 text-primary ring-1 ring-primary/25";
  return "bg-muted/60 text-muted-foreground";
}

function Stats({ b }: { b: Breakdown }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] leading-none text-muted-foreground sm:text-xs">
      <span className="font-medium text-foreground/80">
        {b.completed}/{b.total} done
      </span>
      {b.early > 0 && <span className="text-primary">{b.early} early</span>}
      {b.onTime > 0 && <span>{b.onTime} on time</span>}
      {b.late > 0 && <span className="text-destructive">{b.late} late</span>}
      {b.overdue > 0 && <span className="text-destructive">{b.overdue} overdue</span>}
    </div>
  );
}

function Row({
  rank,
  title,
  subtitle,
  score,
  breakdown,
  avatar,
}: {
  rank: number;
  title: string;
  subtitle?: React.ReactNode;
  score: number;
  breakdown: Breakdown;
  avatar?: string;
}) {
  return (
    <li
      className={cn(
        "grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5 rounded-xl border border-border/60 bg-card/60 p-2.5 transition-colors sm:gap-3 sm:p-3",
        "hover:border-border hover:bg-muted/40",
        rank === 1 && "border-accent/40 bg-accent/[0.06]",
      )}
    >
      <div className="flex shrink-0 items-center gap-2">
        <span
          className={cn(
            "flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums sm:h-7 sm:w-7 sm:text-xs",
            rankClass(rank),
          )}
        >
          {rank}
        </span>
        {avatar && (
          <span className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium sm:flex">
            {avatar}
          </span>
        )}
      </div>
      <div className="min-w-0 space-y-1.5">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="min-w-0 truncate text-sm font-medium">{title}</span>
          {subtitle}
        </div>
        <Stats b={breakdown} />
      </div>
      <span
        className={cn(
          "shrink-0 rounded-lg px-2 py-1 text-xs font-semibold tabular-nums sm:text-sm",
          score < 0 ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary",
        )}
      >
        {score > 0 ? `+${score}` : score}
      </span>
    </li>
  );
}


export default function ProjectLeaderboard({
  tasks,
  departments,
}: {
  tasks: Task[];
  departments: { id: string; name: string }[];
}) {
  const [tab, setTab] = useState("departments");
  const today = new Date().toISOString().slice(0, 10);

  const deptRows = useMemo(
    () => rankDepartments(tasks, departments, today).slice(0, 10),
    [tasks, departments, today],
  );
  const peopleRows = useMemo(
    () => rankPeople(tasks, departments, today).slice(0, 10),
    [tasks, departments, today],
  );

  const hasData = deptRows.length > 0 || peopleRows.length > 0;

  return (
    <Card className="overflow-hidden border-border/70">
      <CardHeader className="gap-1 border-b border-border/50 bg-gradient-to-r from-accent/10 via-primary/[0.06] to-transparent p-4 pb-3 sm:p-5 sm:pb-4">
        <CardTitle className="flex min-w-0 items-center gap-2 text-sm sm:text-base">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-accent/20 text-accent-foreground sm:h-8 sm:w-8">
            <Trophy className="h-4 w-4" />
          </span>
          <span className="truncate">Project leaderboard</span>
        </CardTitle>
        <p className="text-[11px] leading-snug text-muted-foreground sm:text-xs">
          Scored on delivery against due dates — early finishes earn more, late and overdue tasks lose
          points. Weighted by task priority.
        </p>
      </CardHeader>
      <CardContent className="p-3 sm:p-5">

        {!hasData ? (
          <p className="text-sm text-muted-foreground">
            No tasks scored yet. Ranks appear once tasks are assigned and completed.
          </p>
        ) : (
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList className="grid h-auto w-full grid-cols-2 sm:inline-flex sm:w-auto">
              <TabsTrigger value="departments" className="text-xs sm:text-sm">
                Departments
              </TabsTrigger>
              <TabsTrigger value="people" className="text-xs sm:text-sm">
                Top performers
              </TabsTrigger>
            </TabsList>
            <TabsContent value="departments" className="mt-3">
              <ul className="space-y-2">
                {deptRows.map((d) => (
                  <Row
                    key={d.id}
                    rank={d.rank}
                    title={d.name}
                    subtitle={
                      <Badge variant="outline" className={departmentBadgeClass(d.name)}>
                        {d.total} tasks
                      </Badge>
                    }
                    score={d.score}
                    breakdown={d}
                  />
                ))}
              </ul>
            </TabsContent>
            <TabsContent value="people" className="mt-3">
              <ul className="space-y-2">
                {peopleRows.map((p) => (
                  <Row
                    key={p.id}
                    rank={p.rank}
                    title={p.name}
                    avatar={initials(p.name)}
                    subtitle={
                      p.deptName ? (
                        <Badge variant="outline" className={departmentBadgeClass(p.deptName)}>
                          {p.deptName}
                        </Badge>
                      ) : undefined
                    }
                    score={p.score}
                    breakdown={p}
                  />
                ))}
              </ul>
            </TabsContent>
          </Tabs>
        )}
      </CardContent>
    </Card>
  );
}
