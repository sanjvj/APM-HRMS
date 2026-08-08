import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2, DoorOpen, Users, Clock, Wallet, CheckCircle2 } from "lucide-react";
import { exitApi } from "@/api/exit";
import { paiseToRupees } from "@/lib/format";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend,
} from "recharts";

const COLORS = ["#8B1F2A", "#c56769", "#d4a04c", "#5d8fbd", "#6ab04c", "#8e7bb8", "#6c757d"];

export default function HrExitDashboardPage() {
  const q = useQuery({ queryKey: ["exit-hr-dash"], queryFn: () => exitApi.hrDashboard() });
  const d = q.data;

  if (q.isLoading) {
    return <div className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading dashboard…</div>;
  }
  if (!d) return null;

  const byType = Object.entries(d.by_type ?? {}).map(([k, v]) => ({ name: k.replace(/_/g," "), value: v as number }));
  const byMonth = Object.entries(d.by_month ?? {}).sort().map(([k, v]) => ({ month: k, count: v as number }));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Kpi icon={<DoorOpen className="h-4 w-4" />} label="Total exit requests" value={d.total} />
        <Kpi icon={<Clock className="h-4 w-4" />} label="Pending approvals" value={d.pending_approvals} tone="amber" />
        <Kpi icon={<Users className="h-4 w-4" />} label="In notice period" value={d.in_notice} />
        <Kpi icon={<Wallet className="h-4 w-4" />} label="F&F pending" value={d.fnf_pending} tone="amber" />
        <Kpi icon={<Wallet className="h-4 w-4" />} label="Total F&F liability" value={paiseToRupees(d.liability)} tone="rose" span={2} />
        <Kpi icon={<CheckCircle2 className="h-4 w-4" />} label="F&F paid to date" value={paiseToRupees(d.paid)} tone="emerald" span={2} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader><CardTitle className="text-base">Exit type distribution</CardTitle></CardHeader>
          <CardContent style={{ height: 280 }}>
            {byType.length === 0 ? <Empty /> : (
              <ResponsiveContainer><PieChart>
                <Pie data={byType} dataKey="value" nameKey="name" outerRadius={90} label>
                  {byType.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Legend /><Tooltip />
              </PieChart></ResponsiveContainer>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base">Monthly exit trend</CardTitle></CardHeader>
          <CardContent style={{ height: 280 }}>
            {byMonth.length === 0 ? <Empty /> : (
              <ResponsiveContainer><BarChart data={byMonth}>
                <XAxis dataKey="month" tick={{ fontSize: 11 }} /><YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip /><Bar dataKey="count" fill="#8B1F2A" radius={[4,4,0,0]} />
              </BarChart></ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Empty() { return <div className="h-full flex items-center justify-center text-sm text-muted-foreground">No data yet</div>; }

function Kpi({ icon, label, value, tone = "slate", span = 1 }:
  { icon: React.ReactNode; label: string; value: any; tone?: "slate"|"amber"|"rose"|"emerald"; span?: number }) {
  const toneCls = {
    slate: "bg-slate-50 text-slate-700 border-slate-200",
    amber: "bg-amber-50 text-amber-800 border-amber-200",
    rose:  "bg-rose-50 text-rose-800 border-rose-200",
    emerald:"bg-emerald-50 text-emerald-800 border-emerald-200",
  }[tone];
  return (
    <Card className={`border ${toneCls} md:col-span-${span}`}>
      <CardContent className="p-4">
        <div className="flex items-center gap-2 text-[11px] uppercase tracking-wide">{icon}{label}</div>
        <div className="mt-2 text-2xl font-semibold">{value}</div>
      </CardContent>
    </Card>
  );
}
