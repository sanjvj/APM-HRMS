import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AsyncBoundary } from "@/components/common/AsyncBoundary";
import { useEmployees } from "@/features/employees";
import {
  useAttendanceConfig,
  useCompensatePermission,
  useDecidePermission,
  usePermissions,
} from "@/features/attendance";
import { useModulePermissions } from "@/features/auth";
import { formatDateIST } from "@/lib/format";
import { toast } from "sonner";

const STATUS_TONE: Record<string, string> = {
  PENDING: "bg-amber-500 text-white hover:bg-amber-500",
  APPROVED: "bg-emerald-600 text-white hover:bg-emerald-600",
  REJECTED: "bg-destructive text-destructive-foreground hover:bg-destructive",
  CANCELLED: "bg-muted text-muted-foreground hover:bg-muted",
  WITHDRAWN: "bg-muted text-muted-foreground hover:bg-muted",
};

function defaultRange() {
  const today = new Date();
  const start = new Date(today);
  start.setDate(today.getDate() - 30);
  return { from: start.toISOString().slice(0, 10), to: today.toISOString().slice(0, 10) };
}

export default function PermissionsList() {
  const { t } = useTranslation(["attendance", "common"]);
  const { can } = useModulePermissions("attendance");
  const canApprove = can("approve");
  const range = useMemo(defaultRange, []);
  const [fromDate, setFromDate] = useState(range.from);
  const [toDate, setToDate] = useState(range.to);

  const cfgQ = useAttendanceConfig();
  const empsQ = useEmployees();
  const permsQ = usePermissions({ fromDate, toDate });
  const decide = useDecidePermission();
  const compensate = useCompensatePermission();

  const empMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const e of empsQ.data ?? []) m.set(e.id, `${e.first_name} ${e.last_name} (${e.employee_code})`);
    return m;
  }, [empsQ.data]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">{t("attendance:permissions.title")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("attendance:permissions.subtitle", {
            min: cfgQ.data?.permission_min_minutes ?? 30,
            max: cfgQ.data?.permission_max_minutes ?? 120,
          })}
        </p>
      </div>

      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2 md:grid-cols-3">
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">{t("attendance:filters.from")}</label>
            <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">{t("attendance:filters.to")}</label>
            <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <AsyncBoundary
          isLoading={permsQ.isLoading}
          isError={permsQ.isError}
          data={permsQ.data}
          isEmpty={(d) => d.length === 0}
          emptyFallback={
            <div className="p-10 text-center text-sm text-muted-foreground">{t("attendance:permissions.empty")}</div>
          }
        >
          {(rows) => (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("attendance:table.date")}</TableHead>
                  <TableHead>{t("attendance:table.employee")}</TableHead>
                  <TableHead className="text-right">{t("attendance:table.lateMin")}</TableHead>
                  <TableHead>{t("attendance:table.status")}</TableHead>
                  <TableHead>{t("attendance:permissions.compensated")}</TableHead>
                  <TableHead className="text-right">{t("common:fields.actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="whitespace-nowrap">{formatDateIST(p.log_date)}</TableCell>
                    <TableCell className="text-sm">{empMap.get(p.employee_id) ?? "—"}</TableCell>
                    <TableCell className="text-right">{p.late_minutes}</TableCell>
                    <TableCell><Badge className={STATUS_TONE[p.status] ?? ""}>{t(`common:status.${p.status}`, p.status)}</Badge></TableCell>
                    <TableCell>
                      {p.compensated ? (
                        <Badge className="bg-emerald-600 text-white">{t("attendance:permissions.yesOn", { date: p.compensated_on ? formatDateIST(p.compensated_on) : "" })}</Badge>
                      ) : (
                        <Badge variant="outline">{t("attendance:permissions.no")}</Badge>
                      )}
                    </TableCell>
                    <TableCell className="space-x-2 text-right">
                      {canApprove && p.status === "PENDING" && (
                        <>
                          <Button size="sm" variant="outline" disabled={decide.isPending} onClick={async () => {
                            try { await decide.mutateAsync({ id: p.id, decision: "APPROVED" }); toast.success(t("attendance:permissions.approved")); }
                            catch (e) { toast.error((e as Error).message); }
                          }}>{t("common:actions.approve")}</Button>
                          <Button size="sm" variant="ghost" disabled={decide.isPending} onClick={async () => {
                            try { await decide.mutateAsync({ id: p.id, decision: "REJECTED" }); toast.success(t("attendance:permissions.rejected")); }
                            catch (e) { toast.error((e as Error).message); }
                          }}>{t("common:actions.reject")}</Button>
                        </>
                      )}
                      {!p.compensated && p.status !== "REJECTED" && (
                        <Button size="sm" disabled={compensate.isPending} onClick={async () => {
                          try { await compensate.mutateAsync({ id: p.id }); toast.success(t("attendance:permissions.markedCompensated")); }
                          catch (e) { toast.error((e as Error).message); }
                        }}>{t("attendance:permissions.markCompensated")}</Button>
                      )}
                    </TableCell>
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
