import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@/lib/router-compat";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Loader2, Search, ArrowRight } from "lucide-react";
import { exitApi } from "@/api/exit";
import { formatDateIST } from "@/lib/format";

export default function ExitListPage() {
  const [term, setTerm] = useState("");
  const [status, setStatus] = useState<string>("");
  const q = useQuery({ queryKey: ["exit-list", status], queryFn: () => exitApi.list(status ? { status } : {}) });

  const filtered = useMemo(() => {
    const arr = q.data ?? [];
    const t = term.trim().toLowerCase();
    if (!t) return arr;
    return arr.filter((r) => {
      const emp = r.employees;
      return (
        emp?.employee_code?.toLowerCase().includes(t) ||
        emp?.first_name?.toLowerCase().includes(t) ||
        emp?.last_name?.toLowerCase().includes(t) ||
        r.exit_type.toLowerCase().includes(t)
      );
    });
  }, [q.data, term]);

  const STATUSES = ["","DRAFT","PENDING_MANAGER","PENDING_HR","PENDING_PAYROLL","PENDING_FINANCE","CLEARANCE","FNF_APPROVED","PAID","RELIEVED","REJECTED","WITHDRAWN"];

  return (
    <Card>
      <CardHeader>
        <CardTitle>All exit requests</CardTitle>
        <div className="flex flex-wrap gap-2 pt-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search name, code, type…" value={term} onChange={(e) => setTerm(e.target.value)} className="pl-8" />
          </div>
          <select className="rounded-md border px-2 py-1 text-sm" value={status} onChange={(e) => setStatus(e.target.value)}>
            {STATUSES.map((s) => <option key={s} value={s}>{s || "All statuses"}</option>)}
          </select>
        </div>
      </CardHeader>
      <CardContent>
        {q.isLoading ? (
          <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading…
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">No exit requests found.</div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader><TableRow>
                <TableHead>Employee</TableHead><TableHead>Type</TableHead>
                <TableHead>Resign date</TableHead><TableHead>Requested LWD</TableHead>
                <TableHead>Status</TableHead><TableHead>Stage</TableHead><TableHead className="text-right">Action</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {filtered.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>
                      <div className="text-sm font-medium">{r.employees?.first_name} {r.employees?.last_name}</div>
                      <div className="text-xs text-muted-foreground">{r.employees?.employee_code}</div>
                    </TableCell>
                    <TableCell className="text-xs">{r.exit_type.replace(/_/g," ")}</TableCell>
                    <TableCell className="text-xs">{formatDateIST(r.resignation_date)}</TableCell>
                    <TableCell className="text-xs">{formatDateIST(r.requested_lwd)}</TableCell>
                    <TableCell><Badge variant="secondary">{r.status}</Badge></TableCell>
                    <TableCell className="text-xs">{r.current_stage ?? "—"}</TableCell>
                    <TableCell className="text-right">
                      <Button asChild size="sm" variant="outline"><Link to={`/exit/detail/${r.id}`}>Open <ArrowRight className="ml-1 h-3 w-3" /></Link></Button>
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
