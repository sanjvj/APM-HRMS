import { useParams, Link } from "@/lib/router-compat";
import { useReferral, useReferralActions } from "@/features/referrals/hooks";
import { ReferralStatusBadge, rupees } from "@/components/referrals/ReferralStatusBadge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useHasRole } from "@/features/auth/useRoles";
import { ArrowLeft, ExternalLink, CheckCircle2, HandCoins } from "lucide-react";
import { useState } from "react";

const NEXT_ACTIONS: Record<string, { to: string; label: string }[]> = {
  SUBMITTED: [{ to: "UNDER_REVIEW", label: "Start review" }, { to: "REJECTED", label: "Reject" }],
  UNDER_REVIEW: [{ to: "SCREENING", label: "Move to screening" }, { to: "REJECTED", label: "Reject" }],
  SCREENING: [{ to: "INTERVIEW_SCHEDULED", label: "Schedule interview" }, { to: "REJECTED", label: "Reject" }],
  INTERVIEW_SCHEDULED: [{ to: "INTERVIEW_COMPLETED", label: "Mark interviewed" }, { to: "REJECTED", label: "Reject" }],
  INTERVIEW_COMPLETED: [{ to: "SELECTED", label: "Select" }, { to: "REJECTED", label: "Reject" }],
  SELECTED: [{ to: "OFFER_RELEASED", label: "Release offer" }, { to: "REJECTED", label: "Reject" }],
  OFFER_RELEASED: [{ to: "OFFER_ACCEPTED", label: "Offer accepted" }, { to: "REJECTED", label: "Reject" }],
  OFFER_ACCEPTED: [{ to: "JOINED", label: "Mark joined" }, { to: "REJECTED", label: "Reject" }],
  JOINED: [{ to: "PROBATION", label: "Start probation" }],
  PROBATION: [],
};

export default function ReferralDetailPage() {
  const { id } = useParams<{ id: string }>();
  const q = useReferral(id);
  const isHR = useHasRole(["MD", "MANAGER"]);
  const { updateStatus, markConfirmed, approveReward, markPaid, withdraw } = useReferralActions();
  const [period, setPeriod] = useState(new Date().toISOString().slice(0, 7));

  if (q.isLoading) return <div className="p-6 text-sm text-muted-foreground">Loading…</div>;
  if (!q.data) return <div className="p-6 text-sm">Not found</div>;

  const { referral: r, events, reward, resume_url } = q.data;
  const next = NEXT_ACTIONS[r.lifecycle_status] ?? [];

  return (
    <div className="p-4 md:p-6 space-y-5">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Link to="/referrals" className="flex items-center gap-1 hover:text-foreground"><ArrowLeft className="h-4 w-4" />Back</Link>
        <span>·</span><span className="font-mono">{r.referral_code}</span>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{r.candidate_name}</h1>
          <div className="text-sm text-muted-foreground">
            {r.position ?? r.preferred_position ?? "—"} · Referred by {r.referrer?.first_name} {r.referrer?.last_name} ({r.referrer?.employee_code})
          </div>
        </div>
        <ReferralStatusBadge status={r.lifecycle_status} className="text-sm px-3 py-1" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2"><CardTitle className="text-base">Candidate details</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 text-sm">
            <Info label="Email" value={r.candidate_email} />
            <Info label="Mobile" value={r.candidate_phone} />
            <Info label="Current company" value={r.current_company} />
            <Info label="Current designation" value={r.current_designation} />
            <Info label="Experience" value={r.experience_years ? `${r.experience_years} yrs` : null} />
            <Info label="Notice period" value={r.notice_period_days ? `${r.notice_period_days} days` : null} />
            <Info label="Expected salary" value={rupees(r.expected_salary_paise)} />
            <Info label="Relationship" value={r.relationship} />
            <div className="col-span-2"><Info label="Skills" value={r.skills?.join(", ")} /></div>
            <div className="col-span-2"><Info label="Remarks" value={r.remarks} /></div>
            {resume_url && (
              <div className="col-span-2">
                <a href={resume_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-primary hover:underline">
                  <ExternalLink className="h-4 w-4" />View resume
                </a>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Reward</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            <Info label="Amount" value={rupees(r.reward_amount_paise ?? reward?.amount_paise)} />
            <Info label="State" value={r.reward_state} />
            <Info label="Paid on" value={r.reward_paid_on} />
            <Info label="Payroll period" value={r.reward_payroll_period} />
            {isHR && r.reward_state === "ELIGIBLE" && (
              <>
                <Button size="sm" variant="secondary" className="w-full" onClick={() => approveReward.mutate(r.id)}>
                  Approve reward
                </Button>
                <div className="flex gap-2">
                  <input value={period} onChange={(e) => setPeriod(e.target.value)} placeholder="YYYY-MM" className="flex-1 border rounded-sm px-2 text-sm" />
                  <Button size="sm" onClick={() => markPaid.mutate({ id: r.id, payroll_period: period })}>
                    <HandCoins className="h-4 w-4 mr-1" />Mark paid
                  </Button>
                </div>
              </>
            )}
            {isHR && r.reward_state === "APPROVED" && (
              <div className="flex gap-2">
                <input value={period} onChange={(e) => setPeriod(e.target.value)} placeholder="YYYY-MM" className="flex-1 border rounded-sm px-2 text-sm" />
                <Button size="sm" onClick={() => markPaid.mutate({ id: r.id, payroll_period: period })}>Mark paid</Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {isHR && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">HR actions</CardTitle></CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {next.map((n) => (
              <Button key={n.to} size="sm" variant={n.to === "REJECTED" ? "destructive" : "secondary"}
                onClick={() => updateStatus.mutate({ id: r.id, to: n.to as any })}>
                {n.label}
              </Button>
            ))}
            {r.lifecycle_status === "PROBATION" && (
              <Button size="sm" onClick={() => markConfirmed.mutate(r.id)}>
                <CheckCircle2 className="h-4 w-4 mr-1" />Confirm employee
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Timeline</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {events.length === 0 && <div className="text-sm text-muted-foreground">No events yet.</div>}
          {events.map((ev) => (
            <div key={ev.id} className="flex items-start gap-3 text-sm">
              <div className="w-2 h-2 mt-1.5 rounded-full bg-primary" />
              <div className="flex-1">
                <div className="font-medium">
                  {ev.from_status ? `${ev.from_status.split("_").join(" ")} → ` : ""}
                  {ev.to_status.split("_").join(" ")}
                </div>
                {ev.notes && <div className="text-xs text-muted-foreground">{ev.notes}</div>}
              </div>
              <div className="text-xs text-muted-foreground">{new Date(ev.created_at).toLocaleString()}</div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

function Info({ label, value }: { label: string; value: any }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-sm font-medium">{value ?? "—"}</div>
    </div>
  );
}
