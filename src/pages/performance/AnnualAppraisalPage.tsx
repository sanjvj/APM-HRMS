import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Award, Lock, CheckCircle2, TrendingUp, AlertTriangle, Clock, ExternalLink } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { toast } from "sonner";
import { useCurrentEmployee } from "@/features/auth";
import { useAuthProfile } from "@/features/auth/useAuthProfile";
import {
  annualAppraisalsApi,
  TIER_META,
  tierFor,
  type AnnualAppraisalRow,
  type AnnualAppraisalWithEmployee,
  type AnnualTier,
} from "@/api/annualAppraisals";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, ReferenceLine } from "recharts";

const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

function formatINR(paise: number | null | undefined) {
  if (paise == null) return "—";
  return `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
}

function TierBadge({ tier }: { tier: AnnualTier | null }) {
  if (!tier) return <Badge variant="outline">Not scored</Badge>;
  const meta = TIER_META[tier];
  const cls = {
    OPTIMISTIC: "bg-emerald-100 text-emerald-800 border-emerald-200",
    MODERATE: "bg-blue-100 text-blue-800 border-blue-200",
    CONSERVATIVE: "bg-amber-100 text-amber-800 border-amber-200",
    PIP: "bg-rose-100 text-rose-800 border-rose-200",
  }[tier];
  return <Badge variant="outline" className={cls}>{meta.label} · {meta.range}</Badge>;
}

function StatusBadge({ status }: { status: AnnualAppraisalRow["status"] }) {
  const map: Record<string, { label: string; className: string }> = {
    DRAFT: { label: "Draft", className: "bg-slate-100 text-slate-700 border-slate-200" },
    AWAITING_MANAGER: { label: "Awaiting Manager", className: "bg-amber-100 text-amber-800 border-amber-200" },
    AWAITING_LEADER: { label: "Awaiting Leader", className: "bg-blue-100 text-blue-800 border-blue-200" },
    AWAITING_HR: { label: "Awaiting HR", className: "bg-purple-100 text-purple-800 border-purple-200" },
    FINALIZED: { label: "Finalized", className: "bg-emerald-100 text-emerald-800 border-emerald-200" },
    REJECTED: { label: "Rejected", className: "bg-rose-100 text-rose-800 border-rose-200" },
  };
  const m = map[status] ?? map.DRAFT;
  return <Badge variant="outline" className={m.className}>{m.label}</Badge>;
}

function TierLegend() {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">Increment tier reference</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-2 md:grid-cols-4 text-xs">
        {(["OPTIMISTIC","MODERATE","CONSERVATIVE","PIP"] as AnnualTier[]).map((t) => {
          const m = TIER_META[t];
          return (
            <div key={t} className="rounded-lg border p-3">
              <div className="font-semibold">{m.label}</div>
              <div className="text-muted-foreground">{m.range}</div>
              <div className="mt-1 text-primary">
                {t === "PIP" ? "0% · Improvement Plan" : `${m.min}–${m.max}%`}
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

// ---------- Employee view ----------

function EmployeeView({ year }: { year: number }) {
  const qc = useQueryClient();
  const empQ = useCurrentEmployee();
  const employeeId = empQ.data?.id;

  const eligQ = useQuery({
    queryKey: ["annualElig", employeeId, year],
    queryFn: () => annualAppraisalsApi.getEligibility(employeeId!, year),
    enabled: !!employeeId,
  });
  const scoreQ = useQuery({
    queryKey: ["annualScore", employeeId, year],
    queryFn: () => annualAppraisalsApi.getScore(employeeId!, year),
    enabled: !!employeeId,
  });
  const mineQ = useQuery({
    queryKey: ["annualMine", employeeId, year],
    queryFn: () => annualAppraisalsApi.getMine(year),
    enabled: !!employeeId,
  });
  const monthlyQ = useQuery({
    queryKey: ["annualMonthly", employeeId, year],
    queryFn: () => annualAppraisalsApi.getMonthlyBreakdown(employeeId!, year),
    enabled: !!employeeId,
  });

  const [selfText, setSelfText] = useState("");

  const startDraftM = useMutation({
    mutationFn: () => annualAppraisalsApi.createDraft(employeeId!, year),
    onSuccess: () => { toast.success("Appraisal draft opened"); qc.invalidateQueries({ queryKey: ["annualMine"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const saveSelfM = useMutation({
    mutationFn: (id: string) => annualAppraisalsApi.saveSelfAssessment(id, selfText),
    onSuccess: () => { toast.success("Self-assessment submitted"); qc.invalidateQueries({ queryKey: ["annualMine"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  if (empQ.isLoading || eligQ.isLoading || scoreQ.isLoading || mineQ.isLoading) {
    return <Skeleton className="h-64 w-full" />;
  }

  const elig = eligQ.data;
  const score = scoreQ.data;
  const mine = mineQ.data;
  const monthly = monthlyQ.data ?? [];
  const isNR = elig?.employment_type === "NR";
  const workingPct = Math.min(100, Math.round(((elig?.working_days ?? 0) / 300) * 100));
  const leavePct = Math.min(100, Math.round(((elig?.leave_days ?? 0) / 64) * 100));

  const chartData = MONTHS.map((m, i) => {
    const key = `${year}-${String(i + 1).padStart(2, "0")}`;
    const row = monthly.find((r) => r.review_month === key);
    return { month: m, score: row?.final_score ?? 0, submitted: row?.status === "submitted" };
  });

  return (
    <div className="space-y-4">
      {/* Eligibility */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Award className="h-4 w-4 text-primary" /> Eligibility for {year}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div>
            <div className="flex justify-between text-sm">
              <span>Working days completed</span>
              <span className="font-medium">{elig?.working_days ?? 0} / 300</span>
            </div>
            <Progress value={workingPct} className="mt-1 h-2" />
          </div>
          {isNR && (
            <div>
              <div className="flex justify-between text-sm">
                <span>Approved leave days (NR only)</span>
                <span className="font-medium">{elig?.leave_days ?? 0} / 64</span>
              </div>
              <Progress value={leavePct} className="mt-1 h-2" />
              <p className="mt-1 text-xs text-muted-foreground">
                NR employees need 300 working + 64 leave = 364 total days.
              </p>
            </div>
          )}
          <div className="flex items-center gap-2 pt-1">
            {elig?.eligible ? (
              <Badge variant="outline" className="bg-emerald-100 text-emerald-800 border-emerald-200">
                <CheckCircle2 className="mr-1 h-3 w-3" /> Eligible
              </Badge>
            ) : (
              <Badge variant="outline" className="bg-slate-100 text-slate-700 border-slate-200">
                <Lock className="mr-1 h-3 w-3" /> Locked — keep working
              </Badge>
            )}
            {elig?.employment_type && <span className="text-xs text-muted-foreground">Type: {elig.employment_type}</span>}
          </div>
        </CardContent>
      </Card>

      {/* Score summary */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <TrendingUp className="h-4 w-4 text-primary" /> Yearly score
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="rounded-lg bg-muted/40 p-3 font-mono text-sm">
            Total: {Number(score?.total ?? 0).toFixed(2)} ÷ Active Months: {score?.active_months ?? 0} = {" "}
            <span className="font-bold text-primary">
              {score?.average != null ? `${score.average.toFixed(2)}%` : "—"}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">Tier:</span>
            <TierBadge tier={tierFor(score?.average ?? null)} />
          </div>
          <div className="h-40">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 10]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <ReferenceLine y={7} stroke="hsl(var(--muted-foreground))" strokeDasharray="3 3" />
                <Bar dataKey="score" fill="hsl(var(--primary))" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Action state */}
      {!elig?.eligible ? (
        <Alert>
          <Lock className="h-4 w-4" />
          <AlertDescription>
            Annual appraisal opens automatically once you meet the working-day threshold.
          </AlertDescription>
        </Alert>
      ) : !mine ? (
        <Card>
          <CardContent className="flex items-center justify-between gap-3 p-4">
            <div>
              <div className="text-sm font-medium">You're eligible — start your self-assessment</div>
              <div className="text-xs text-muted-foreground">Manager review opens after you submit.</div>
            </div>
            <Button disabled={startDraftM.isPending} onClick={() => startDraftM.mutate()}>
              Start self-assessment
            </Button>
          </CardContent>
        </Card>
      ) : mine.status === "DRAFT" ? (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Self-assessment</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <Textarea
              rows={8}
              placeholder="Describe your key achievements, challenges, and growth this year (min 200 chars)…"
              value={selfText || mine.self_assessment || ""}
              onChange={(e) => setSelfText(e.target.value)}
            />
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">
                {(selfText || mine.self_assessment || "").length} / 200 min
              </span>
              <Button disabled={saveSelfM.isPending} onClick={() => saveSelfM.mutate(mine.id)}>
                Submit to manager
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : mine.status === "FINALIZED" ? (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Award className="h-4 w-4 text-primary" /> Annual Appraisal Report {year}
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 md:grid-cols-2">
            <ReportField label="Yearly average" value={`${mine.yearly_average ?? "—"}%`} />
            <ReportField label="Tier" value={<TierBadge tier={mine.tier} />} />
            <ReportField label="Increment %" value={`${mine.increment_pct_final ?? "—"}%`} />
            <ReportField label="Increment amount" value={formatINR(mine.increment_amount_paise)} />
            <ReportField label="Previous CTC" value={formatINR(mine.previous_ctc_paise)} />
            <ReportField label="New CTC" value={<span className="font-semibold text-primary">{formatINR(mine.new_ctc_paise)}</span>} />
            <ReportField label="Effective date" value={mine.effective_date ? new Date(mine.effective_date).toLocaleDateString("en-IN") : "—"} />
            <ReportField label="Recorded on" value={mine.hr_recorded_at ? new Date(mine.hr_recorded_at).toLocaleDateString("en-IN") : "—"} />
            {mine.manager_summary && (
              <div className="md:col-span-2">
                <div className="text-xs text-muted-foreground">Manager summary</div>
                <div className="mt-1 rounded-lg border bg-muted/30 p-3 text-sm whitespace-pre-wrap">{mine.manager_summary}</div>
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <Alert>
          <Clock className="h-4 w-4" />
          <AlertDescription>
            Your self-assessment is submitted. Current stage: <StatusBadge status={mine.status} />
          </AlertDescription>
        </Alert>
      )}

      <TierLegend />
    </div>
  );
}

function ReportField({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-0.5 text-sm">{value}</div>
    </div>
  );
}

// ---------- Manager / Leader / HR view ----------

function AdminView({ year, roleView }: { year: number; roleView: "manager" | "leader" | "hr" }) {
  const qc = useQueryClient();
  const listQ = useQuery({ queryKey: ["annualList", year], queryFn: () => annualAppraisalsApi.list(year) });
  const [openRow, setOpenRow] = useState<AnnualAppraisalWithEmployee | null>(null);

  const filtered = useMemo(() => {
    const rows = listQ.data ?? [];
    if (roleView === "leader") return rows.filter((r) => ["AWAITING_LEADER","AWAITING_HR","FINALIZED"].includes(r.status));
    if (roleView === "hr") return rows.filter((r) => ["AWAITING_HR","FINALIZED"].includes(r.status));
    return rows;
  }, [listQ.data, roleView]);

  if (listQ.isLoading) return <Skeleton className="h-48 w-full" />;

  return (
    <div className="space-y-3">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">
            {roleView === "hr" ? "HR queue" : roleView === "leader" ? "Leader approvals" : "Team appraisals"} · {year}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {filtered.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing here yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-xs text-muted-foreground">
                  <tr className="border-b">
                    <th className="py-2 text-left">Employee</th>
                    <th className="py-2 text-left">Avg</th>
                    <th className="py-2 text-left">Tier</th>
                    <th className="py-2 text-left">Recommended</th>
                    <th className="py-2 text-left">Final</th>
                    <th className="py-2 text-left">Status</th>
                    <th className="py-2 text-right"></th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r) => (
                    <tr key={r.id} className="border-b last:border-0">
                      <td className="py-2">
                        <div className="font-medium">{r.employee_name}</div>
                        <div className="text-xs text-muted-foreground">{r.employee_code}</div>
                      </td>
                      <td className="py-2">{r.yearly_average ?? "—"}%</td>
                      <td className="py-2"><TierBadge tier={r.tier} /></td>
                      <td className="py-2">{r.recommended_pct ?? "—"}%{r.md_override ? " ⚠️" : ""}</td>
                      <td className="py-2">{r.increment_pct_final ?? "—"}%</td>
                      <td className="py-2"><StatusBadge status={r.status} /></td>
                      <td className="py-2 text-right">
                        <Button variant="ghost" size="sm" onClick={() => setOpenRow(r)}>
                          Open <ExternalLink className="ml-1 h-3 w-3" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <ReviewSheet
        row={openRow}
        roleView={roleView}
        onClose={() => setOpenRow(null)}
        onRefresh={() => { qc.invalidateQueries({ queryKey: ["annualList"] }); qc.invalidateQueries({ queryKey: ["annualMine"] }); }}
      />
    </div>
  );
}

function ReviewSheet({
  row, roleView, onClose, onRefresh,
}: {
  row: AnnualAppraisalWithEmployee | null;
  roleView: "manager" | "leader" | "hr";
  onClose: () => void;
  onRefresh: () => void;
}) {
  const [summary, setSummary] = useState("");
  const [pct, setPct] = useState("");
  const [override, setOverride] = useState(false);
  const [finalPct, setFinalPct] = useState("");
  const [effDate, setEffDate] = useState(new Date().toISOString().slice(0, 10));

  const submitMgrM = useMutation({
    mutationFn: () => annualAppraisalsApi.submitManager({
      id: row!.id, summary: summary || row!.manager_summary || "",
      recommended_pct: Number(pct || row!.recommended_pct || 0),
      md_override: override, tier: row!.tier,
    }),
    onSuccess: () => { toast.success("Sent to leader"); onRefresh(); onClose(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const approveLeaderM = useMutation({
    mutationFn: () => annualAppraisalsApi.approveLeader(row!.id, Number(finalPct || row!.recommended_pct || 0)),
    onSuccess: () => { toast.success("Approved — sent to HR"); onRefresh(); onClose(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const recordHrM = useMutation({
    mutationFn: () => annualAppraisalsApi.recordHR(row!.id, effDate),
    onSuccess: () => { toast.success("Increment recorded and CTC updated"); onRefresh(); onClose(); },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!row) return null;
  const t = row.tier ? TIER_META[row.tier] : null;

  return (
    <Sheet open={!!row} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full sm:max-w-xl overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{row.employee_name} · Annual {row.appraisal_year}</SheetTitle>
        </SheetHeader>
        <div className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-3 text-sm">
            <ReportField label="Working days" value={`${row.working_days}${row.employment_type_snapshot === "NR" ? ` + ${row.leave_days} leave` : ""}`} />
            <ReportField label="Active months" value={row.active_months} />
            <ReportField label="Yearly average" value={`${row.yearly_average ?? "—"}%`} />
            <ReportField label="Tier" value={<TierBadge tier={row.tier} />} />
            <ReportField label="Status" value={<StatusBadge status={row.status} />} />
            <ReportField label="Type" value={row.employment_type_snapshot ?? "—"} />
          </div>

          {row.self_assessment && (
            <div>
              <div className="text-xs text-muted-foreground">Employee self-assessment</div>
              <div className="mt-1 rounded-lg border bg-muted/30 p-3 text-sm whitespace-pre-wrap">{row.self_assessment}</div>
            </div>
          )}

          {roleView === "manager" && ["AWAITING_MANAGER","DRAFT"].includes(row.status) && (
            <div className="space-y-3 rounded-lg border p-3">
              <Label>Manager written summary (min 100 chars)</Label>
              <Textarea rows={5} value={summary || row.manager_summary || ""} onChange={(e) => setSummary(e.target.value)} />
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label>Recommended increment %</Label>
                  <Input type="number" step="0.5" value={pct || (row.recommended_pct?.toString() ?? "")} onChange={(e) => setPct(e.target.value)} />
                  {t && <p className="mt-1 text-xs text-muted-foreground">Ceiling: {t.max}%</p>}
                </div>
                <div className="flex items-end gap-2">
                  <Switch checked={override} onCheckedChange={setOverride} id="mdo" />
                  <Label htmlFor="mdo" className="text-xs">MD override (exceed ceiling)</Label>
                </div>
              </div>
              <Button disabled={submitMgrM.isPending} onClick={() => submitMgrM.mutate()}>Submit to leader</Button>
            </div>
          )}

          {roleView === "leader" && row.status === "AWAITING_LEADER" && (
            <div className="space-y-3 rounded-lg border p-3">
              {row.manager_summary && (
                <div>
                  <div className="text-xs text-muted-foreground">Manager summary</div>
                  <div className="mt-1 rounded-lg border bg-muted/30 p-3 text-sm whitespace-pre-wrap">{row.manager_summary}</div>
                </div>
              )}
              <div>
                <Label>Final increment % (approve)</Label>
                <Input type="number" step="0.5" value={finalPct || (row.recommended_pct?.toString() ?? "")} onChange={(e) => setFinalPct(e.target.value)} />
                <p className="mt-1 text-xs text-muted-foreground">Manager recommended: {row.recommended_pct ?? "—"}%</p>
              </div>
              <Button disabled={approveLeaderM.isPending} onClick={() => approveLeaderM.mutate()}>Approve & forward to HR</Button>
            </div>
          )}

          {roleView === "hr" && row.status === "AWAITING_HR" && (
            <div className="space-y-3 rounded-lg border p-3">
              <Alert>
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription>
                  Recording will update <b>{row.employee_name}</b>'s CTC by <b>{row.increment_pct_final}%</b>. This is auditable and irreversible.
                </AlertDescription>
              </Alert>
              <div>
                <Label>Effective date</Label>
                <Input type="date" value={effDate} onChange={(e) => setEffDate(e.target.value)} />
              </div>
              <Button disabled={recordHrM.isPending} onClick={() => recordHrM.mutate()}>Record increment & update CTC</Button>
            </div>
          )}

          {row.status === "FINALIZED" && (
            <div className="grid grid-cols-2 gap-3 rounded-lg border bg-emerald-50/50 p-3 text-sm">
              <ReportField label="Increment %" value={`${row.increment_pct_final}%`} />
              <ReportField label="Increment amount" value={formatINR(row.increment_amount_paise)} />
              <ReportField label="Previous CTC" value={formatINR(row.previous_ctc_paise)} />
              <ReportField label="New CTC" value={<span className="font-semibold text-primary">{formatINR(row.new_ctc_paise)}</span>} />
              <ReportField label="Effective date" value={row.effective_date ? new Date(row.effective_date).toLocaleDateString("en-IN") : "—"} />
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

// ---------- Page ----------

export default function AnnualAppraisalPage() {
  const profileQ = useAuthProfile();
  const roles = (profileQ.data?.roles ?? []) as string[];
  const isHR = roles.includes("HR") || roles.includes("MD");
  const isLeader = roles.includes("LEADER") || roles.includes("MD");
  const isMgr = roles.includes("MANAGER") || roles.includes("LEADER") || roles.includes("MD");

  const [view, setView] = useState<"me" | "manager" | "leader" | "hr">("me");
  const [year, setYear] = useState<number>(new Date().getFullYear());

  const yearOptions = useMemo(() => {
    const y = new Date().getFullYear();
    return [y - 1, y, y + 1];
  }, []);

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-3">
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-primary" />
            <span className="text-sm font-medium">Annual Appraisal</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-lg border p-0.5">
              {(["me", isMgr && "manager", isLeader && "leader", isHR && "hr"].filter(Boolean) as string[]).map((v) => (
                <button
                  key={v}
                  onClick={() => setView(v as typeof view)}
                  className={`rounded-md px-3 py-1 text-xs capitalize ${view === v ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
                >
                  {v === "me" ? "My appraisal" : v}
                </button>
              ))}
            </div>
            <select className="rounded-md border bg-background px-2 py-1 text-sm" value={year} onChange={(e) => setYear(Number(e.target.value))}>
              {yearOptions.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
        </CardContent>
      </Card>

      {view === "me" && <EmployeeView year={year} />}
      {view === "manager" && <AdminView year={year} roleView="manager" />}
      {view === "leader" && <AdminView year={year} roleView="leader" />}
      {view === "hr" && <AdminView year={year} roleView="hr" />}
    </div>
  );
}
