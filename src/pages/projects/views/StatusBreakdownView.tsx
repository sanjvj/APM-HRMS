import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { STATUS_GROUPS, STATUS_LABEL } from "@/api/projects";
import { statusDotClass } from "../components/badges";
import { ownerName, useProjectsFilters } from "../ProjectsContext";
import { cn } from "@/lib/utils";

export default function StatusBreakdownView() {
  const { projects, isLoading } = useProjectsFilters();
  if (isLoading) return <p className="text-sm text-muted-foreground">Loading…</p>;
  const total = projects.length || 1;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      {STATUS_GROUPS.map((group) => {
        const groupItems = projects.filter((p) => group.statuses.includes(p.status));
        return (
          <Card key={group.key}>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center justify-between text-base">
                {group.label}
                <Badge variant="secondary">
                  {groupItems.length} · {Math.round((groupItems.length / total) * 100)}%
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {group.statuses.map((status) => {
                const items = projects.filter((p) => p.status === status);
                return (
                  <div key={status} className="space-y-2">
                    <div className="flex items-center gap-2">
                      <span className={cn("h-2 w-2 rounded-full", statusDotClass(status))} />
                      <span className="text-sm font-medium">{STATUS_LABEL[status]}</span>
                      <span className="ml-auto text-xs text-muted-foreground">{items.length}</span>
                    </div>
                    <div className="space-y-2 pl-4">
                      {items.length === 0 ? (
                        <p className="text-xs text-muted-foreground">None</p>
                      ) : (
                        items.map((p) => (
                          <div key={p.id} className="rounded-md border p-2">
                            <p className="truncate text-sm font-medium">{p.title}</p>
                            <p className="truncate text-xs text-muted-foreground">
                              {ownerName(p) ?? "No owner"} · {p.due_date ?? "No due date"}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
