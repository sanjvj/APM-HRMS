import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Users, Search } from "lucide-react";
import { useTeamRosters, useIsRosterViewer, monthKey } from "@/features/duty-roster/hooks";

type RoleFilter = "ALL" | "SUPERVISOR" | "IC";

function fmtMonth(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { month: "long", year: "numeric" });
}
function fmtDay(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { weekday: "short", day: "2-digit", month: "short" });
}

export function TeamRosterView() {
  const month = monthKey();
  const { isViewer, loading } = useIsRosterViewer();
  const rostersQ = useTeamRosters(month);
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("ALL");
  const [search, setSearch] = useState("");

  const rows = useMemo(() => {
    const list = rostersQ.data ?? [];
    return list.filter((r) => {
      const role = r.employee?.intended_role ?? "";
      if (roleFilter !== "ALL" && role !== roleFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const name = `${r.employee?.first_name ?? ""} ${r.employee?.last_name ?? ""}`.toLowerCase();
        const code = (r.employee?.employee_code ?? "").toLowerCase();
        if (!name.includes(q) && !code.includes(q)) return false;
      }
      return true;
    });
  }, [rostersQ.data, roleFilter, search]);

  if (loading || !isViewer) return null;

  const counts = useMemo(() => {
    const list = rostersQ.data ?? [];
    return {
      total: list.length,
      supervisor: list.filter((r) => r.employee?.intended_role === "SUPERVISOR").length,
      ic: list.filter((r) => r.employee?.intended_role === "IC").length,
    };
  }, [rostersQ.data]);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Users className="h-4 w-4 text-primary" /> Team leave plans — {fmtMonth(month)}
        </CardTitle>
        <CardDescription>
          Leave days chosen by Supervisors and Individual Contributors this month.
          <span className="ml-2 text-xs">
            {counts.total} submitted · {counts.supervisor} Supervisor · {counts.ic} IC
          </span>
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="h-4 w-4 absolute left-2 top-2.5 text-muted-foreground" />
            <Input
              placeholder="Search by name or employee code…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8"
            />
          </div>
          <Select value={roleFilter} onValueChange={(v) => setRoleFilter(v as RoleFilter)}>
            <SelectTrigger className="w-full sm:w-48">
              <SelectValue placeholder="Role" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All roles</SelectItem>
              <SelectItem value="SUPERVISOR">Supervisor only</SelectItem>
              <SelectItem value="IC">IC only</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {rostersQ.isLoading ? (
          <div className="text-sm text-muted-foreground">Loading team rosters…</div>
        ) : rows.length === 0 ? (
          <div className="rounded-md border border-dashed p-6 text-sm text-muted-foreground text-center">
            No rosters submitted yet for this filter.
          </div>
        ) : (
          <div className="rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Employee</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Leave days</TableHead>

                  <TableHead className="whitespace-nowrap">Submitted</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>
                      <div className="font-medium">
                        {r.employee?.first_name} {r.employee?.last_name}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {r.employee?.employee_code}
                        {r.employee?.designation ? ` · ${r.employee.designation}` : ""}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{r.employee?.intended_role ?? "—"}</Badge>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={r.status === "APPROVED" ? "default" : r.status === "REJECTED" ? "destructive" : "secondary"}
                      >
                        {r.status === "APPROVED" ? "Approved" : r.status === "REJECTED" ? "Rejected" : "Pending"}
                      </Badge>
                    </TableCell>
                    <TableCell>

                      <div className="flex flex-wrap gap-1.5">
                        {r.leave_dates.map((d) => (
                          <Badge key={d} variant="secondary" className="text-xs">
                            {fmtDay(d)}
                          </Badge>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                      {new Date(r.submitted_at).toLocaleDateString()}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
