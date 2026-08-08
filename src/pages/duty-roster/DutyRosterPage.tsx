import { useEffect, useMemo, useRef, useState } from "react";
import { Calendar } from "@/components/ui/calendar";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/hooks/use-toast";
import { CalendarDays } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useMyRoster, useSubmitRoster, useRosterEligibility, monthKey } from "@/features/duty-roster/hooks";
import { TeamShiftAssignmentsCard } from "@/components/duty-roster/TeamShiftAssignmentsCard";
import { TeamRosterView } from "@/components/duty-roster/TeamRosterView";
import { RosterSubNav } from "@/components/duty-roster/RosterSubNav";
import { MyShiftCard } from "@/components/duty-roster/MyShiftCard";
import { MyPointsCard } from "@/components/duty-roster/MyPointsCard";

import { cn } from "@/lib/utils";


const REQUIRED_DAYS = 4;

function formatMonth(monthISO: string): string {
  const d = new Date(monthISO);
  return d.toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

function toISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export default function DutyRosterPage() {
  const month = monthKey();
  const monthDate = new Date(month);
  const { eligible, unset: prefUnset, loading: roleLoading } = useRosterEligibility();
  const rosterQ = useMyRoster(month);
  const submitMut = useSubmitRoster();

  const [selected, setSelected] = useState<Date[]>([]);
  const existing = rosterQ.data;

  const monthStart = useMemo(() => new Date(monthDate.getFullYear(), monthDate.getMonth(), 1), [month]);
  const monthEnd = useMemo(() => new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 0), [month]);

  // Surface unread shift-change notifications once, non-intrusively.
  const shownRef = useRef(false);
  useEffect(() => {
    if (shownRef.current) return;
    shownRef.current = true;
    (async () => {
      const { data } = await supabase
        .from("notifications")
        .select("id, title, body")
        .eq("category", "SHIFT")
        .is("read_at", null)
        .order("created_at", { ascending: false })
        .limit(1);
      const n = data?.[0];
      if (!n) return;
      toast({ title: n.title, description: n.body ?? undefined });
      await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("category", "SHIFT").is("read_at", null);
    })();
  }, []);



  const handleSelect = (dates: Date[] | undefined) => {
    const next = dates ?? [];
    if (next.length > REQUIRED_DAYS) {
      toast({ title: `Pick only ${REQUIRED_DAYS} days`, variant: "destructive" });
      return;
    }
    setSelected(next);
  };

  const submit = async () => {
    if (selected.length !== REQUIRED_DAYS) {
      toast({ title: `Please pick exactly ${REQUIRED_DAYS} days`, variant: "destructive" });
      return;
    }
    try {
      await submitMut.mutateAsync({
        month,
        leaveDates: selected.map(toISO).sort(),
        existingId: existing?.status === "REJECTED" ? existing.id : null,
      });
      toast({ title: "Leave days sent for approval", description: `Your ${REQUIRED_DAYS} days for ${formatMonth(month)} are waiting on your reporting manager.` });
      setSelected([]);
    } catch (e: unknown) {
      toast({ title: "Couldn't submit", description: (e as Error).message, variant: "destructive" });
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2">
            <CalendarDays className="h-6 w-6 text-primary" />
            Duty Roster
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Plan your working days and monthly leaves. {formatMonth(month)}.
          </p>
        </div>
      </header>

      <RosterSubNav />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">My monthly leaves — {formatMonth(month)}</CardTitle>
          <CardDescription>
            {eligible
              ? `Pick exactly ${REQUIRED_DAYS} leave days for this month. All other days (including weekends) are working days.`
              : prefUnset
                ? "Your off preference hasn't been recorded yet."
                : "You're on weekly offs — no monthly leave roster to submit."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {roleLoading || rosterQ.isLoading ? (
            <div className="text-sm text-muted-foreground">Loading…</div>
          ) : prefUnset ? (
            <div className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
              HR hasn't recorded whether you take weekly offs or monthly leaves. Ask your HR admin to set your off
              preference on your profile — the leave picker appears here once it's set to monthly leave.
            </div>
          ) : !eligible ? (
            <div className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
              Your profile is set to weekly offs (Saturday &amp; Sunday), so there's nothing to submit here.
            </div>
          ) : existing && existing.status !== "REJECTED" ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={existing.status === "APPROVED" ? "default" : "secondary"}>
                  {existing.status === "APPROVED" ? "Approved" : "Pending approval"}
                </Badge>
                <span className="text-sm text-muted-foreground">
                  Submitted on {new Date(existing.submitted_at).toLocaleString()}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {existing.leave_dates.map((d) => (
                  <Badge key={d} variant="outline" className="text-sm">
                    {new Date(d).toLocaleDateString(undefined, { weekday: "short", day: "2-digit", month: "short" })}
                  </Badge>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                {existing.status === "APPROVED"
                  ? "Approved by your reporting manager — these days are locked for the month."
                  : "Waiting for your reporting manager to approve or reject these days."}
              </p>
            </div>
          ) : (
            <div className="flex flex-col lg:flex-row gap-6">
              {existing?.status === "REJECTED" && (
                <div className="w-full rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200 lg:w-full">
                  Your previous leave days were rejected. Pick 4 valid days again.
                  {existing.review_note ? ` Reason: ${existing.review_note}` : ""}
                </div>
              )}
              <div className={cn("rounded-md border p-3 pointer-events-auto")}>
                <Calendar
                  mode="multiple"
                  selected={selected}
                  onSelect={handleSelect}
                  month={monthStart}
                  fromDate={monthStart}
                  toDate={monthEnd}
                  disabled={{ before: monthStart, after: monthEnd }}
                />
              </div>
              <div className="flex-1 space-y-4">
                <div>
                  <div className="text-sm font-medium mb-2">
                    Selected {selected.length} / {REQUIRED_DAYS}
                  </div>
                  <div className="flex flex-wrap gap-2 min-h-[2rem]">
                    {selected.length === 0 && <span className="text-xs text-muted-foreground">No days picked yet.</span>}
                    {selected
                      .slice()
                      .sort((a, b) => a.getTime() - b.getTime())
                      .map((d) => (
                        <Badge key={d.toISOString()} variant="outline" className="text-sm">
                          {d.toLocaleDateString(undefined, { weekday: "short", day: "2-digit", month: "short" })}
                        </Badge>
                      ))}
                  </div>
                </div>
                <Button onClick={submit} disabled={selected.length !== REQUIRED_DAYS || submitMut.isPending}>
                  {submitMut.isPending ? "Submitting…" : existing?.status === "REJECTED" ? "Resubmit for approval" : "Submit for approval"}
                </Button>
                <p className="text-xs text-muted-foreground">
                  Your reporting manager approves or rejects these days. Once approved they are locked for the month.
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <MyShiftCard />

      <TeamShiftAssignmentsCard />

      <MyPointsCard />

      <TeamRosterView />
    </div>
  );
}

