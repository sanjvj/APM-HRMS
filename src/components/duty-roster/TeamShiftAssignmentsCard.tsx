import { useMemo, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/hooks/use-toast";
import { Users, Save } from "lucide-react";
import {
  useDirectReports,
  useTeamAssignments,
  useUpsertShiftAssignment,
  weekStart,
  weekEnd,
  monthStart,
  monthEnd,
} from "@/features/duty-roster/shiftHooks";
import type { ShiftPeriodType } from "@/api/shiftAssignments";

function fmtRange(from: string, to: string) {
  const f = new Date(from), t = new Date(to);
  return `${f.toLocaleDateString(undefined, { day: "2-digit", month: "short" })} → ${t.toLocaleDateString(undefined, { day: "2-digit", month: "short" })}`;
}

interface Row {
  employeeId: string;
  name: string;
  code: string;
  designation: string | null;
  existingId?: string;
  startTime: string;
  endTime: string;
}

export function TeamShiftAssignmentsCard() {
  const [period, setPeriod] = useState<ShiftPeriodType>("WEEK");
  const periodStart = period === "WEEK" ? weekStart() : monthStart();
  const periodEnd = period === "WEEK" ? weekEnd(periodStart) : monthEnd(periodStart);

  const reportsQ = useDirectReports();
  const reports = reportsQ.data ?? [];
  const empIds = useMemo(() => reports.map((r) => r.id), [reports]);
  const assignmentsQ = useTeamAssignments({ employeeIds: empIds, periodStart, periodEnd });
  const upsert = useUpsertShiftAssignment();

  const rows: Row[] = useMemo(() => {
    const map = new Map(
      (assignmentsQ.data ?? [])
        .filter((a) => a.period_type === period && a.period_start === periodStart)
        .map((a) => [a.employee_id, a] as const),
    );
    return reports.map((r) => {
      const a = map.get(r.id);
      return {
        employeeId: r.id,
        name: `${r.first_name} ${r.last_name ?? ""}`.trim(),
        code: r.employee_code,
        designation: r.designation,
        existingId: a?.id,
        startTime: (a?.start_time ?? "09:00").slice(0, 5),
        endTime: (a?.end_time ?? "18:00").slice(0, 5),
      };
    });
  }, [reports, assignmentsQ.data, period, periodStart]);

  const [drafts, setDrafts] = useState<Record<string, { start: string; end: string }>>({});
  const getDraft = (r: Row) => drafts[r.employeeId] ?? { start: r.startTime, end: r.endTime };
  const setDraft = (id: string, patch: Partial<{ start: string; end: string }>) =>
    setDrafts((d) => ({ ...d, [id]: { ...(d[id] ?? { start: "09:00", end: "18:00" }), ...patch } }));

  async function save(r: Row) {
    const draft = getDraft(r);
    if (!draft.start || !draft.end) {
      toast({ title: "Enter both start and end times", variant: "destructive" });
      return;
    }
    try {
      await upsert.mutateAsync({
        employeeId: r.employeeId,
        periodType: period,
        periodStart,
        periodEnd,
        startTime: draft.start,
        endTime: draft.end,
      });
      toast({ title: "Shift saved", description: `${r.name}: ${draft.start}–${draft.end}` });
    } catch (e: unknown) {
      toast({ title: "Couldn't save", description: (e as Error).message, variant: "destructive" });
    }
  }

  if (reportsQ.isLoading) return null;
  if (!reportsQ.isLoading && reports.length === 0) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Users className="h-4 w-4" /> Team shift assignments
        </CardTitle>
        <CardDescription>
          Set start and end times for your direct reports. Used by the late-fine and permission-window checks — employees without an assignment fall back to their default shift.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Tabs value={period} onValueChange={(v) => setPeriod(v as ShiftPeriodType)}>
            <TabsList>
              <TabsTrigger value="WEEK">This week</TabsTrigger>
              <TabsTrigger value="MONTH">This month</TabsTrigger>
            </TabsList>
          </Tabs>
          <Badge variant="secondary">{fmtRange(periodStart, periodEnd)}</Badge>
        </div>

        <div className="divide-y rounded-md border">
          {rows.map((r) => {
            const draft = getDraft(r);
            const dirty = draft.start !== r.startTime || draft.end !== r.endTime;
            return (
              <div key={r.employeeId} className="p-3 flex flex-wrap items-center gap-3">
                <div className="min-w-[180px] flex-1">
                  <div className="font-medium">{r.name}</div>
                  <div className="text-xs text-muted-foreground">
                    {r.code}{r.designation ? ` · ${r.designation}` : ""}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <div>
                    <Label className="text-[10px] uppercase text-muted-foreground">Start</Label>
                    <Input
                      type="time"
                      className="w-[110px]"
                      value={draft.start}
                      onChange={(e) => setDraft(r.employeeId, { start: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label className="text-[10px] uppercase text-muted-foreground">End</Label>
                    <Input
                      type="time"
                      className="w-[110px]"
                      value={draft.end}
                      onChange={(e) => setDraft(r.employeeId, { end: e.target.value })}
                    />
                  </div>
                  <Button
                    size="sm"
                    onClick={() => save(r)}
                    disabled={!dirty || upsert.isPending}
                    className="mt-4"
                  >
                    <Save className="h-4 w-4 mr-1" />
                    {r.existingId ? "Update" : "Assign"}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
