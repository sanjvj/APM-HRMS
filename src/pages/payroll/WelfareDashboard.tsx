import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { HandCoins, Plus, TrendingUp, TrendingDown, Wallet, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AsyncBoundary } from "@/components/common/AsyncBoundary";
import { useWelfareSummary, useWelfarePayouts, useCreateWelfarePayout, useDeleteWelfarePayout } from "@/features/payroll";
import { useEmployees } from "@/features/employees";
import { useModulePermissions } from "@/features/auth";
import { OptionsSelect } from "@/components/common/OptionsSelect";
import { paiseToRupees, formatDateIST } from "@/lib/format";
import { toast } from "sonner";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from "recharts";

const SOURCE_TONE: Record<string, string> = {
  LATE: "bg-amber-500 text-white",
  SHORT_WORK: "bg-orange-500 text-white",
  DISCIPLINARY: "bg-destructive text-destructive-foreground",
  ABSCOND_FORFEIT: "bg-red-700 text-white",
  OTHER: "bg-muted text-muted-foreground",
};

export default function WelfareDashboard() {
  const { t } = useTranslation("payroll");
  const MONTHS = t("months", { returnObjects: true }) as string[];
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState<number | "all">("all");
  const filters = useMemo(() => ({ year, ...(month === "all" ? {} : { month }) }), [year, month]);

  const summaryQ = useWelfareSummary(filters);
  const payoutsQ = useWelfarePayouts(filters);
  const empsQ = useEmployees({ status: "ACTIVE" });
  const createPayout = useCreateWelfarePayout();
  const deletePayout = useDeleteWelfarePayout();
  const { isSuperAdmin, roles } = useModulePermissions("payroll");
  const isAdmin = isSuperAdmin || roles.includes("MANAGER");

  const years = [now.getFullYear(), now.getFullYear() - 1, now.getFullYear() - 2];

  const [open, setOpen] = useState(false);
  const [pDate, setPDate] = useState(new Date().toISOString().slice(0, 10));
  const [pAmt, setPAmt] = useState("");
  const [pPurpose, setPPurpose] = useState("");
  const [pBenef, setPBenef] = useState<string>("");
  const [pName, setPName] = useState("");
  const [pNotes, setPNotes] = useState("");

  const empOptions = useMemo(
    () => (empsQ.data ?? []).map((e) => ({ value: e.id, label: `${e.first_name} ${e.last_name} (${e.employee_code})` })),
    [empsQ.data],
  );

  // Chart: month-wise collected vs paid out (for selected year)
  const chartData = useMemo(() => {
    const collected = new Array(12).fill(0);
    const paidOut = new Array(12).fill(0);
    for (const e of summaryQ.data?.entries ?? []) {
      if (e.period_year === year) collected[e.period_month - 1] += Number(e.amount_paise) / 100;
    }
    for (const p of payoutsQ.data?.entries ?? []) {
      const d = new Date(p.payout_date);
      if (d.getFullYear() === year) paidOut[d.getMonth()] += Number(p.amount_paise) / 100;
    }
    return MONTHS.map((m, i) => ({ month: m.slice(0, 3), collected: collected[i], paidOut: paidOut[i] }));
  }, [summaryQ.data, payoutsQ.data, year, MONTHS]);

  // Daily breakdown (when a month is selected)
  const dailyData = useMemo(() => {
    if (month === "all") return [];
    const map = new Map<string, { date: string; collected: number; paidOut: number }>();
    for (const e of summaryQ.data?.entries ?? []) {
      const d = e.created_at.slice(0, 10);
      const r = map.get(d) ?? { date: d, collected: 0, paidOut: 0 };
      r.collected += Number(e.amount_paise) / 100;
      map.set(d, r);
    }
    for (const p of payoutsQ.data?.entries ?? []) {
      const d = p.payout_date;
      const r = map.get(d) ?? { date: d, collected: 0, paidOut: 0 };
      r.paidOut += Number(p.amount_paise) / 100;
      map.set(d, r);
    }
    return [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
  }, [summaryQ.data, payoutsQ.data, month]);

  const grandCollected = summaryQ.data?.grand_total ?? 0;
  const grandPaidOut = payoutsQ.data?.total ?? 0;
  const balance = grandCollected - grandPaidOut;

  const resetForm = () => {
    setPDate(new Date().toISOString().slice(0, 10));
    setPAmt(""); setPPurpose(""); setPBenef(""); setPName(""); setPNotes("");
  };

  const submitPayout = async () => {
    const amt = Math.round(Number(pAmt) * 100);
    if (!Number.isFinite(amt) || amt <= 0) { toast.error("Enter a valid amount"); return; }
    if (pPurpose.trim().length < 3) { toast.error("Purpose is required"); return; }
    try {
      await createPayout.mutateAsync({
        payout_date: pDate,
        amount_paise: amt,
        purpose: pPurpose.trim(),
        beneficiary_employee_id: pBenef || null,
        beneficiary_name: pName.trim() || null,
        notes: pNotes.trim() || null,
      });
      toast.success("Payout recorded");
      setOpen(false); resetForm();
    } catch (e) { toast.error((e as Error).message); }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 page-title">
            <HandCoins className="h-6 w-6 text-primary" /> {t("welfare.title")}
          </h1>
          <p className="text-sm text-muted-foreground">Collected from fines • paid out from the fund</p>
        </div>
        {isAdmin && (
          <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) resetForm(); }}>
            <DialogTrigger asChild>
              <Button><Plus className="mr-2 h-4 w-4" /> Record payout</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Record welfare fund payout</DialogTitle></DialogHeader>
              <div className="grid gap-3 py-2">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label>Date</Label>
                    <Input type="date" value={pDate} onChange={(e) => setPDate(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label>Amount (₹)</Label>
                    <Input type="number" value={pAmt} onChange={(e) => setPAmt(e.target.value)} />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label>Purpose</Label>
                  <Input value={pPurpose} onChange={(e) => setPPurpose(e.target.value)} placeholder="e.g. Medical aid, family support" />
                </div>
                <div className="space-y-1">
                  <Label>Beneficiary employee (optional)</Label>
                  <OptionsSelect value={pBenef} onValueChange={setPBenef} options={empOptions} placeholder="Select employee" />
                </div>
                <div className="space-y-1">
                  <Label>Or external beneficiary name</Label>
                  <Input value={pName} onChange={(e) => setPName(e.target.value)} placeholder="If not an employee" />
                </div>
                <div className="space-y-1">
                  <Label>Notes</Label>
                  <Textarea rows={2} value={pNotes} onChange={(e) => setPNotes(e.target.value)} />
                </div>
              </div>
              <DialogFooter>
                <Button onClick={submitPayout} disabled={createPayout.isPending}>Save payout</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-end gap-3 p-4">
          <div>
            <label className="text-xs font-medium text-muted-foreground">{t("filters.year")}</label>
            <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
              <SelectTrigger className="w-[120px]"><SelectValue /></SelectTrigger>
              <SelectContent>{years.map((y) => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">{t("filters.month")}</label>
            <Select value={String(month)} onValueChange={(v) => setMonth(v === "all" ? "all" : Number(v))}>
              <SelectTrigger className="w-[140px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("filters.allMonths")}</SelectItem>
                {MONTHS.map((m, i) => <SelectItem key={m} value={String(i + 1)}>{m}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Summary KPIs */}
      <div className="grid gap-3 grid-cols-1 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm flex items-center gap-2"><TrendingUp className="h-4 w-4 text-emerald-600" /> Total collected</CardTitle></CardHeader>
          <CardContent className="text-2xl font-semibold text-emerald-700">{paiseToRupees(grandCollected)}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm flex items-center gap-2"><TrendingDown className="h-4 w-4 text-destructive" /> Paid out</CardTitle></CardHeader>
          <CardContent className="text-2xl font-semibold text-destructive">{paiseToRupees(grandPaidOut)}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm flex items-center gap-2"><Wallet className="h-4 w-4 text-primary" /> Available balance</CardTitle></CardHeader>
          <CardContent className="text-2xl font-semibold">{paiseToRupees(balance)}</CardContent>
        </Card>
      </div>

      {/* Source breakdown */}
      <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
        {(["LATE","SHORT_WORK","DISCIPLINARY","ABSCOND_FORFEIT"] as const).map((s) => (
          <Card key={s}>
            <CardHeader className="pb-2"><CardTitle className="text-xs uppercase tracking-wide">{t(`welfare.sources.${s}`)}</CardTitle></CardHeader>
            <CardContent className="text-lg font-semibold">{paiseToRupees(summaryQ.data?.totals[s] ?? 0)}</CardContent>
          </Card>
        ))}
      </div>

      {/* Chart */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {month === "all" ? `Month-wise — ${year}` : `Daily — ${MONTHS[Number(month) - 1]} ${year}`}
          </CardTitle>
        </CardHeader>
        <CardContent className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={month === "all" ? chartData : dailyData}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
              <XAxis dataKey={month === "all" ? "month" : "date"} fontSize={11} />
              <YAxis fontSize={11} tickFormatter={(v) => `₹${v}`} />
              <Tooltip formatter={(v: number) => `₹${v.toLocaleString("en-IN")}`} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="collected" name="Collected" fill="hsl(var(--accent))" radius={[4, 4, 0, 0]} />
              <Bar dataKey="paidOut" name="Paid out" fill="hsl(var(--destructive))" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <Tabs defaultValue="collected">
        <TabsList>
          <TabsTrigger value="collected">Collected ({summaryQ.data?.entries.length ?? 0})</TabsTrigger>
          <TabsTrigger value="payouts">Payouts ({payoutsQ.data?.entries.length ?? 0})</TabsTrigger>
        </TabsList>

        <TabsContent value="collected">
          <Card>
            <CardHeader><CardTitle>{t("welfare.entriesTitle")}</CardTitle></CardHeader>
            <CardContent className="p-0">
              <AsyncBoundary
                isLoading={summaryQ.isLoading} isError={summaryQ.isError} error={summaryQ.error} data={summaryQ.data}
                isEmpty={(d) => !d || d.entries.length === 0}
                emptyFallback={<div className="p-6 text-center text-sm text-muted-foreground">{t("welfare.empty")}</div>}
              >
                {(d) => (
                  <Table>
                    <TableHeader><TableRow>
                      <TableHead>{t("welfare.table.employee")}</TableHead><TableHead>{t("welfare.table.source")}</TableHead>
                      <TableHead>{t("welfare.table.period")}</TableHead><TableHead className="text-right">{t("welfare.table.amount")}</TableHead>
                      <TableHead>{t("welfare.table.notes")}</TableHead><TableHead>{t("welfare.table.when")}</TableHead>
                    </TableRow></TableHeader>
                    <TableBody>
                      {d.entries.map((e) => (
                        <TableRow key={e.id}>
                          <TableCell>
                            <div className="font-medium">{e.employees?.first_name} {e.employees?.last_name}</div>
                            <div className="text-xs text-muted-foreground">{e.employees?.employee_code}</div>
                          </TableCell>
                          <TableCell><Badge className={SOURCE_TONE[e.source] ?? ""}>{t(`welfare.sources.${e.source}`, e.source.replace("_"," "))}</Badge></TableCell>
                          <TableCell className="text-xs">{MONTHS[e.period_month-1]} {e.period_year}</TableCell>
                          <TableCell className="text-right">{paiseToRupees(e.amount_paise)}</TableCell>
                          <TableCell className="text-xs text-muted-foreground">{e.notes ?? "—"}</TableCell>
                          <TableCell className="text-xs text-muted-foreground">{formatDateIST(e.created_at)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </AsyncBoundary>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="payouts">
          <Card>
            <CardHeader><CardTitle>Welfare payouts</CardTitle></CardHeader>
            <CardContent className="p-0">
              <AsyncBoundary
                isLoading={payoutsQ.isLoading} isError={payoutsQ.isError} error={payoutsQ.error} data={payoutsQ.data}
                isEmpty={(d) => !d || d.entries.length === 0}
                emptyFallback={<div className="p-6 text-center text-sm text-muted-foreground">No payouts recorded yet.</div>}
              >
                {(d) => (
                  <Table>
                    <TableHeader><TableRow>
                      <TableHead>Date</TableHead><TableHead>Beneficiary</TableHead><TableHead>Purpose</TableHead>
                      <TableHead className="text-right">Amount</TableHead><TableHead>Notes</TableHead>
                      {isAdmin && <TableHead className="text-right">Actions</TableHead>}
                    </TableRow></TableHeader>
                    <TableBody>
                      {d.entries.map((p) => (
                        <TableRow key={p.id}>
                          <TableCell className="text-xs">{formatDateIST(p.payout_date)}</TableCell>
                          <TableCell>
                            {p.employees ? (
                              <>
                                <div className="font-medium">{p.employees.first_name} {p.employees.last_name}</div>
                                <div className="text-xs text-muted-foreground">{p.employees.employee_code}</div>
                              </>
                            ) : (
                              <div className="text-sm">{p.beneficiary_name ?? "—"}</div>
                            )}
                          </TableCell>
                          <TableCell className="max-w-md text-sm">{p.purpose}</TableCell>
                          <TableCell className="text-right">{paiseToRupees(p.amount_paise)}</TableCell>
                          <TableCell className="text-xs text-muted-foreground">{p.notes ?? "—"}</TableCell>
                          {isAdmin && (
                            <TableCell className="text-right">
                              <Button size="sm" variant="ghost" disabled={deletePayout.isPending}
                                onClick={async () => {
                                  if (!confirm("Delete this payout?")) return;
                                  try { await deletePayout.mutateAsync(p.id); toast.success("Payout deleted"); }
                                  catch (e) { toast.error((e as Error).message); }
                                }}>
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </TableCell>
                          )}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </AsyncBoundary>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
