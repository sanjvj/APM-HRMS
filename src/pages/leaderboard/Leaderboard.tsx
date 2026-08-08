import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AsyncBoundary } from "@/components/common/AsyncBoundary";
import { useLeaderboard, useLeaderboardConfig, useRecomputeScores } from "@/features/leaderboard";
import { usePointsTotals } from "@/features/duty-roster/rosterStatus";

import { useCurrentEmployee } from "@/features/auth/useCurrentEmployee";
import { useModulePermissions } from "@/features/auth";
import { LeaderboardEntryDialog } from "@/components/leaderboard/LeaderboardEntryDialog";
import { Trophy, RefreshCcw } from "lucide-react";
import { toast } from "sonner";


const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const now = new Date();

function ScoreBadge({ value }: { value: number }) {
  const tone = value > 0 ? "bg-emerald-600 text-white" : value < 0 ? "bg-destructive text-destructive-foreground" : "bg-muted text-muted-foreground";
  return <Badge className={tone}>{value > 0 ? `+${value}` : value}</Badge>;
}

export default function Leaderboard() {
  const { t } = useTranslation("leaderboard");
  const { isSuperAdmin, can } = useModulePermissions("leaderboard");
  const isAdmin = isSuperAdmin || can("edit");
  const meQ = useCurrentEmployee();
  const cfgQ = useLeaderboardConfig();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState<number | "ALL">(now.getMonth() + 1);
  const [viewEmp, setViewEmp] = useState<{ id: string; name: string } | null>(null);

  const boardQ = useLeaderboard(year, month === "ALL" ? undefined : month);
  const rosterPointsQ = usePointsTotals(year, month === "ALL" ? undefined : month);
  const recompute = useRecomputeScores();

  const rows = useMemo(() => {
    const base = boardQ.data ?? [];
    const totals = rosterPointsQ.data ?? {};
    if (!Object.keys(totals).length) return base;
    return base
      .map((r) => {
        const rp = totals[r.employee_id] ?? 0;
        if (!rp) return r;
        return {
          ...r,
          score: r.score + rp,
          breakdown: { ...r.breakdown, ROSTER_POINTS: rp },
        };
      })
      .sort((a, b) => b.score - a.score);
  }, [boardQ.data, rosterPointsQ.data]);

  const myRank = useMemo(() => {
    if (!meQ.data || !rows.length) return null;
    const idx = rows.findIndex((r) => r.employee_id === meQ.data?.id);
    return idx >= 0 ? idx + 1 : null;
  }, [rows, meQ.data]);


  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 page-title">
            <Trophy className="h-6 w-6 text-accent" /> {t("title")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
        {isAdmin && (
          <Button
            variant="outline"
            disabled={recompute.isPending}
            onClick={async () => {
              try {
                const m = month === "ALL" ? now.getMonth() + 1 : month;
                const r = await recompute.mutateAsync({ year, month: m });
                toast.success(t("recomputed", { n: r.recomputed }));
              } catch (e) { toast.error((e as Error).message); }
            }}
          >
            <RefreshCcw className="mr-2 h-4 w-4" />
            {t("recompute")}
          </Button>
        )}
      </div>

      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2 md:grid-cols-3">
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">{t("filters.year")}</label>
            <Input type="number" value={year} onChange={(e) => setYear(Number(e.target.value) || now.getFullYear())} />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">{t("filters.view")}</label>
            <div className="flex flex-wrap gap-1">
              <Button size="sm" variant={month === "ALL" ? "default" : "outline"} onClick={() => setMonth("ALL")}>{t("filters.yearly")}</Button>
              {MONTHS.map((label, i) => (
                <Button key={label} size="sm" variant={month === i + 1 ? "default" : "outline"} onClick={() => setMonth(i + 1)}>
                  {label}
                </Button>
              ))}
            </div>
          </div>
          {myRank && (
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">{t("filters.yourRank")}</label>
              <div className="text-2xl font-semibold">#{myRank}</div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t("ranking")}</CardTitle></CardHeader>
        <AsyncBoundary
          isLoading={boardQ.isLoading}
          isError={boardQ.isError}
          data={boardQ.data ? rows : undefined}
          isEmpty={(d) => d.length === 0}
          emptyFallback={<div className="p-10 text-center text-sm text-muted-foreground">{t("table.empty")}</div>}
        >
          {(rows) => (

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12">#</TableHead>
                  <TableHead>{t("table.employee")}</TableHead>
                  <TableHead>{t("table.highlights")}</TableHead>
                  <TableHead className="text-right">{t("table.score")}</TableHead>
                  <TableHead className="text-right">{t("table.detail")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r, i) => (
                  <TableRow key={r.employee_id} className={r.employee_id === meQ.data?.id ? "bg-accent/10" : undefined}>
                    <TableCell className="font-semibold">{i + 1}</TableCell>
                    <TableCell>
                      <div className="font-medium">{r.first_name} {r.last_name}</div>
                      <div className="text-xs text-muted-foreground font-mono">{r.employee_code}</div>
                    </TableCell>
                    <TableCell className="space-x-1">
                      {Object.entries(r.breakdown).slice(0, 4).map(([k, v]) => (
                        <Badge key={k} variant="outline" className="text-xs">
                          {t(`eventTypes.${k}`, { defaultValue: k.replace(/_/g, " ").toLowerCase() })} {v > 0 ? `+${v}` : v}
                        </Badge>
                      ))}
                    </TableCell>
                    <TableCell className="text-right text-lg font-semibold"><ScoreBadge value={r.score} /></TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          if (!r.employee_id) {
                            toast.error(t("table.view"));
                            return;
                          }
                          setViewEmp({ id: r.employee_id, name: `${r.first_name} ${r.last_name}` });
                        }}
                      >
                        {t("table.view")}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </AsyncBoundary>
      </Card>

      <LeaderboardEntryDialog
        open={!!viewEmp}
        onOpenChange={(o) => !o && setViewEmp(null)}
        kind="score"
        id={viewEmp?.id ?? null}
        scorePeriod={{ year, month: month === "ALL" ? undefined : (month as number) }}
        scoreEmployeeName={viewEmp?.name}
      />

      {cfgQ.data && (
        <p className="text-xs text-muted-foreground">
          {t("activeRules", {
            fa: cfgQ.data["leaderboard.points.full_attendance"],
            zw: cfgQ.data["leaderboard.points.zero_warnings"],
            s30: cfgQ.data["leaderboard.points.streak_30"],
            s60: cfgQ.data["leaderboard.points.streak_60"],
            s90: cfgQ.data["leaderboard.points.streak_90"],
            ln: cfgQ.data["leaderboard.points.late_no_fine"],
            lf: cfgQ.data["leaderboard.points.late_fine"],
            hl: cfgQ.data["leaderboard.points.half_day_lop"],
            fl: cfgQ.data["leaderboard.points.full_day_lop"],
            l1: cfgQ.data["leaderboard.points.l1"],
            l2: cfgQ.data["leaderboard.points.l2"],
            l3: cfgQ.data["leaderboard.points.l3"],
          })}
        </p>
      )}
    </div>
  );
}
