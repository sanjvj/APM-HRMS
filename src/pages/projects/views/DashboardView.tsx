import { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
  PieChart,
  Pie,
  Legend,
} from "recharts";
import { ACTIVE_STATUSES, ALL_STATUSES, STATUS_LABEL } from "@/api/projects";
import { ownerName, useProjectsFilters } from "../ProjectsContext";

const STATUS_COLOR: Record<string, string> = {
  BACKLOG: "hsl(var(--muted-foreground))",
  PLANNING: "#38bdf8",
  IN_PROGRESS: "#f59e0b",
  PAUSED: "#a78bfa",
  DONE: "#10b981",
  CANCELLED: "#f43f5e",
};

export default function DashboardView() {
  const { projects, isLoading } = useProjectsFilters();

  const stats = useMemo(() => {
    const total = projects.length;
    const active = projects.filter((p) => ACTIVE_STATUSES.includes(p.status)).length;
    const done = projects.filter((p) => p.status === "DONE").length;
    const overdue = projects.filter(
      (p) => p.due_date && p.status !== "DONE" && p.status !== "CANCELLED" && new Date(p.due_date) < new Date(),
    ).length;
    return { total, active, done, overdue };
  }, [projects]);

  const byStatus = ALL_STATUSES.map((s) => ({
    name: STATUS_LABEL[s],
    value: projects.filter((p) => p.status === s).length,
    color: STATUS_COLOR[s],
  })).filter((d) => d.value > 0);

  const byOwner = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of projects) {
      const name = ownerName(p) ?? "Unassigned";
      map.set(name, (map.get(name) ?? 0) + 1);
    }
    return [...map.entries()].map(([name, value]) => ({ name, value }));
  }, [projects]);

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading…</p>;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Total projects", value: stats.total },
          { label: "Active", value: stats.active },
          { label: "Completed", value: stats.done },
          { label: "Overdue", value: stats.overdue },
        ].map((s) => (
          <Card key={s.label}>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">{s.label}</p>
              <p className="text-2xl font-semibold tabular-nums">{s.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Projects by status</CardTitle></CardHeader>
          <CardContent className="h-72">
            {byStatus.length === 0 ? (
              <p className="text-sm text-muted-foreground">No data.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={byStatus} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90}>
                    {byStatus.map((d) => (
                      <Cell key={d.name} fill={d.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Projects by owner</CardTitle></CardHeader>
          <CardContent className="h-72">
            {byOwner.length === 0 ? (
              <p className="text-sm text-muted-foreground">No data.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byOwner}>
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="value" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
