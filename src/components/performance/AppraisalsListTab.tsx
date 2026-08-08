import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Search, Trash2, X } from "lucide-react";
import { appraisalsApi, type AppraisalStatus, type AppraisalWithEmployee } from "@/api/appraisals";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { useHasRole } from "@/features/auth/useRoles";
import { useToast } from "@/hooks/use-toast";

const STATUS_TONE: Record<AppraisalStatus, string> = {
  PENDING: "bg-amber-100 text-amber-800 border-amber-200",
  APPROVED: "bg-emerald-100 text-emerald-800 border-emerald-200",
  REJECTED: "bg-rose-100 text-rose-800 border-rose-200",
  CANCELLED: "bg-slate-100 text-slate-700 border-slate-200",
  WITHDRAWN: "bg-slate-100 text-slate-700 border-slate-200",
};

interface Props {
  mineOnly?: boolean;
}

export function AppraisalsListTab({ mineOnly = false }: Props) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const isMD = useHasRole("MD");
  const isHR = useHasRole("HR");
  const canManage = !mineOnly && (isMD || isHR);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<AppraisalStatus | "ALL">("ALL");
  const [cycleFilter, setCycleFilter] = useState("");

  const listQ = useQuery({
    queryKey: ["appraisals", mineOnly ? "mine" : "all"],
    queryFn: () => (mineOnly ? appraisalsApi.listMine() : appraisalsApi.list()),
  });

  const rows = listQ.data ?? [];
  const cycles = useMemo(
    () => Array.from(new Set(rows.map((r) => r.cycle))).sort().reverse(),
    [rows],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter !== "ALL" && r.status !== statusFilter) return false;
      if (cycleFilter && r.cycle !== cycleFilter) return false;
      if (!q) return true;
      return (
        r.employee_name.toLowerCase().includes(q) ||
        r.employee_code.toLowerCase().includes(q) ||
        (r.reviewer_name ?? "").toLowerCase().includes(q)
      );
    });
  }, [rows, search, statusFilter, cycleFilter]);

  const approveM = useMutation({
    mutationFn: (id: string) => appraisalsApi.approve(id),
    onSuccess: () => {
      toast({ title: "Approved" });
      qc.invalidateQueries({ queryKey: ["appraisals"] });
    },
    onError: (e: Error) => toast({ title: "Failed", description: e.message, variant: "destructive" }),
  });
  const rejectM = useMutation({
    mutationFn: (id: string) => appraisalsApi.reject(id),
    onSuccess: () => {
      toast({ title: "Rejected" });
      qc.invalidateQueries({ queryKey: ["appraisals"] });
    },
    onError: (e: Error) => toast({ title: "Failed", description: e.message, variant: "destructive" }),
  });
  const deleteM = useMutation({
    mutationFn: (id: string) => appraisalsApi.remove(id),
    onSuccess: () => {
      toast({ title: "Deleted" });
      qc.invalidateQueries({ queryKey: ["appraisals"] });
    },
    onError: (e: Error) => toast({ title: "Failed", description: e.message, variant: "destructive" }),
  });

  return (
    <div className="space-y-4">
      {!mineOnly && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search employee or reviewer…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-64 pl-8"
            />
          </div>
          <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as AppraisalStatus | "ALL")}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All statuses</SelectItem>
              <SelectItem value="PENDING">Pending</SelectItem>
              <SelectItem value="APPROVED">Approved</SelectItem>
              <SelectItem value="REJECTED">Rejected</SelectItem>
            </SelectContent>
          </Select>
          <Select value={cycleFilter || "ALL"} onValueChange={(v) => setCycleFilter(v === "ALL" ? "" : v)}>
            <SelectTrigger className="w-40">
              <SelectValue placeholder="All cycles" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All cycles</SelectItem>
              {cycles.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      <div className="overflow-x-auto rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              {!mineOnly && <TableHead>Employee</TableHead>}
              <TableHead>Cycle</TableHead>
              <TableHead>Rating</TableHead>
              <TableHead>Reviewer</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Summary</TableHead>
              {canManage && <TableHead className="text-right">Actions</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {listQ.isLoading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell colSpan={7}>
                    <Skeleton className="h-6 w-full" />
                  </TableCell>
                </TableRow>
              ))
            ) : filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="py-8 text-center text-sm text-muted-foreground">
                  No appraisals yet.
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((r: AppraisalWithEmployee) => (
                <TableRow key={r.id}>
                  {!mineOnly && (
                    <TableCell>
                      <div className="font-medium">{r.employee_name}</div>
                      <div className="text-xs text-muted-foreground">{r.employee_code}</div>
                    </TableCell>
                  )}
                  <TableCell>{r.cycle}</TableCell>
                  <TableCell>{r.rating ?? "—"}</TableCell>
                  <TableCell>{r.reviewer_name ?? "—"}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className={STATUS_TONE[r.status]}>
                      {r.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="max-w-md">
                    <div className="line-clamp-2 text-sm text-muted-foreground">{r.summary ?? "—"}</div>
                  </TableCell>
                  {canManage && (
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        {isMD && r.status === "PENDING" && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => approveM.mutate(r.id)}
                              disabled={approveM.isPending}
                            >
                              <Check className="mr-1 h-3.5 w-3.5" /> Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => rejectM.mutate(r.id)}
                              disabled={rejectM.isPending}
                            >
                              <X className="mr-1 h-3.5 w-3.5" /> Reject
                            </Button>
                          </>
                        )}
                        {(isMD || isHR) && (
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => {
                              if (confirm("Delete this appraisal?")) deleteM.mutate(r.id);
                            }}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
