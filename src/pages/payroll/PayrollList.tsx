import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Loader2, Play, Receipt, IndianRupee } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AsyncBoundary } from "@/components/common/AsyncBoundary";
import { ProcessPayrollDialog } from "@/components/payroll/ProcessPayrollDialog";
import { PayslipDialog } from "@/components/payroll/PayslipDialog";
import { toast } from "@/hooks/use-toast";
import {
  useMarkPayrollPaid,
  usePayrollList,
} from "@/features/payroll";
import { useCurrentEmployee, useModulePermissions } from "@/features/auth";
import { formatDateIST, paiseToRupees } from "@/lib/format";

const STATUS_TONE: Record<string, string> = {
  DRAFT: "bg-muted text-muted-foreground hover:bg-muted",
  PROCESSED: "bg-amber-500 text-white hover:bg-amber-500",
  PAID: "bg-emerald-600 text-white hover:bg-emerald-600",
  ON_HOLD: "bg-orange-500 text-white hover:bg-orange-500",
  FAILED: "bg-destructive text-destructive-foreground hover:bg-destructive",
};

export default function PayrollList() {
  const { t } = useTranslation(["payroll", "common"]);
  const MONTHS = t("months", { returnObjects: true }) as string[];
  const { can, isSuperAdmin, roles } = useModulePermissions("payroll");
  const canRun = isSuperAdmin || roles.includes("MANAGER") || can("create");
  const canMarkPaid = canRun;
  const meQ = useCurrentEmployee();

  const now = new Date();
  const [year, setYear] = useState<number>(now.getFullYear());
  const [month, setMonth] = useState<number | "all">(now.getMonth() + 1);
  const [processOpen, setProcessOpen] = useState(false);
  const [payslipId, setPayslipId] = useState<string | null>(null);

  const filters = useMemo(
    () => ({
      year,
      ...(month === "all" ? {} : { month }),
    }),
    [year, month],
  );

  const listQ = usePayrollList(filters);
  const markPaid = useMarkPayrollPaid();

  const yearsOptions = useMemo(() => {
    const cur = now.getFullYear();
    return [cur, cur - 1, cur - 2];
  }, [now]);

  const handleMarkPaid = async (id: string) => {
    try {
      await markPaid.mutateAsync(id);
      toast({ title: t("toasts.markedPaid") });
    } catch (err) {
      toast({
        variant: "destructive",
        title: t("toasts.couldNotMarkPaid"),
        description: err instanceof Error ? err.message : t("common:errors.unknown"),
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 page-title">
            <IndianRupee className="h-6 w-6 text-primary" /> {t("title")}
          </h1>
          <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
        {canRun && (
          <Button onClick={() => setProcessOpen(true)} className="gap-1">
            <Play className="h-4 w-4" /> {t("runPayroll")}
          </Button>
        )}
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-end gap-3 p-4">
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted-foreground">{t("filters.year")}</label>
            <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
              <SelectTrigger className="w-[120px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                {yearsOptions.map((y) => (
                  <SelectItem key={y} value={String(y)}>{y}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted-foreground">{t("filters.month")}</label>
            <Select value={String(month)} onValueChange={(v) => setMonth(v === "all" ? "all" : Number(v))}>
              <SelectTrigger className="w-[140px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("filters.allMonths")}</SelectItem>
                {MONTHS.map((m, i) => (
                  <SelectItem key={m} value={String(i + 1)}>{m}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <AsyncBoundary
            isLoading={listQ.isLoading}
            isError={listQ.isError}
            error={listQ.error}
            data={listQ.data}
            isEmpty={(d) => !d?.length}
            emptyFallback={
              <div className="p-6 text-center text-sm text-muted-foreground">
                {t("table.empty")}
              </div>
            }
          >
            {(rows) => (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("table.employee")}</TableHead>
                  <TableHead>{t("table.period")}</TableHead>
                  <TableHead className="text-right">{t("table.gross")}</TableHead>
                  <TableHead className="text-right">{t("table.deductions")}</TableHead>
                  <TableHead className="text-right">{t("table.net")}</TableHead>
                  <TableHead>{t("table.status")}</TableHead>
                  <TableHead>{t("table.processed")}</TableHead>
                  <TableHead className="text-right">{t("table.actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => {
                  const emp = row.employees;
                  const name = emp ? `${emp.first_name} ${emp.last_name}` : "—";
                  return (
                    <TableRow key={row.id}>
                      <TableCell>
                        <div className="font-medium">{name}</div>
                        <div className="text-xs text-muted-foreground">{emp?.employee_code}</div>
                      </TableCell>
                      <TableCell>
                        {MONTHS[row.period_month - 1]} {row.period_year}
                      </TableCell>
                      <TableCell className="text-right">{paiseToRupees(row.gross_paise)}</TableCell>
                      <TableCell className="text-right">{paiseToRupees(row.deductions_paise)}</TableCell>
                      <TableCell className="text-right font-semibold">{paiseToRupees(row.net_paise)}</TableCell>
                      <TableCell>
                        <Badge className={STATUS_TONE[row.status] ?? ""}>{t(`common:status.${row.status}`, row.status)}</Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDateIST(row.processed_at ?? row.created_at)}
                      </TableCell>
                      <TableCell className="space-x-1 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          className="gap-1"
                          onClick={() => setPayslipId(row.id)}
                        >
                          <Receipt className="h-3.5 w-3.5" /> {t("table.view")}
                        </Button>
                        {canMarkPaid && row.status === "PROCESSED" && (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={markPaid.isPending}
                            onClick={() => handleMarkPaid(row.id)}
                          >
                            {markPaid.isPending ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              t("table.markPaid")
                            )}
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            )}
          </AsyncBoundary>
        </CardContent>
      </Card>

      {canRun && (
        <ProcessPayrollDialog
          open={processOpen}
          onOpenChange={setProcessOpen}
          defaultYear={year}
          defaultMonth={month === "all" ? now.getMonth() + 1 : month}
          onProcessed={(id) => {
            setProcessOpen(false);
            setPayslipId(id);
          }}
        />
      )}
      <PayslipDialog id={payslipId} onClose={() => setPayslipId(null)} />
    </div>
  );
}
