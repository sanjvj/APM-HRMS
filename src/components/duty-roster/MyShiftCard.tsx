import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Clock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentEmployee } from "@/features/auth/useCurrentEmployee";


function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

interface EffectiveShift {
  start_time: string;
  end_time: string;
  break_minutes: number | null;
  source?: string | null;
}

export function MyShiftCard() {
  const { data: employee } = useCurrentEmployee();
  const employeeId = employee?.id;
  const date = todayISO();
  const qc = useQueryClient();

  const shiftQ = useQuery({
    queryKey: ["my-effective-shift", employeeId, date],
    enabled: !!employeeId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_effective_shift", {
        _employee_id: employeeId!,
        _on_date: date,
      });
      if (error) throw error;
      const row = Array.isArray(data) ? data[0] : data;
      return (row ?? null) as EffectiveShift | null;
    },
    staleTime: 60_000,
  });

  const assignedQ = useQuery({
    queryKey: ["my-shift-assignment-today", employeeId, date],
    enabled: !!employeeId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("shift_assignments")
        .select(
          "id, period_type, period_start, period_end, start_time, end_time, updated_at, assigner:employees!shift_assignments_assigned_by_fkey(first_name, last_name)",
        )
        .eq("employee_id", employeeId!)
        .lte("period_start", date)
        .gte("period_end", date)
        .order("period_start", { ascending: false })
        .limit(1);
      if (error) throw error;
      return (data?.[0] ?? null) as null | {
        id: string;
        period_type: "WEEK" | "MONTH";
        period_start: string;
        period_end: string;
        start_time: string;
        end_time: string;
        updated_at: string | null;
        assigner: { first_name: string | null; last_name: string | null } | null;
      };
    },
    staleTime: 60_000,
  });

  // Live-refresh when a manager changes my shift.
  useEffect(() => {
    if (!employeeId) return;
    const channel = supabase
      .channel(`shift-assignments-${employeeId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "shift_assignments", filter: `employee_id=eq.${employeeId}` },
        () => {
          qc.invalidateQueries({ queryKey: ["my-shift-assignment-today", employeeId, date] });
          qc.invalidateQueries({ queryKey: ["my-effective-shift", employeeId, date] });
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [employeeId, date, qc]);

  const shift = shiftQ.data;
  const assigned = assignedQ.data;
  const isAssigned = !!assigned;
  const assignerName = assigned?.assigner
    ? `${assigned.assigner.first_name ?? ""} ${assigned.assigner.last_name ?? ""}`.trim()
    : "";
  const updatedRecently =
    !!assigned?.updated_at && Date.now() - new Date(assigned.updated_at).getTime() < 48 * 3600_000;


  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Clock className="h-4 w-4" /> My current shift
        </CardTitle>
        <CardDescription>
          Late-fine and permission-window rules are calculated from these timings.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {shiftQ.isLoading ? (
          <div className="text-sm text-muted-foreground">Loading…</div>
        ) : !shift ? (
          <div className="text-sm text-muted-foreground">
            No shift configured yet. Ask your manager to assign one.
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <Badge variant="secondary" className="text-sm">
              Start {shift.start_time.slice(0, 5)}
            </Badge>
            <Badge variant="secondary" className="text-sm">
              End {shift.end_time.slice(0, 5)}
            </Badge>
            <Badge variant="outline" className="text-sm">
              Break {shift.break_minutes ?? 60} min
            </Badge>
            <Badge variant={isAssigned ? "default" : "outline"}>
              {isAssigned
                ? assignerName
                  ? `Assigned by ${assignerName}`
                  : "Assigned by your manager"
                : "Default shift"}
            </Badge>
            {updatedRecently && (
              <Badge className="bg-accent text-accent-foreground hover:bg-accent">Updated recently</Badge>
            )}
            {isAssigned && (
              <span className="text-xs text-muted-foreground">
                {assigned!.period_type === "WEEK" ? "This week" : "This month"} ·{" "}
                {new Date(assigned!.period_start).toLocaleDateString(undefined, { day: "2-digit", month: "short" })} →{" "}
                {new Date(assigned!.period_end).toLocaleDateString(undefined, { day: "2-digit", month: "short" })}
                {assigned!.updated_at
                  ? ` · updated ${new Date(assigned!.updated_at).toLocaleDateString(undefined, { day: "2-digit", month: "short" })}`
                  : ""}
              </span>
            )}

          </div>
        )}
      </CardContent>
    </Card>
  );
}
