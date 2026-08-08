import { useEffect, useMemo, useState } from "react";
import { Link } from "@/lib/router-compat";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import {
  Users, UserCheck, Clock, ClipboardList, IndianRupee, AlertTriangle,
  TrendingUp, TrendingDown, Trophy, Sparkles, ArrowRight, Wallet,
  CalendarDays, ShieldAlert, Activity, MapPin, Shield,
  UserPlus, CalendarCheck, Send, ShieldPlus, Receipt, SlidersHorizontal,
  Eye, EyeOff, Store, UserMinus, LifeBuoy,
} from "lucide-react";
import { useIsChairman } from "@/features/auth/useIsChairman";
import { BentoCard } from "@/components/dashboard/BentoCard";
import { RequestAdvanceWithPinDialog } from "@/components/dashboard/dialogs/RequestAdvanceWithPinDialog";
import { AppreciateWithPinDialog } from "@/components/dashboard/dialogs/AppreciateWithPinDialog";
import { AbscondActionDialog } from "@/components/dashboard/dialogs/AbscondActionDialog";
import { AttendancePerformanceCard } from "@/components/dashboard/AttendancePerformanceCard";
import { AttendanceInsightsCard } from "@/components/dashboard/AttendanceInsightsCard";
import { LeaveReminderBanner } from "@/components/duty-roster/LeaveReminderBanner";
import { ShiftAssignmentReminderBanner } from "@/components/duty-roster/ShiftAssignmentReminderBanner";
import { LeaveApprovalReminderBanner } from "@/components/duty-roster/LeaveApprovalReminderBanner";



import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
} from "recharts";
import { useAuth, useAuthProfile } from "@/features/auth";
import { useEmployees, useLocations } from "@/features/employees";
import { useAttendance, useCurrentEmployeeShift } from "@/features/attendance";
import { useLeaveRequests, useDecideLeave } from "@/features/leave/hooks";
import { usePermissions, useFineState, useDecidePermission } from "@/features/attendance/hooks";
import { useApproveAdvance, useRejectAdvance, useAttestAdvance } from "@/features/advances/hooks";
import { useLeaderboard, useDisciplinaryLogs } from "@/features/leaderboard/hooks";
import { usePayrollList, useWelfareSummary } from "@/features/payroll/hooks";
import { useScoreEvents } from "@/features/leaderboard/hooks";
import { advancesApi } from "@/api";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { paiseToRupees, formatDateIST } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useOpenTicketsKpi, useFlightRisksKpi, useCriticalStaffingKpi } from "@/features/dashboard/kpiHooks";
import {
  useQuickActions, QuickActionsCustomizeDialog, QuickActionsGrid,
  type QuickActionDialog,
} from "@/components/dashboard/QuickActions";

/* ---------- helpers ---------- */
const today = () => new Date().toISOString().slice(0, 10);
const daysAgoStr = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
};
const now = new Date();
const Y = now.getFullYear();
const M = now.getMonth() + 1;

/* ---------- small UI primitives ---------- */
function GlassCard({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div
      className={cn(
        "relative rounded-2xl border border-border/60 bg-card/60 backdrop-blur-xl",
        "shadow-[0_8px_24px_-12px_hsl(220_15%_25%/0.10)]",
        "transition-all hover:shadow-[0_12px_32px_-12px_hsl(220_15%_25%/0.16)]",
        className,
      )}
    >
      {children}
    </div>
  );
}

function KpiCard({
  label, value, icon: Icon, sub, accent, loading,
}: {
  label: string; value: React.ReactNode; icon: React.ElementType; sub?: string;
  accent?: "primary" | "accent" | "destructive"; loading?: boolean;
}) {
  const tone =
    accent === "accent" ? "text-accent-foreground bg-accent/15"
    : "text-foreground/70 bg-muted";
  return (
    <GlassCard className="p-5">
      <div className="flex items-start justify-between">
        <div className="space-y-1">
          <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</div>
          {loading ? (
            <Skeleton className="h-8 w-20" />
          ) : (
            <div className="text-2xl sm:text-3xl lg:text-4xl font-semibold tracking-tight leading-none tabular-nums whitespace-nowrap truncate">{value}</div>
          )}
          {sub && <div className="text-xs text-muted-foreground">{sub}</div>}
        </div>
        <div className={cn("rounded-xl p-2.5", tone)}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </GlassCard>
  );
}

function ProfileItem({
  icon: Icon, label, value, loading,
}: {
  icon: React.ElementType; label: string; value: React.ReactNode; loading?: boolean;
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border/60 bg-background/40 p-3">
      <div className="rounded-lg bg-muted p-2 text-foreground/70">
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0">
      <div className="text-xs text-muted-foreground">{label}</div>
        {loading ? (
          <Skeleton className="mt-1 h-4 w-24" />
        ) : (
          <div className="truncate text-sm font-medium">{value}</div>
        )}
      </div>
    </div>
  );
}

/* ---------- realtime invalidation ---------- */
function useRealtimeRefresh() {
  const qc = useQueryClient();
  useEffect(() => {
    const ch = supabase
      .channel("dashboard-rt")
      .on("postgres_changes", { event: "*", schema: "public", table: "attendance_logs" },
        () => qc.invalidateQueries({ queryKey: ["attendance"] }))
      .on("postgres_changes", { event: "*", schema: "public", table: "leave_requests" },
        () => qc.invalidateQueries({ queryKey: ["leaves"] }))
      .on("postgres_changes", { event: "*", schema: "public", table: "late_permissions" },
        () => qc.invalidateQueries({ queryKey: ["late_permissions"] }))
      .on("postgres_changes", { event: "*", schema: "public", table: "leaderboard_scores" },
        () => qc.invalidateQueries({ queryKey: ["leaderboard"] }))
      .on("postgres_changes", { event: "*", schema: "public", table: "disciplinary_logs" },
        () => qc.invalidateQueries({ queryKey: ["leaderboard"] }))
      .on("postgres_changes", { event: "*", schema: "public", table: "payroll_records" },
        () => qc.invalidateQueries({ queryKey: ["payroll"] }))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [qc]);
}

/* ============================================================
   PAGE
   ============================================================ */
const Index = () => {
  useRealtimeRefresh();
  const { t } = useTranslation("dashboard");
  const { user } = useAuth();
  const { data: profile } = useAuthProfile();
  const employee = profile?.employee ?? null;
  const roles = profile?.roles ?? [];
  const isAdmin = roles.some((r) => ["MD", "MANAGER", "HR"].includes(r));

  /* -------- queries (org-wide if admin/manager, otherwise self-scoped) -------- */
  const employeesQ = useEmployees({});
  const locationsQ = useLocations();
  const currentShiftQ = useCurrentEmployeeShift(employee?.id);
  const attendance30Q = useAttendance({ fromDate: daysAgoStr(29), toDate: today() });
  const leavePendingQ = useLeaveRequests({ scope: "auto", status: "PENDING" });
  const permsQ = usePermissions({ fromDate: daysAgoStr(14), toDate: today() });
  const leaderboardQ = useLeaderboard(Y, M);
  const discQ = useDisciplinaryLogs();
  const payrollQ = usePayrollList({ year: Y, month: M });
  const welfareQ = useWelfareSummary({ year: Y, month: M });
  const advancesQ = useQuery({
    queryKey: ["advances", "dash", "active"],
    queryFn: () => advancesApi.list({}),
  });

  // Admin KPI aggregates (safe to call for all users; cheap queries)
  const openTicketsKpi = useOpenTicketsKpi();
  const flightRisksKpi = useFlightRisksKpi();
  const criticalStaffingKpi = useCriticalStaffingKpi();

  // Personal
  const myAttendanceQ = useAttendance({
    employeeId: employee?.id, fromDate: daysAgoStr(29), toDate: today(),
  });
  const myLeavesQ = useLeaveRequests({ scope: "self" });
  const myEventsQ = useScoreEvents(employee?.id, Y, M);

  /* -------- KPI computations -------- */
  const employees = employeesQ.data ?? [];
  const totalEmployees = employees.length;

  const todayStr = today();
  const todayLogs = (attendance30Q.data ?? []).filter((l) => l.log_date === todayStr);
  const presentToday = todayLogs.filter((l) =>
    ["PRESENT", "LATE", "WFH", "HALF_DAY"].includes(l.status as string)
  ).length;
  const lateToday = todayLogs.filter((l) => l.status === "LATE").length;

  const pendingApprovals =
    (leavePendingQ.data?.length ?? 0) +
    (permsQ.data?.filter((p) => p.status === "PENDING").length ?? 0);

  const payrollEstimate = (payrollQ.data ?? []).reduce(
    (s, r) => s + ((r as { net_paise?: number }).net_paise ?? 0), 0,
  );

  /* -------- business functions (for department insights) -------- */
  const businessFunctionsQ = useQuery({
    queryKey: ["business_functions", "active"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("business_functions")
        .select("id, name")
        .eq("is_active", true)
        .order("name");
      if (error) throw error;
      return data ?? [];
    },
  });

  /* -------- late & short work bar -------- */
  const lateShortData = useMemo(() => {
    const map = new Map<string, { day: string; late: number; short: number }>();
    for (let i = 6; i >= 0; i--) {
      const d = daysAgoStr(i);
      map.set(d, { day: d.slice(5), late: 0, short: 0 });
    }
    for (const l of attendance30Q.data ?? []) {
      const e = map.get(l.log_date);
      if (!e) continue;
      if (l.status === "LATE") e.late++;
      const computed = (l.raw_payload as { computed?: { short_work?: boolean } } | null)?.computed;
      if (computed?.short_work) e.short++;
    }
    return Array.from(map.values());
  }, [attendance30Q.data]);

  /* -------- alerts -------- */
  const repeatedLate = useMemo(() => {
    const counts = new Map<string, number>();
    for (const l of attendance30Q.data ?? []) {
      if (l.status === "LATE") counts.set(l.employee_id, (counts.get(l.employee_id) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .filter(([, n]) => n >= 3)
      .map(([id, n]) => ({
        employee: employees.find((e) => e.id === id),
        count: n,
      }))
      .filter((x) => x.employee)
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [attendance30Q.data, employees]);

  const abscondRisks = useMemo(() => {
    // employees with 3+ ABSENT in trailing 7 days
    const counts = new Map<string, number>();
    const cutoff = daysAgoStr(6);
    for (const l of attendance30Q.data ?? []) {
      if (l.log_date >= cutoff && l.status === "ABSENT")
        counts.set(l.employee_id, (counts.get(l.employee_id) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .filter(([, n]) => n >= 3)
      .map(([id, n]) => {
        const e = employees.find((x) => x.id === id);
        return e
          ? { id, employee: e, count: n, employment_type: (e as { employment_type?: "R" | "NR" }).employment_type ?? "R" }
          : null;
      })
      .filter((x): x is { id: string; employee: typeof employees[number]; count: number; employment_type: "R" | "NR" } => !!x)
      .slice(0, 5);
  }, [attendance30Q.data, employees]);

  const lowPerformers = useMemo(() => {
    const rows = (leaderboardQ.data ?? []).filter((r) => r.score < 0).slice(0, 5);
    return rows;
  }, [leaderboardQ.data]);

  /* -------- finance -------- */
  const totalFines = welfareQ.data?.grand_total ?? 0;
  const advancesIssued = (advancesQ.data ?? [])
    .filter((a) => ["approved", "repaid"].includes(a.status))
    .reduce((s, a) => s + a.amount_paise, 0);


  /* -------- personal -------- */
  const myAttendance = myAttendanceQ.data ?? [];
  const myPresent = myAttendance.filter((l) => ["PRESENT", "LATE", "WFH", "HALF_DAY"].includes(l.status as string)).length;
  const myAbsent = myAttendance.filter((l) => l.status === "ABSENT").length;
  const myScore = leaderboardQ.data?.find((r) => r.employee_id === employee?.id)?.score ?? 0;
  const myEvents = myEventsQ.data?.events ?? [];

  /* -------- employee-only branch -------- */
  const isEmployee = !isAdmin && !roles.includes("MANAGER") && !roles.includes("LEADER");


  const myLateShortData = useMemo(() => {
    const map = new Map<string, { day: string; late: number; short: number }>();
    for (let i = 6; i >= 0; i--) {
      const d = daysAgoStr(i);
      map.set(d, { day: d.slice(5), late: 0, short: 0 });
    }
    for (const l of myAttendance) {
      const e = map.get(l.log_date);
      if (!e) continue;
      if (l.status === "LATE") e.late++;
      const computed = (l.raw_payload as { computed?: { short_work?: boolean } } | null)?.computed;
      if (computed?.short_work) e.short++;
    }
    return Array.from(map.values());
  }, [myAttendance]);

  const myLate30 = myAttendance.filter((l) => l.status === "LATE").length;
  const myOpenLeaves = (myLeavesQ.data ?? []).filter((l) => l.status === "PENDING").length;
  const myPerms = (permsQ.data ?? []).filter((p) => p.employee_id === employee?.id);

  if (isEmployee) {
    return (
      <div className="relative min-h-[100dvh]">
        <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
          <div className="absolute -top-40 -left-40 h-96 w-96 rounded-full bg-primary/15 blur-3xl" />
          <div className="absolute top-40 -right-40 h-96 w-96 rounded-full bg-accent/15 blur-3xl" />
        </div>

        <div className="space-y-6">
          {/* header */}
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-3xl font-semibold tracking-tight">{t("employee.title")}</h1>
              <p className="text-sm text-muted-foreground">
                {t("header.live", { date: formatDateIST(new Date()), email: user?.email ?? "" })}
              </p>
            </div>
          </div>

          {/* Duty-roster reminders */}
          <div className="space-y-3">
            <LeaveReminderBanner />
            <ShiftAssignmentReminderBanner />
            <LeaveApprovalReminderBanner />
          </div>


          {/* Personal KPI strip */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <KpiCard label={t("employee.kpiPresent")} value={`${myPresent}/26`} icon={UserCheck}
              sub={t("employee.kpiPresentSub")}
              accent="primary" loading={myAttendanceQ.isLoading} />
            <KpiCard label={t("employee.kpiLate")} value={`${myLate30}/26`} icon={Clock}
              sub={t("employee.kpiLateSub")}
              accent="accent" loading={myAttendanceQ.isLoading} />
            <KpiCard label={t("employee.kpiOpenLeaves")} value={myOpenLeaves} icon={ClipboardList}
              sub={t("employee.kpiOpenLeavesSub", { total: myLeavesQ.data?.length ?? 0 })}
              loading={myLeavesQ.isLoading} />
            <KpiCard label={t("employee.kpiScore")} value={myScore} icon={Sparkles}
              sub={t("employee.kpiScoreSub")} accent="accent" loading={leaderboardQ.isLoading} />
          </div>

          {/* Charts */}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <AttendancePerformanceCard logs={myAttendance} loading={myAttendanceQ.isLoading} />
            </div>



            <GlassCard className="p-5">
              <div className="mb-3">
                <div className="text-sm font-medium">{t("employee.lateShortTitle")}</div>
                <div className="text-xs text-muted-foreground">{t("employee.lateShortSub")}</div>
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={myLateShortData} margin={{ left: -20, right: 8, top: 8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                    <XAxis dataKey="day" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} stroke="hsl(var(--border))" />
                    <YAxis tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} stroke="hsl(var(--border))" allowDecimals={false} />
                    <Tooltip contentStyle={{
                      background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))",
                      borderRadius: 12, fontSize: 12,
                    }} />
                    <Bar dataKey="late" name="Late" fill="hsl(220 14% 55%)" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="short" name="Short work" fill="hsl(var(--accent))" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </GlassCard>
          </div>

          {/* My permissions */}
          <GlassCard className="p-5">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-muted-foreground" />
                <div className="font-medium">{t("employee.permsTitle")}</div>
              </div>
              <Link to="/attendance/permissions" className="text-xs text-primary hover:underline">
                {t("employee.permsViewAll")}
              </Link>
            </div>
            <div className="space-y-2">
              {myPerms.slice(0, 6).map((p) => (
                <Link key={p.id} to="/attendance/permissions"
                  className="flex items-center justify-between rounded-xl border border-border/60 bg-background/40 p-3 hover:bg-muted/50">
                  <div>
                    <div className="text-sm font-medium">
                      {t("employee.permsLine", { min: p.late_minutes, date: formatDateIST(p.log_date) })}
                    </div>
                    <div className="text-xs text-muted-foreground">{p.status}</div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-muted-foreground" />
                </Link>
              ))}
              {myPerms.length === 0 && (
                <div className="rounded-xl border border-dashed border-border/60 p-6 text-center text-sm text-muted-foreground">
                  {t("employee.permsEmpty")}
                </div>
              )}
            </div>
          </GlassCard>

          {/* Quick actions */}
          <GlassCard className="p-5">
            <div className="mb-3 text-sm font-medium">{t("employee.quickActions")}</div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <Button asChild variant="outline"><Link to="/attendance">{t("personal.attendanceBtn")}</Link></Button>
              <Button asChild variant="outline"><Link to="/leaves">{t("personal.leavesBtn")}</Link></Button>
              <Button asChild variant="outline"><Link to="/attendance/permissions">{t("employee.permissionsBtn")}</Link></Button>
            </div>
          </GlassCard>
        </div>
      </div>
    );
  }


  return <AdminBentoDashboard
    t={t}
    user={user}
    employees={employees}
    employeesQ={employeesQ}
    attendance30Q={attendance30Q}
    leavePendingQ={leavePendingQ}
    permsQ={permsQ}
    payrollQ={payrollQ}
    welfareQ={welfareQ}
    advancesQ={advancesQ}
    leaderboardQ={leaderboardQ}
    discQ={discQ}
    employee={employee}
    myAttendance={myAttendance}
    myPresent={myPresent}
    myAbsent={myAbsent}
    myScore={myScore}
    myEvents={myEvents}
    myLeavesQ={myLeavesQ}
    totalEmployees={totalEmployees}
    pendingApprovals={pendingApprovals}
    payrollEstimate={payrollEstimate}
    criticalStaffingCount={criticalStaffingKpi.criticalStaffingCount}
    criticalStaffingSub={`of ${criticalStaffingKpi.totalOutlets} outlets · <${criticalStaffingKpi.threshold} staff`}
    criticalStaffingLoading={criticalStaffingKpi.isLoading}
    flightRiskCount={flightRisksKpi.flightRisksCount}
    flightRiskSub="Flagged / Pending resignation"
    flightRiskLoading={flightRisksKpi.isLoading}
    openTicketsCount={openTicketsKpi.openTicketsCount}
    openTicketsSub={<span>{openTicketsKpi.overdueTicketsCount} <span className="text-amber-600 font-medium">overdue (&gt;48hrs)</span></span>}
    openTicketsLoading={openTicketsKpi.isLoading}
    locationsQ={locationsQ}
    businessFunctionsQ={businessFunctionsQ}
    repeatedLate={repeatedLate}
    abscondRisks={abscondRisks}
    lowPerformers={lowPerformers}
    totalFines={totalFines}
    advancesIssued={advancesIssued}
    isAdmin={isAdmin}
  />;
};

/* ============================================================
   ADMIN BENTO DASHBOARD
   ============================================================ */
type AdminProps = {
  t: ReturnType<typeof useTranslation>["t"];
  user: ReturnType<typeof useAuth>["user"];
  employees: ReturnType<typeof useEmployees>["data"] extends infer D ? (D extends Array<infer X> ? X[] : never) : never;
  employeesQ: ReturnType<typeof useEmployees>;
  attendance30Q: ReturnType<typeof useAttendance>;
  leavePendingQ: ReturnType<typeof useLeaveRequests>;
  permsQ: ReturnType<typeof usePermissions>;
  payrollQ: ReturnType<typeof usePayrollList>;
  welfareQ: ReturnType<typeof useWelfareSummary>;
  advancesQ: ReturnType<typeof useQuery<Awaited<ReturnType<typeof advancesApi.list>>>>;
  leaderboardQ: ReturnType<typeof useLeaderboard>;
  discQ: ReturnType<typeof useDisciplinaryLogs>;
  employee: ReturnType<typeof useAuthProfile>["data"] extends infer D ? (D extends { employee: infer E } ? E : null) : null;
  myAttendance: ReturnType<typeof useAttendance>["data"];
  myPresent: number; myAbsent: number; myScore: number;
  myEvents: unknown[];
  myLeavesQ: ReturnType<typeof useLeaveRequests>;
  totalEmployees: number; pendingApprovals: number;
  payrollEstimate: number;
  criticalStaffingCount?: number; criticalStaffingSub?: string; criticalStaffingLoading?: boolean;
  flightRiskCount?: number; flightRiskSub?: string; flightRiskLoading?: boolean;
  openTicketsCount?: number; openTicketsSub?: React.ReactNode; openTicketsLoading?: boolean;
  locationsQ: ReturnType<typeof useLocations>;
  businessFunctionsQ: ReturnType<typeof useQuery<{ id: string; name: string }[]>>;
  repeatedLate: { employee: { first_name: string; last_name: string } | undefined; count: number }[];
  abscondRisks: { id: string; employee: { first_name: string; last_name: string } | undefined; count: number; employment_type: "R" | "NR" }[];
  lowPerformers: { first_name: string; last_name: string; score: number }[];
  totalFines: number; advancesIssued: number; isAdmin: boolean;
};

function AdminBentoDashboard(p: AdminProps) {
  const { t } = p;
  const chairman = useIsChairman();
  const [reqAdvOpen, setReqAdvOpen] = useState(false);
  const [apprOpen, setApprOpen] = useState(false);
  const [abscondTarget, setAbscondTarget] = useState<string | null>(null);

  // Inline approval mutations
  const decideLeave = useDecideLeave();
  const decidePerm = useDecidePermission();
  const approveAdv = useApproveAdvance();
  const rejectAdv = useRejectAdvance();
  const attestAdv = useAttestAdvance();

  const pendingAdvances = (p.advancesQ.data ?? []).filter(
    (a) => a.status === "pending_nominee" || a.status === "pending_hr"
  );
  const totalPending = p.pendingApprovals + pendingAdvances.length;


  // mask toggles
  const [reveal, setReveal] = useState<{ welfare: boolean; advances: boolean; bond: boolean }>({
    welfare: false, advances: false, bond: false,
  });
  const masked = "₹ ••••••";

  const joiningBondLiability = 0; // Wired via /joining-bond dashboard for exec/finance breakdown.
  const breathingDays: number | null = null; // TODO: wire to employees.breathing_period_end_date

  const { actions: quickActions, ids: quickActionIds, save: saveQuickActions } = useQuickActions();
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const openQuickDialog = (d: QuickActionDialog) => {
    if (d === "request_advance") setReqAdvOpen(true);
    else if (d === "appreciate") setApprOpen(true);
  };

  return (
    <div
      className={cn("min-h-[100dvh] -m-4 sm:-m-6 p-4 sm:p-6 bg-[hsl(var(--bento-bg))]")}
    >
      {chairman && (
        <div className="mb-4 flex items-center gap-2 rounded-2xl border border-accent/40 bg-accent/10 px-4 py-2.5 text-sm font-medium text-accent-foreground">
          <Shield className="h-4 w-4" /> View-only — Chairman access. Actions are disabled.
        </div>
      )}

      <div className="mb-4">
        <div className="space-y-3">
          <LeaveReminderBanner />
          <ShiftAssignmentReminderBanner />
          <LeaveApprovalReminderBanner />
        </div>
      </div>

      {/* Header */}

      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{t("header.title")}</h1>
          <p className="text-sm text-muted-foreground">
            {t("header.live", { date: formatDateIST(new Date()), email: p.user?.email ?? "" })}
          </p>
        </div>
      </div>

      <div
        className={cn(
          "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-6",
          chairman && "pointer-events-none opacity-60",
        )}
        aria-disabled={chairman}
      >
        {/* 1 — KPI strip */}
        <BentoCard className="col-span-1 md:col-span-2 lg:col-span-4 !p-0 overflow-hidden">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[hsl(var(--bento-border))] [&>*:nth-child(n+3)]:border-t sm:[&>*:nth-child(n+3)]:border-t-0 md:[&>*:nth-child(-n+3)]:border-t-0 md:[&>*:nth-child(n+4)]:border-t xl:[&>*]:border-t-0">
            <KpiSegment icon={Users} label={t("kpi.totalEmployees")} value={p.totalEmployees}
              sub={p.isAdmin ? t("kpi.orgWide") : t("kpi.visibleToYou")} loading={p.employeesQ.isLoading} />
            <KpiSegment icon={Store} label="CRITICAL STAFFING"
              value={p.criticalStaffingCount ?? 0} unit="Outlets"
              sub={p.criticalStaffingSub ?? "Below minimum headcount"}
              tint="warning" loading={p.criticalStaffingLoading} />
            <KpiSegment icon={UserMinus} label="FLIGHT RISKS"
              value={p.flightRiskCount ?? 0} unit="Employees"
              sub={p.flightRiskSub ?? "Flagged / Pending resignation"}
              tint="destructive" loading={p.flightRiskLoading} />
            <KpiSegment icon={LifeBuoy} label="OPEN HR TICKETS"
              value={p.openTicketsCount ?? 0} unit="Tickets"
              sub={p.openTicketsSub ?? <span>0 <span className="text-amber-600 font-medium">overdue (&gt;48hrs)</span></span>}
              loading={p.openTicketsLoading} />
            <KpiSegment icon={IndianRupee} label={t("kpi.payrollMonth")}
              value={paiseToRupees(p.payrollEstimate)}
              sub={t("kpi.processed", { count: p.payrollQ.data?.length ?? 0 })}
              loading={p.payrollQ.isLoading} />
          </div>
        </BentoCard>

        {/* 2 — Quick Actions */}
        <BentoCard className="col-span-1 md:col-span-2 lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <div className="text-sm font-semibold">Quick actions</div>
            <Button variant="ghost" size="sm"
              className="h-7 gap-1.5 text-xs text-muted-foreground"
              disabled={chairman}
              onClick={() => setCustomizeOpen(true)}>
              <SlidersHorizontal className="h-3.5 w-3.5" /> Customize
            </Button>
          </div>
          <QuickActionsGrid actions={quickActions} chairman={chairman} onOpenDialog={openQuickDialog} />
        </BentoCard>

        {/* 3 — Alerts & Approvals (merged) */}
        <BentoCard className="col-span-1 md:col-span-2 lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <ShieldAlert className="h-4 w-4 text-muted-foreground" /> Alerts & approvals
            </div>
            <Badge variant="secondary">{t("action.pending", { count: totalPending })}</Badge>
          </div>
          <div className="max-h-[420px] space-y-3 overflow-y-auto pr-1">
            <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Pending approvals</div>
            <div className="space-y-2">
              {(p.leavePendingQ.data ?? []).slice(0, 4).map((l) => {
                const emp = p.employees.find((e) => e.id === l.employee_id);
                return (
                  <div key={l.id} className="flex items-center justify-between gap-2 rounded-xl border border-[hsl(var(--bento-border))] bg-background/40 p-3">
                    <Link to="/leaves" className="min-w-0 flex-1 hover:opacity-80">
                      <div className="text-sm font-medium truncate">
                        {t("action.leaveLine", { name: emp ? `${emp.first_name} ${emp.last_name}` : t("action.employeeFallback") })}
                      </div>
                      <div className="text-xs text-muted-foreground truncate">
                        {l.leave_type} · {formatDateIST(l.start_date)} → {formatDateIST(l.end_date)}
                      </div>
                    </Link>
                    {p.isAdmin && (
                      <div className="flex gap-1 shrink-0">
                        <Button size="sm" variant="outline" className="h-7 px-2 text-xs"
                          disabled={decideLeave.isPending}
                          onClick={() => decideLeave.mutate({ id: l.id, decision: "APPROVED" })}>Approve</Button>
                        <Button size="sm" variant="ghost" className="h-7 px-2 text-xs"
                          disabled={decideLeave.isPending}
                          onClick={() => decideLeave.mutate({ id: l.id, decision: "REJECTED" })}>Reject</Button>
                      </div>
                    )}
                  </div>
                );
              })}
              {(p.permsQ.data ?? []).filter((q) => q.status === "PENDING").slice(0, 4).map((q) => {
                const emp = p.employees.find((e) => e.id === q.employee_id);
                return (
                  <div key={q.id} className="flex items-center justify-between gap-2 rounded-xl border border-[hsl(var(--bento-border))] bg-background/40 p-3">
                    <Link to="/attendance/permissions" className="min-w-0 flex-1 hover:opacity-80">
                      <div className="text-sm font-medium truncate">
                        {t("action.permissionLine", { name: emp ? `${emp.first_name} ${emp.last_name}` : t("action.employeeFallback") })}
                      </div>
                      <div className="text-xs text-muted-foreground truncate">
                        {t("action.lateMin", { min: q.late_minutes, date: formatDateIST(q.log_date) })}
                      </div>
                    </Link>
                    {p.isAdmin && (
                      <div className="flex gap-1 shrink-0">
                        <Button size="sm" variant="outline" className="h-7 px-2 text-xs"
                          disabled={decidePerm.isPending}
                          onClick={() => decidePerm.mutate({ id: q.id, decision: "APPROVED" })}>Approve</Button>
                        <Button size="sm" variant="ghost" className="h-7 px-2 text-xs"
                          disabled={decidePerm.isPending}
                          onClick={() => decidePerm.mutate({ id: q.id, decision: "REJECTED" })}>Reject</Button>
                      </div>
                    )}
                  </div>
                );
              })}
              {pendingAdvances.slice(0, 4).map((a) => {
                const emp = p.employees.find((e) => e.id === a.employee_id);
                const isAttester = a.attester_employee_id === p.employee?.id;
                const adminStage = a.status === "pending_hr";
                return (
                  <div key={a.id} className="flex items-center justify-between gap-2 rounded-xl border border-[hsl(var(--bento-border))] bg-background/40 p-3">
                    <Link to="/advances" className="min-w-0 flex-1 hover:opacity-80">
                      <div className="text-sm font-medium truncate">
                        Advance — {emp ? `${emp.first_name} ${emp.last_name}` : t("action.employeeFallback")}
                      </div>
                      <div className="text-xs text-muted-foreground truncate">
                        {paiseToRupees(a.amount_paise)} · {a.status === "pending_nominee" ? "Awaiting nominee" : "Awaiting HR"}
                      </div>
                    </Link>
                    <div className="flex gap-1 shrink-0">
                      {p.isAdmin && adminStage && (
                        <>
                          <Button size="sm" variant="outline" className="h-7 px-2 text-xs"
                            disabled={approveAdv.isPending}
                            onClick={() => approveAdv.mutate(a.id)}>Approve</Button>
                          <Button size="sm" variant="ghost" className="h-7 px-2 text-xs"
                            disabled={rejectAdv.isPending}
                            onClick={() => rejectAdv.mutate({ id: a.id, reason: "Declined" })}>Reject</Button>
                        </>
                      )}
                      {isAttester && a.status === "pending_nominee" && (
                        <>
                          <Button size="sm" variant="outline" className="h-7 px-2 text-xs"
                            disabled={attestAdv.isPending}
                            onClick={() => attestAdv.mutate({ id: a.id, approve: true })}>Attest</Button>
                          <Button size="sm" variant="ghost" className="h-7 px-2 text-xs"
                            disabled={attestAdv.isPending}
                            onClick={() => attestAdv.mutate({ id: a.id, approve: false, reason: "Declined" })}>Decline</Button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
              {totalPending === 0 && (
                <div className="rounded-xl border border-dashed border-[hsl(var(--bento-border))] p-4 text-center text-xs text-muted-foreground">
                  {t("action.nothing")}
                </div>
              )}
            </div>


            <div className="pt-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Alerts</div>
            <AlertSection title={t("alerts.repeatedLate")} icon={Clock}
              items={p.repeatedLate.map((r) => ({
                label: `${r.employee!.first_name} ${r.employee!.last_name}`,
                meta: t("alerts.lateDays", { count: r.count }),
              }))} empty={t("alerts.noRepeat")} />
            <div className="rounded-xl border border-border/60 bg-background/40 p-3">
              <div className="mb-2 flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                <AlertTriangle className="h-3.5 w-3.5 text-muted-foreground" />
                {t("alerts.abscondRisk")}
              </div>
              {p.abscondRisks.length === 0 ? (
                <div className="text-xs text-muted-foreground">{t("alerts.noRisk")}</div>
              ) : (
                <div className="space-y-1.5">
                  {p.abscondRisks.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      disabled={chairman}
                      onClick={() => !chairman && setAbscondTarget(r.id)}
                      className="flex w-full items-center justify-between rounded-lg border border-red-200/60 bg-red-50/40 px-2.5 py-2 text-left text-sm transition hover:bg-red-50 hover:border-red-300 disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="inline-block h-2 w-2 shrink-0 rounded-full bg-red-500" />
                        <span className="truncate text-red-700 font-medium">
                          {r.employee!.first_name} {r.employee!.last_name}
                          <span className="ml-1 text-[10px] font-semibold uppercase text-red-500">({r.employment_type})</span>
                        </span>
                      </span>
                      <span className="shrink-0 text-[10px] uppercase tracking-wider text-red-600">Action required</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <AlertSection title={t("alerts.lowPerformers")} icon={TrendingDown}
              items={p.lowPerformers.map((r) => ({
                label: `${r.first_name} ${r.last_name}`,
                meta: t("alerts.scoreLine", { score: r.score }),
              }))} empty={t("alerts.noBelowZero")} />
          </div>
        </BentoCard>

        {/* 4 — Attendance insights (by Outlet & Department) */}
        <BentoCard className="col-span-1 md:col-span-2 lg:col-span-3">
          <AttendanceInsightsCard
            employees={p.employees}
            attendance={p.attendance30Q.data ?? []}
            locations={p.locationsQ.data ?? []}
            departments={p.businessFunctionsQ.data ?? []}
            loading={
              p.employeesQ.isLoading ||
              p.attendance30Q.isLoading ||
              p.locationsQ.isLoading ||
              p.businessFunctionsQ.isLoading
            }
          />
        </BentoCard>

        {/* 5 — Top Performers */}
        <BentoCard className="col-span-1 md:col-span-2 lg:col-span-1">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Trophy className="h-4 w-4 text-accent" /> {t("leaderboard.title")}
            </div>
            <Link to="/leaderboard" className="text-xs text-primary hover:underline">{t("leaderboard.viewAll")}</Link>
          </div>
          <div className="space-y-2">
            {(p.leaderboardQ.data ?? []).slice(0, 5).map((r, i) => (
              <div key={r.employee_id}
                className="flex items-center justify-between rounded-xl border border-[hsl(var(--bento-border))] p-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className={cn(
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold",
                    i === 0 ? "bg-accent/20 text-accent-foreground" : "bg-muted text-muted-foreground",
                  )}>#{i + 1}</div>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium">{r.first_name} {r.last_name}</div>
                    <div className="text-[10px] text-muted-foreground">{r.employee_code}</div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1 text-xs font-semibold">
                  {r.score >= 0
                    ? <TrendingUp className="h-3 w-3 text-emerald-500" />
                    : <TrendingDown className="h-3 w-3 text-muted-foreground" />}
                  {r.score}
                </div>
              </div>
            ))}
            {(p.leaderboardQ.data ?? []).length === 0 && !p.leaderboardQ.isLoading && (
              <div className="rounded-xl border border-dashed border-[hsl(var(--bento-border))] p-4 text-center text-xs text-muted-foreground">
                {t("leaderboard.noScores")}
              </div>
            )}
          </div>
        </BentoCard>

        {/* 6 — Financial snapshot */}
        <BentoCard className="col-span-1 md:col-span-2 lg:col-span-2">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <Wallet className="h-4 w-4 text-muted-foreground" /> {t("finance.title")}
          </div>
          <div className="space-y-2">
            <MaskedFinanceRow label={t("finance.welfare")}
              value={paiseToRupees(p.totalFines)}
              sub={t("finance.welfareSub", { count: p.welfareQ.data?.entries.length ?? 0 })}
              revealed={reveal.welfare}
              onToggle={() => !chairman && setReveal((s) => ({ ...s, welfare: !s.welfare }))}
              masked={masked} disabled={chairman} />
            <MaskedFinanceRow label={t("finance.advances")}
              value={paiseToRupees(p.advancesIssued)}
              sub={t("finance.advancesSub", { count: p.advancesQ.data?.length ?? 0 })}
              revealed={reveal.advances}
              onToggle={() => !chairman && setReveal((s) => ({ ...s, advances: !s.advances }))}
              masked={masked} disabled={chairman} />
            <MaskedFinanceRow label="Joining Bond"
              value={paiseToRupees(joiningBondLiability)}
              sub="Active bond liability"
              revealed={reveal.bond}
              onToggle={() => !chairman && setReveal((s) => ({ ...s, bond: !s.bond }))}
              masked={masked} disabled={chairman} />
          </div>
          <div className="mt-3 flex gap-2">
            <Button asChild size="sm" variant="outline" className="flex-1">
              <Link to="/payroll/welfare">{t("finance.welfareBtn")}</Link>
            </Button>
            <Button asChild size="sm" variant="outline" className="flex-1">
              <Link to="/payroll">{t("finance.payrollBtn")}</Link>
            </Button>
          </div>
        </BentoCard>

        {/* 7 — Your snapshot */}
        <BentoCard className="col-span-1 md:col-span-2 lg:col-span-2">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <Sparkles className="h-4 w-4 text-accent" /> {t("personal.title")}
          </div>
          {!p.employee ? (
            <div className="text-sm text-muted-foreground">{t("personal.notLinked")}</div>
          ) : (
            <div className="space-y-2">
              <FinanceRow label={t("personal.myScore")}
                value={<span className="flex items-center gap-1">{p.myScore}
                  {p.myScore >= 0
                    ? <TrendingUp className="h-3.5 w-3.5 text-emerald-500" />
                    : <TrendingDown className="h-3.5 w-3.5 text-muted-foreground" />}
                </span>} sub={t("personal.events", { count: p.myEvents.length })} />
              <FinanceRow label={t("personal.attendance30")}
                value={`${p.myPresent}/${(p.myAttendance ?? []).length}`}
                sub={t("personal.absentCount", { count: p.myAbsent })} />
              <FinanceRow label={t("personal.openLeaves")}
                value={(p.myLeavesQ.data ?? []).filter((l) => l.status === "PENDING").length}
                sub={t("personal.leavesTotal", { count: p.myLeavesQ.data?.length ?? 0 })} />
              <FinanceRow label="Breathing-Period Tracker"
                value={breathingDays !== null ? `${breathingDays} days left` : "—"}
                sub="Probation / onboarding window" />
            </div>
          )}
        </BentoCard>
      </div>

      <RequestAdvanceWithPinDialog open={reqAdvOpen} onOpenChange={setReqAdvOpen} />
      <QuickActionsCustomizeDialog
        open={customizeOpen}
        onOpenChange={setCustomizeOpen}
        currentIds={quickActionIds}
        onSave={saveQuickActions}
      />
      <AppreciateWithPinDialog open={apprOpen} onOpenChange={setApprOpen} />
      <AbscondActionDialog
        open={!!abscondTarget}
        onOpenChange={(v) => { if (!v) setAbscondTarget(null); }}
        employeeId={abscondTarget}
      />
    </div>
  );
}

function KpiSegment({
  icon: Icon, label, value, unit, sub, tint, loading,
}: {
  icon: React.ElementType; label: string; value: React.ReactNode; unit?: string; sub?: React.ReactNode;
  tint?: "primary" | "accent" | "warning" | "destructive"; loading?: boolean;
}) {
  const tone =
    tint === "primary" ? "text-primary bg-primary/10"
    : tint === "accent" ? "text-accent-foreground bg-accent/15"
    : tint === "warning" ? "text-amber-600 bg-amber-100"
    : tint === "destructive" ? "text-red-600 bg-red-100"
    : "text-foreground/70 bg-muted";
  return (
    <div className="flex items-start gap-3 p-4 sm:p-5 min-w-0">
      <div className={cn("shrink-0 rounded-xl p-2", tone)}>
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground truncate">{label}</div>
        {loading ? <Skeleton className="h-7 w-16" /> : (
          <div className="flex items-baseline gap-1.5 flex-wrap">
            <span className="text-2xl font-semibold tracking-tight sm:text-3xl leading-none">{value}</span>
            {unit && <span className="text-xs font-medium text-muted-foreground">{unit}</span>}
          </div>
        )}
        {sub && <div className="text-[11px] text-muted-foreground break-words">{sub}</div>}
      </div>
    </div>
  );
}

function MaskedFinanceRow({
  label, value, sub, revealed, onToggle, masked, disabled,
}: {
  label: string; value: React.ReactNode; sub?: string;
  revealed: boolean; onToggle: () => void; masked: string; disabled?: boolean;
}) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-[hsl(var(--bento-border))] p-3">
      <div className="min-w-0">
        <div className="text-xs text-muted-foreground">{label}</div>
        {sub && <div className="text-[11px] text-muted-foreground/70">{sub}</div>}
      </div>
      <div className="flex items-center gap-2">
        <div className="text-sm font-semibold tabular-nums">{revealed ? value : masked}</div>
        <button type="button" onClick={onToggle} disabled={disabled}
          className="rounded-md p-1 text-muted-foreground hover:bg-muted disabled:opacity-50"
          aria-label={revealed ? "Hide value" : "Reveal value"}>
          {revealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
        </button>
      </div>
    </div>
  );
}


function FinanceRow({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-border/60 bg-background/40 p-3">
      <div>
        <div className="text-xs text-muted-foreground">{label}</div>
        {sub && <div className="text-[11px] text-muted-foreground/70">{sub}</div>}
      </div>
      <div className="text-sm font-semibold">{value}</div>
    </div>
  );
}

function AlertSection({
  title, icon: Icon, items, empty, tone,
}: {
  title: string; icon: React.ElementType;
  items: { label: string; meta: string }[]; empty: string;
  tone?: "destructive";
}) {
  return (
    <div className="rounded-xl border border-border/60 bg-background/40 p-3">
      <div className="mb-2 flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
        <Icon className="h-3.5 w-3.5 text-muted-foreground" />
        {title}
      </div>
      {items.length === 0 ? (
        <div className="text-xs text-muted-foreground">{empty}</div>
      ) : (
        <div className="space-y-1.5">
          {items.map((it, i) => (
            <div key={i} className="flex items-center justify-between text-sm">
              <span className="truncate">{it.label}</span>
              <span className="text-xs text-muted-foreground">{it.meta}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}




export default Index;
