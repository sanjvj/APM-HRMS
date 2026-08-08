import { useQuery } from "@tanstack/react-query";
import { Award, Sparkles, TrendingUp } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  useAppraisalBadgeCatalog,
  tierFromPct,
  tierLabel,
  tierTitle,
} from "@/features/performance/useAppraisalGallery";

interface Props {
  employeeId: string;
}

interface StateRow {
  overall_score: number | null;
  kra_score: number | null;
  skills_score: number | null;
  attitude_score: number | null;
  last_computed_at: string | null;
}

interface LedgerRow {
  delta: number;
  reason: string;
  period_month: string;
}

interface HistoryRow {
  id: string;
  cycle: string;
  rating: number | null;
  status: string;
  summary: string | null;
  created_at: string;
  reviewer?: { first_name?: string | null; last_name?: string | null } | null;
}

const STATUS_VARIANT: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  APPROVED: "default",
  PENDING: "secondary",
  REJECTED: "destructive",
};

export function PerformanceSummaryCard({ employeeId }: Props) {
  const catalogQ = useAppraisalBadgeCatalog();

  const stateQ = useQuery({
    queryKey: ["appraisal", "state", employeeId],
    queryFn: async (): Promise<StateRow | null> => {
      const { data, error } = await supabase
        .from("employee_appraisal_state")
        .select("overall_score,kra_score,skills_score,attitude_score,last_computed_at")
        .eq("employee_id", employeeId)
        .maybeSingle();
      if (error) throw error;
      return (data as StateRow) ?? null;
    },
  });

  const badgesQ = useQuery({
    queryKey: ["appraisal", "earned", employeeId],
    queryFn: async (): Promise<string[]> => {
      const { data, error } = await supabase
        .from("employee_appraisal_badges")
        .select("badge_code")
        .eq("employee_id", employeeId);
      if (error) throw error;
      return (data ?? []).map((r) => r.badge_code);
    },
  });

  const pointsQ = useQuery({
    queryKey: ["points-ledger", employeeId],
    queryFn: async (): Promise<LedgerRow[]> => {
      const { data, error } = await supabase
        .from("points_ledger")
        .select("delta,reason,period_month")
        .eq("employee_id", employeeId);
      if (error) throw error;
      return (data ?? []) as LedgerRow[];
    },
  });

  const historyQ = useQuery({
    queryKey: ["appraisals", "employee", employeeId],
    queryFn: async (): Promise<HistoryRow[]> => {
      const { data, error } = await supabase
        .from("appraisals")
        .select(
          "id,cycle,rating,status,summary,created_at,reviewer:employees!appraisals_reviewer_id_fkey(first_name,last_name)",
        )
        .eq("employee_id", employeeId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as HistoryRow[];
    },
  });

  const st = stateQ.data;
  const overall = Number(st?.overall_score ?? 0);
  const tier = tierFromPct(overall);
  const earned = badgesQ.data ?? [];
  const catalog = catalogQ.data ?? [];

  const ledger = pointsQ.data ?? [];
  const appraisalPoints = ledger
    .filter((r) => r.reason === "APPRAISAL")
    .reduce((a, r) => a + r.delta, 0);
  const otherPoints = ledger
    .filter((r) => r.reason !== "APPRAISAL")
    .reduce((a, r) => a + r.delta, 0);
  const totalPoints = appraisalPoints + otherPoints;

  const pillars: Array<[string, number]> = [
    ["KRA / Delivery", Number(st?.kra_score ?? 0)],
    ["Skills", Number(st?.skills_score ?? 0)],
    ["Attitude", Number(st?.attitude_score ?? 0)],
  ];

  return (
    <Card className="mt-4">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <TrendingUp className="h-4 w-4 text-primary" /> Performance &amp; Points
            </CardTitle>
            <CardDescription>
              {st?.last_computed_at
                ? `Updated ${new Date(st.last_computed_at).toLocaleDateString()}`
                : "Updates automatically when an appraisal is approved"}
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            {st && (
              <Badge variant="secondary">
                {tierLabel(tier)} · {tierTitle(tier)}
              </Badge>
            )}
            <Badge variant="outline" className="tabular-nums">
              {totalPoints} pts
            </Badge>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        {!st ? (
          <p className="text-sm text-muted-foreground">
            No approved appraisal yet. Scores, badges and points appear here once an appraisal is
            approved.
          </p>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-4">
              <div className="rounded-lg border p-3">
                <div className="text-xs uppercase tracking-wide text-muted-foreground">Overall</div>
                <div className="mt-1 text-2xl font-semibold tabular-nums">
                  {overall.toFixed(0)}
                  <span className="text-sm text-muted-foreground">/100</span>
                </div>
              </div>
              {pillars.map(([label, val]) => (
                <div key={label} className="rounded-lg border p-3">
                  <div className="text-xs uppercase tracking-wide text-muted-foreground">
                    {label}
                  </div>
                  <div className="mt-1 flex items-center gap-2">
                    <Progress value={val} className="h-2" />
                    <span className="text-sm font-medium tabular-nums">{val.toFixed(0)}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border p-3 text-sm">
                <div className="text-xs uppercase tracking-wide text-muted-foreground">
                  Appraisal points
                </div>
                <div className="mt-1 text-lg font-semibold tabular-nums">{appraisalPoints}</div>
              </div>
              <div className="rounded-lg border p-3 text-sm">
                <div className="text-xs uppercase tracking-wide text-muted-foreground">
                  Roster &amp; other points
                </div>
                <div className="mt-1 text-lg font-semibold tabular-nums">{otherPoints}</div>
              </div>
            </div>
          </>
        )}

        {earned.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs uppercase tracking-wide text-muted-foreground">
              <Award className="h-3.5 w-3.5" /> Badges earned ({earned.length}
              {catalog.length ? `/${catalog.length}` : ""})
            </div>
            <div className="flex flex-wrap gap-2">
              {earned.map((code) => {
                const meta = catalog.find((c) => c.code === code);
                return (
                  <Badge key={code} variant="secondary" className="gap-1">
                    <Sparkles className="h-3 w-3" />
                    {meta?.name ?? code}
                  </Badge>
                );
              })}
            </div>
          </div>
        )}

        <div className="space-y-2">
          <div className="text-xs uppercase tracking-wide text-muted-foreground">
            Appraisal history
          </div>
          {(historyQ.data ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">No appraisals recorded yet.</p>
          ) : (
            <ul className="divide-y rounded-lg border">
              {(historyQ.data ?? []).map((a) => (
                <li key={a.id} className="flex flex-wrap items-start justify-between gap-2 p-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
                      {a.cycle}
                      {a.rating != null && (
                        <span className="text-muted-foreground">· {Number(a.rating)}/5</span>
                      )}
                      <Badge variant={STATUS_VARIANT[a.status] ?? "outline"}>{a.status}</Badge>
                    </div>
                    {a.summary && (
                      <p className="mt-1 text-sm text-muted-foreground">{a.summary}</p>
                    )}
                  </div>
                  <div className="text-right text-xs text-muted-foreground">
                    <div>
                      {[a.reviewer?.first_name, a.reviewer?.last_name].filter(Boolean).join(" ") ||
                        "—"}
                    </div>
                    <div>{new Date(a.created_at).toLocaleDateString()}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
