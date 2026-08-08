import { useState } from "react";
import { Link } from "@/lib/router-compat";
import { useReferralsList, useReferralStats } from "@/features/referrals/hooks";
import { SubmitReferralDialog } from "@/components/referrals/SubmitReferralDialog";
import { ReferralStatusBadge, rupees } from "@/components/referrals/ReferralStatusBadge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Plus, TrendingUp, CheckCircle2, IndianRupee, Award, Clock } from "lucide-react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from "recharts";

export default function MyReferralsPage() {
  const [open, setOpen] = useState(false);
  const list = useReferralsList();
  const stats = useReferralStats("me");
  const s = stats.data ?? {};
  const t = s.totals ?? {};

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm text-muted-foreground">
          Every candidate who completes probation earns you <span className="font-semibold text-foreground">₹1,000</span>.
        </div>
        <Button onClick={() => setOpen(true)}><Plus className="mr-2 h-4 w-4" />Submit referral</Button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <Kpi label="Total" value={t.total ?? 0} icon={TrendingUp} tint="bg-slate-50" />
        <Kpi label="In pipeline" value={t.in_pipeline ?? 0} icon={Clock} tint="bg-blue-50" />
        <Kpi label="Joined" value={t.joined ?? 0} icon={CheckCircle2} tint="bg-emerald-50" />
        <Kpi label="Confirmed" value={t.confirmed ?? 0} icon={Award} tint="bg-teal-50" />
        <Kpi label="Rewards paid" value={rupees((t.reward_paid ?? 0) * (s.totals?.reward_paid ? (s?.rewardPaisePaid ?? 0) / Math.max(1, t.reward_paid) : 0))} icon={IndianRupee} tint="bg-amber-50" />
        <Kpi label="Success rate" value={`${Math.round(s.successRate ?? 0)}%`} icon={TrendingUp} tint="bg-fuchsia-50" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2"><CardTitle className="text-base">Recruitment funnel</CardTitle></CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={s.funnel ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="stage" tick={{ fontSize: 10 }} interval={0} angle={-25} textAnchor="end" height={70} />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="count" fill="hsl(var(--primary))" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Snapshot</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            <Row label="Conversion rate" value={`${Math.round(s.conversionRate ?? 0)}%`} />
            <Row label="Probation success" value={`${Math.round(s.probationRate ?? 0)}%`} />
            <Row label="Avg hiring time" value={`${Math.round(s.avgHiringDays ?? 0)} days`} />
            <Row label="Avg confirmation" value={`${Math.round(s.avgConfirmDays ?? 0)} days`} />
            <Row label="Total reward earned" value={rupees(s.rewardPaisePaid)} />
            <Row label="Pending eligible" value={t.reward_eligible ?? 0} />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">My referrals</CardTitle></CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Code</TableHead><TableHead>Candidate</TableHead><TableHead>Position</TableHead>
                <TableHead>Status</TableHead><TableHead>Reward</TableHead><TableHead>Submitted</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(list.data ?? []).map((r) => (
                <TableRow key={r.id} className="cursor-pointer">
                  <TableCell><Link to={`/referrals/${r.id}`} className="text-primary hover:underline font-mono text-xs">{r.referral_code}</Link></TableCell>
                  <TableCell><div className="font-medium">{r.candidate_name}</div><div className="text-xs text-muted-foreground">{r.candidate_email ?? r.candidate_phone ?? ""}</div></TableCell>
                  <TableCell>{r.position ?? r.preferred_position ?? "—"}</TableCell>
                  <TableCell><ReferralStatusBadge status={r.lifecycle_status} /></TableCell>
                  <TableCell>{r.reward_state === "PAID" ? <span className="text-emerald-700">{rupees(r.reward_amount_paise)} paid</span> : r.reward_state}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{new Date(r.created_at).toLocaleDateString()}</TableCell>
                </TableRow>
              ))}
              {(list.data ?? []).length === 0 && (
                <TableRow><TableCell colSpan={6} className="text-center text-sm text-muted-foreground py-8">No referrals yet. Submit your first one!</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <SubmitReferralDialog open={open} onOpenChange={setOpen} />
    </div>
  );
}

function Kpi({ label, value, icon: Icon, tint }: any) {
  return (
    <Card className="border-0 shadow-xs">
      <CardContent className={`p-3 ${tint}`}>
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground">{label}</span>
          <Icon className="h-3.5 w-3.5 text-muted-foreground" />
        </div>
        <div className="mt-1.5 text-2xl font-semibold tabular-nums">{value}</div>
      </CardContent>
    </Card>
  );
}
function Row({ label, value }: any) {
  return <div className="flex items-center justify-between"><span className="text-muted-foreground">{label}</span><span className="font-medium">{value}</span></div>;
}
