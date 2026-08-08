import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { AlertTriangle, CalendarRange, CheckCircle2, Loader2, Plus, ShieldAlert, Undo2, Users, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AsyncBoundary } from "@/components/common/AsyncBoundary";
import { OptionsSelect } from "@/components/common/OptionsSelect";
import { ApplyLeaveDialog } from "@/components/leave/ApplyLeaveDialog";
import { OnboardingGateBanner } from "@/components/onboarding/OnboardingGateBanner";
import { ProfileCompletionBanner } from "@/components/common/ProfileCompletionBanner";
import { toast } from "@/hooks/use-toast";
import {
  useAppealLeave,
  useCancelLeave,
  useDecideLeave,
  useLeaveRequestsFull,
  useLeaveTypes,
} from "@/features/leave";
import { useEmployees } from "@/features/employees";
import { useCurrentEmployee, useModulePermissions } from "@/features/auth";
import { formatDateIST } from "@/lib/format";
import type { LeaveScope } from "@/api/leave";
import type { RequestStatus } from "@/types/domain";

const STATUS_TONE: Record<string, string> = {
  PENDING: "bg-amber-500 text-white hover:bg-amber-500",
  APPROVED: "bg-emerald-600 text-white hover:bg-emerald-600",
  REJECTED: "bg-destructive text-destructive-foreground hover:bg-destructive",
  CANCELLED: "bg-slate-200 text-slate-700 hover:bg-slate-200 dark:bg-slate-700 dark:text-slate-100",
  WITHDRAWN: "bg-slate-200 text-slate-700 hover:bg-slate-200 dark:bg-slate-700 dark:text-slate-100",
};

export default function LeavesList() {
  const { t } = useTranslation(["leaves", "common"]);
  const { can, roles } = useModulePermissions("leaves");
  const isMD = roles.includes("MD");
  const isHR = roles.includes("HR");
  const isApproverRole = roles.includes("MANAGER") || roles.includes("LEADER") || roles.includes("SUPERVISOR") || isMD;
  const meQ = useCurrentEmployee();

  const scopes: { value: LeaveScope; label: string }[] = [
    { value: "self", label: t("scopes.self") },
    ...(isApproverRole ? [{ value: "queue" as const, label: t("scopes.queue", "My approval queue") }] : []),
    ...(isMD ? [{ value: "override" as const, label: t("scopes.override", "Override queue") }] : []),
    ...(isMD || isHR ? [{ value: "all" as const, label: isHR && !isMD ? t("scopes.allReadOnly", "All (HR records)") : t("scopes.all") }] : []),
  ];
  const defaultScope: LeaveScope = isApproverRole ? "queue" : isHR ? "all" : "self";
  const [scope, setScope] = useState<LeaveScope>(defaultScope);
  const [status, setStatus] = useState<RequestStatus | "ALL">("ALL");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [applyOpen, setApplyOpen] = useState(false);

  const leavesQ = useLeaveRequestsFull({
    scope,
    status: status === "ALL" ? undefined : status,
    fromDate: fromDate || undefined,
    toDate: toDate || undefined,
  });
  const employeesQ = useEmployees();
  const typesQ = useLeaveTypes();
  const decideMut = useDecideLeave();
  const cancelMut = useCancelLeave();
  const appealMut = useAppealLeave();

  const readOnly = leavesQ.data?.read_only ?? false;
  const rows = leavesQ.data?.data ?? [];

  const empMap = useMemo(() => {
    const map = new Map<string, { name: string; code: string }>();
    for (const e of employeesQ.data ?? []) {
      map.set(e.id, { name: `${e.first_name} ${e.last_name}`, code: e.employee_code });
    }
    return map;
  }, [employeesQ.data]);

  const typeLabel = useMemo(() => {
    const m = new Map((typesQ.data ?? []).map((tt) => [tt.value, tt.label]));
    return (v: string) => m.get(v) ?? v;
  }, [typesQ.data]);

  async function decide(id: string, decision: "APPROVED" | "REJECTED", override = false) {
    const comment = decision === "REJECTED"
      ? window.prompt(t("prompts.rejectionReason")) ?? undefined
      : undefined;
    try {
      const res = await decideMut.mutateAsync({ id, decision, comment, override });
      toast({
        title: decision === "APPROVED" ? t("toasts.approvedTitle") : t("toasts.rejectedTitle"),
        description: decision === "APPROVED"
          ? t("toasts.approvedDesc", { count: (res as unknown as { attendanceUpdated?: number })?.attendanceUpdated ?? 0 })
          : t("toasts.rejectedDesc"),
      });
    } catch (err) {
      toast({ title: t("toasts.couldNotUpdate"), description: (err as Error).message, variant: "destructive" });
    }
  }

  async function doCancel(id: string) {
    if (!window.confirm(t("prompts.confirmCancel"))) return;
    try {
      await cancelMut.mutateAsync(id);
      toast({ title: t("toasts.cancelled") });
    } catch (err) {
      toast({ title: t("toasts.couldNotCancel"), description: (err as Error).message, variant: "destructive" });
    }
  }

  async function doAppeal(id: string) {
    const reason = window.prompt(t("prompts.appealReason", "Why should this be reconsidered?"));
    if (reason === null) return;
    try {
      await appealMut.mutateAsync({ id, reason });
      toast({ title: t("toasts.appealed", "Appeal sent to the next tier") });
    } catch (err) {
      toast({ title: t("toasts.couldNotAppeal", "Couldn't submit appeal"), description: (err as Error).message, variant: "destructive" });
    }
  }

  return (
    <div className="space-y-6">
      <OnboardingGateBanner />
      <ProfileCompletionBanner />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">{t("title")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
        {can("create") && (
          <Button onClick={() => setApplyOpen(true)}>
            <Plus className="mr-2 h-4 w-4" /> {t("applyLeave")}
          </Button>
        )}
      </div>

      {scopes.length > 1 && (
        <Tabs value={scope} onValueChange={(v) => setScope(v as LeaveScope)}>
          <TabsList>
            {scopes.map((s) => (
              <TabsTrigger key={s.value} value={s.value}>{s.label}</TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      )}

      {scope === "override" && (
        <Alert>
          <ShieldAlert className="h-4 w-4" />
          <AlertTitle>MD Override queue</AlertTitle>
          <AlertDescription>
            You are viewing every pending leave in the organisation. Use "Override Approve" only when the direct manager is unavailable — this bypasses the normal hierarchy.
          </AlertDescription>
        </Alert>
      )}

      {scope === "all" && isHR && !isMD && (
        <Alert>
          <Users className="h-4 w-4" />
          <AlertTitle>HR records view</AlertTitle>
          <AlertDescription>
            HR receives leave decisions for records only. Approvals are handled strictly by the reporting hierarchy (Supervisor → Manager → Leader → MD).
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">{t("filters.from")}</label>
            <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">{t("filters.to")}</label>
            <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </div>
          <div className="space-y-1 md:col-span-2">
            <label className="text-xs text-muted-foreground">{t("filters.status")}</label>
            <OptionsSelect
              value={status}
              onValueChange={(v) => setStatus(v as RequestStatus | "ALL")}
              options={[
                { value: "PENDING", label: t("common:status.PENDING") },
                { value: "APPROVED", label: t("common:status.APPROVED") },
                { value: "REJECTED", label: t("common:status.REJECTED") },
                { value: "CANCELLED", label: t("common:status.CANCELLED") },
              ]}
              leading={{ value: "ALL", label: t("filters.allStatuses") }}
              placeholder={t("filters.status")}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <AsyncBoundary
          isLoading={leavesQ.isLoading}
          isError={leavesQ.isError}
          data={rows}
          isEmpty={(d) => d.length === 0}
          emptyFallback={
            <div className="flex flex-col items-center gap-2 p-10 text-center text-sm text-muted-foreground">
              <CalendarRange className="h-8 w-8" />
              <div>{t("table.empty")}</div>
            </div>
          }
        >
          {(list) => (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("table.employee")}</TableHead>
                  <TableHead>{t("table.type")}</TableHead>
                  <TableHead>{t("table.from")}</TableHead>
                  <TableHead>{t("table.to")}</TableHead>
                  <TableHead className="text-right">{t("table.days")}</TableHead>
                  <TableHead>{t("table.status")}</TableHead>
                  <TableHead className="text-right">{t("table.actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.map((r) => {
                  const emp = empMap.get(r.employee_id);
                  const myEmpId = meQ.data?.id;
                  const isOwner = myEmpId === r.employee_id;
                  const isMyQueue = !!myEmpId && (r.approver_id === myEmpId || r.escalated_to_id === myEmpId);
                  const canDecideRow = !readOnly && r.status === "PENDING" && !isOwner && (
                    isMyQueue || (isMD && scope === "override")
                  );
                  const overrideMode = isMD && scope === "override" && !isMyQueue;
                  const canCancelRow = isOwner && r.status === "PENDING";
                  const withinAppealWindow =
                    r.status === "REJECTED"
                    && (r.escalation_level ?? 0) === 0
                    && !!r.appeal_deadline
                    && new Date(r.appeal_deadline as string).getTime() > Date.now();
                  const canAppeal = isOwner && withinAppealWindow;

                  return (
                    <TableRow key={r.id}>
                      <TableCell>
                        <div className="font-medium">{emp?.name ?? "—"}</div>
                        {emp && <div className="font-mono text-xs text-muted-foreground">{emp.code}</div>}
                      </TableCell>
                      <TableCell className="text-sm">{typeLabel(r.leave_type)}</TableCell>
                      <TableCell className="whitespace-nowrap">{formatDateIST(r.start_date)}</TableCell>
                      <TableCell className="whitespace-nowrap">{formatDateIST(r.end_date)}</TableCell>
                      <TableCell className="text-right tabular-nums">{Number(r.days)}</TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-1">
                          <Badge className={STATUS_TONE[r.status] ?? ""}>{t(`common:status.${r.status}`, r.status) as string}</Badge>
                          {(r.escalation_level ?? 0) > 0 && (
                            <Badge variant="outline" className="text-[10px]">
                              {r.escalation_level === 2 ? "MD Override" : "Appealed"}
                            </Badge>
                          )}
                          {r.coverage_flag && (
                            <Badge variant="outline" className="border-amber-500 text-amber-700 text-[10px]">
                              <AlertTriangle className="mr-1 h-3 w-3" /> Coverage impact
                            </Badge>
                          )}
                        </div>
                        {r.approver_comment && (
                          <div className="mt-1 text-xs text-muted-foreground line-clamp-2">{r.approver_comment}</div>
                        )}
                        {r.coverage_flag && (
                          <div className="mt-1 text-xs text-amber-700">
                            3+ teammates at the same outlet are already off on these dates.
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          {canDecideRow && (
                            <>
                              <Button
                                size="sm"
                                variant={overrideMode ? "default" : "outline"}
                                onClick={() => decide(r.id, "APPROVED", overrideMode)}
                                disabled={decideMut.isPending}
                              >
                                <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                                {overrideMode ? "Override Approve" : t("table.approve")}
                              </Button>
                              <Button size="sm" variant="outline" onClick={() => decide(r.id, "REJECTED", overrideMode)}
                                disabled={decideMut.isPending}>
                                <XCircle className="mr-1 h-3.5 w-3.5" /> {t("table.reject")}
                              </Button>
                            </>
                          )}
                          {canAppeal && (
                            <Button size="sm" variant="outline" onClick={() => doAppeal(r.id)} disabled={appealMut.isPending}>
                              <Undo2 className="mr-1 h-3.5 w-3.5" /> Appeal
                            </Button>
                          )}
                          {canCancelRow && (
                            <Button size="sm" variant="ghost" onClick={() => doCancel(r.id)}
                              disabled={cancelMut.isPending}>
                              {cancelMut.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : t("table.cancel")}
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </AsyncBoundary>
      </Card>

      <ApplyLeaveDialog open={applyOpen} onOpenChange={setApplyOpen} />
    </div>
  );
}
