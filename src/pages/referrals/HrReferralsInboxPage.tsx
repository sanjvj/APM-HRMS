import { useMemo, useState } from "react";
import { Link } from "@/lib/router-compat";
import { useReferralsList } from "@/features/referrals/hooks";
import { ReferralStatusBadge } from "@/components/referrals/ReferralStatusBadge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const STATUSES = ["ALL","SUBMITTED","UNDER_REVIEW","SCREENING","INTERVIEW_SCHEDULED","INTERVIEW_COMPLETED","SELECTED","OFFER_RELEASED","OFFER_ACCEPTED","JOINED","PROBATION","CONFIRMED","REWARD_ELIGIBLE","REWARD_APPROVED","REWARD_PAID","REJECTED","WITHDRAWN"];

export default function HrReferralsInboxPage() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("ALL");
  const list = useReferralsList({ scope: "all", status: status === "ALL" ? undefined : status });
  const rows = useMemo(() => (list.data ?? []).filter((r) => {
    if (!q) return true;
    const s = q.toLowerCase();
    return [r.referral_code, r.candidate_name, r.candidate_email, r.candidate_phone, r.position, r.preferred_position].filter(Boolean).some((v: any) => String(v).toLowerCase().includes(s));
  }), [list.data, q]);

  return (
    <Card>
      <CardHeader className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <CardTitle className="text-base">HR referral inbox</CardTitle>
        <div className="flex gap-2">
          <Input placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} className="w-56" />
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="w-52"><SelectValue /></SelectTrigger>
            <SelectContent>{STATUSES.map((s) => <SelectItem key={s} value={s}>{s.split("_").join(" ")}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Code</TableHead><TableHead>Candidate</TableHead><TableHead>Position</TableHead>
              <TableHead>Referrer</TableHead><TableHead>Status</TableHead><TableHead>Reward</TableHead><TableHead>Submitted</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell><Link to={`/referrals/${r.id}`} className="text-primary hover:underline font-mono text-xs">{r.referral_code}</Link></TableCell>
                <TableCell><div className="font-medium">{r.candidate_name}</div><div className="text-xs text-muted-foreground">{r.candidate_email ?? r.candidate_phone ?? ""}</div></TableCell>
                <TableCell>{r.position ?? r.preferred_position ?? "—"}</TableCell>
                <TableCell className="text-xs">{r.referrer?.employee_code} · {r.referrer?.first_name} {r.referrer?.last_name}</TableCell>
                <TableCell><ReferralStatusBadge status={r.lifecycle_status} /></TableCell>
                <TableCell className="text-xs">{r.reward_state}</TableCell>
                <TableCell className="text-xs text-muted-foreground">{new Date(r.created_at).toLocaleDateString()}</TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && <TableRow><TableCell colSpan={7} className="text-center text-sm text-muted-foreground py-8">No referrals.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
