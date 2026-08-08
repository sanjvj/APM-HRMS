import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2, Lock, Ban } from "lucide-react";
import { useSalarySettlements } from "@/features/payroll/hooks";
import { paiseToRupees } from "@/lib/format";
import { format } from "date-fns";

export default function SettlementsList() {
  const q = useSalarySettlements();

  return (
    <Card>
      <CardHeader>
        <CardTitle>Settlements & Forfeits</CardTitle>
      </CardHeader>
      <CardContent>
        {q.isLoading ? (
          <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading…
          </div>
        ) : (q.data ?? []).length === 0 ? (
          <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
            No settlements recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Employee</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Notes</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(q.data ?? []).map((s) => {
                  const emp = s.employees;
                  const isLock = s.action_type === "LOCK";
                  return (
                    <TableRow key={s.id}>
                      <TableCell className="text-xs">
                        {format(new Date(s.created_at), "dd MMM yyyy, HH:mm")}
                      </TableCell>
                      <TableCell>
                        <div className="text-sm font-medium">
                          {emp ? `${emp.first_name} ${emp.last_name}` : "—"}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {emp?.employee_code} {emp?.employment_type ? `· ${emp.employment_type}` : ""}
                        </div>
                      </TableCell>
                      <TableCell>
                        <span className="text-xs font-medium">{s.action_type}</span>
                      </TableCell>
                      <TableCell>
                        {isLock ? (
                          <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100">
                            <Lock className="mr-1 h-3 w-3" /> Locked (Absconding)
                          </Badge>
                        ) : (
                          <Badge className="bg-slate-100 text-slate-500 hover:bg-slate-100">
                            <Ban className="mr-1 h-3 w-3" /> Forfeited
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right font-mono">
                        {isLock ? `₹${paiseToRupees(s.amount_paise)}` : (
                          <span>
                            <span className="line-through text-slate-400 mr-2">₹{paiseToRupees(s.amount_paise)}</span>
                            <span className="text-red-600 font-semibold">₹0</span>
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-[240px] truncate">
                        {s.notes ?? "—"}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
