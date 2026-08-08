import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AsyncBoundary } from "@/components/common/AsyncBoundary";
import { OptionsSelect } from "@/components/common/OptionsSelect";
import { useEmployees } from "@/features/employees";
import { useModulePermissions } from "@/features/auth";
import {
  useNrCycleAction,
  useNrCycles,
  useRecomputeNrEligibility,
} from "@/features/leave";
import { formatDateIST } from "@/lib/format";
import { toast } from "sonner";

const STATE_TONE: Record<string, string> = {
  ELIGIBLE: "bg-blue-600 text-white hover:bg-blue-600",
  ENTITLEMENT_LEAVE: "bg-primary text-primary-foreground hover:bg-primary",
  BREATHING: "bg-amber-500 text-white hover:bg-amber-500",
  RETURNED: "bg-emerald-600 text-white hover:bg-emerald-600",
  UNAPPROVED: "bg-destructive text-destructive-foreground hover:bg-destructive",
  ABSCONDED: "bg-destructive text-destructive-foreground hover:bg-destructive",
};

export default function NrEntitlementsPage() {
  const { t } = useTranslation(["leaves", "common"]);
  const { can } = useModulePermissions("leaves");
  const canManage = can("approve") || can("create");
  const empsQ = useEmployees();
  const [employeeId, setEmployeeId] = useState<string>("ALL");
  const [startDate, setStartDate] = useState<Record<string, string>>({});
  const [returnDate, setReturnDate] = useState<Record<string, string>>({});

  const cyclesQ = useNrCycles(employeeId === "ALL" ? undefined : employeeId);
  
  const recompute = useRecomputeNrEligibility();
  const action = useNrCycleAction();

  const empMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const e of empsQ.data ?? []) m.set(e.id, `${e.first_name} ${e.last_name} (${e.employee_code})`);
    return m;
  }, [empsQ.data]);

  const employeeOptions = useMemo(
    () => (empsQ.data ?? [])
      .filter((e) => e.employment_type === "NR")
      .map((e) => ({ value: e.id, label: `${e.first_name} ${e.last_name} (${e.employee_code})` })),
    [empsQ.data],
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">{t("nr.title")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("nr.subtitle")}</p>
      </div>

      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2 md:grid-cols-3">
          <div className="space-y-1 md:col-span-2">
            <label className="text-xs text-muted-foreground">{t("nr.nrEmployee")}</label>
            <OptionsSelect
              value={employeeId}
              onValueChange={setEmployeeId}
              options={employeeOptions}
              isLoading={empsQ.isLoading}
              isError={empsQ.isError}
              leading={{ value: "ALL", label: t("nr.allNrEmployees") }}
              placeholder={t("nr.filterByEmployee")}
            />
          </div>
          {canManage && employeeId !== "ALL" && (
            <div className="flex items-end">
              <Button
                disabled={recompute.isPending}
                onClick={async () => {
                  try {
                    const r = await recompute.mutateAsync(employeeId);
                    toast.success(t("nr.recomputed", { days: r.worked_days }));
                  } catch (e) { toast.error((e as Error).message); }
                }}
              >{t("nr.recompute")}</Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <div className="border-b p-4 text-sm font-medium">{t("nr.cyclesTitle")}</div>
        <AsyncBoundary
          isLoading={cyclesQ.isLoading}
          isError={cyclesQ.isError}
          data={cyclesQ.data}
          isEmpty={(d) => d.length === 0}
          emptyFallback={<div className="p-10 text-center text-sm text-muted-foreground">{t("nr.cyclesEmpty")}</div>}
        >
          {(rows) => (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("nr.table.employee")}</TableHead>
                  <TableHead>{t("nr.table.tier")}</TableHead>
                  <TableHead>{t("nr.table.state")}</TableHead>
                  <TableHead>{t("nr.table.entitlement")}</TableHead>
                  <TableHead>{t("nr.table.breathing")}</TableHead>
                  <TableHead>{t("nr.table.leaveWindow")}</TableHead>
                  <TableHead>{t("nr.table.actualReturn")}</TableHead>
                  <TableHead>{t("nr.table.appraisal")}</TableHead>
                  {canManage && <TableHead className="text-right">{t("nr.table.actions")}</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="text-sm">{empMap.get(c.employee_id) ?? "—"}</TableCell>
                    <TableCell>{t("nr.tierDays", { n: c.tier })}</TableCell>
                    <TableCell><Badge className={STATE_TONE[c.state] ?? ""}>{t(`common:status.${c.state}`, c.state)}</Badge></TableCell>
                    <TableCell>{t("nr.days", { count: c.entitlement_days })}</TableCell>
                    <TableCell>{c.breathing_used} / {c.breathing_days}</TableCell>
                    <TableCell className="text-xs">
                      {c.leave_start_date ? `${formatDateIST(c.leave_start_date)} → ${formatDateIST(c.leave_end_date!)}` : "—"}
                      {c.expected_return_date && (
                        <div className="text-muted-foreground">{t("nr.expectedReturn", { date: formatDateIST(c.expected_return_date) })}</div>
                      )}
                    </TableCell>
                    <TableCell className="text-xs">{c.actual_return_date ? formatDateIST(c.actual_return_date) : "—"}</TableCell>
                    <TableCell>{c.appraisal_delayed ? <Badge variant="destructive">{t("nr.appraisal.delayed")}</Badge> : <Badge variant="outline">{t("nr.appraisal.onTrack")}</Badge>}</TableCell>
                    {canManage && (
                      <TableCell className="space-y-2 text-right">
                        {c.state === "ELIGIBLE" && (
                          <div className="flex items-center justify-end gap-2">
                            <Input
                              type="date"
                              className="h-8 w-[140px]"
                              value={startDate[c.id] ?? ""}
                              onChange={(e) => setStartDate((s) => ({ ...s, [c.id]: e.target.value }))}
                            />
                            <Button
                              size="sm"
                              disabled={action.isPending || !startDate[c.id]}
                              onClick={async () => {
                                try { await action.mutateAsync({ kind: "start", cycleId: c.id, startDate: startDate[c.id] }); toast.success(t("nr.toasts.leaveStarted")); }
                                catch (e) { toast.error((e as Error).message); }
                              }}
                            >{t("nr.startLeave")}</Button>
                          </div>
                        )}
                        {c.state === "ENTITLEMENT_LEAVE" && (
                          <div className="flex items-center justify-end gap-2">
                            <Input
                              type="date"
                              className="h-8 w-[140px]"
                              value={returnDate[c.id] ?? ""}
                              onChange={(e) => setReturnDate((s) => ({ ...s, [c.id]: e.target.value }))}
                            />
                            <Button
                              size="sm"
                              disabled={action.isPending || !returnDate[c.id]}
                              onClick={async () => {
                                try { await action.mutateAsync({ kind: "return", cycleId: c.id, returnDate: returnDate[c.id] }); toast.success(t("nr.toasts.returnRecorded")); }
                                catch (e) { toast.error((e as Error).message); }
                              }}
                            >{t("nr.recordReturn")}</Button>
                          </div>
                        )}
                        {(c.state === "ENTITLEMENT_LEAVE" || c.state === "UNAPPROVED") && (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={action.isPending}
                            onClick={async () => {
                              try { await action.mutateAsync({ kind: "abscond", cycleId: c.id }); toast.success(t("nr.toasts.abscondMarked")); }
                              catch (e) { toast.error((e as Error).message); }
                            }}
                          >{t("nr.markAbscond")}</Button>
                        )}
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </AsyncBoundary>
      </Card>

    </div>
  );
}
