import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { leaderboardApi } from "@/api/leaderboard";
import { formatDateIST, paiseToRupees } from "@/lib/format";
import { AlertCircle } from "lucide-react";
import { toast } from "sonner";

type Kind = "score" | "disciplinary" | "appreciation";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind: Kind;
  /** disciplinary/appreciation row id, OR employee id when kind==="score" */
  id: string | null;
  /** required when kind==="score" */
  scorePeriod?: { year: number; month?: number };
  scoreEmployeeName?: string;
}

function safeDate(value: string | null | undefined) {
  if (!value) return "—";
  try {
    const out = formatDateIST(value);
    return out && out !== "Invalid Date" ? out : "—";
  } catch {
    return "—";
  }
}

export function LeaderboardEntryDialog({
  open,
  onOpenChange,
  kind,
  id,
  scorePeriod,
  scoreEmployeeName,
}: Props) {
  const enabled = open && !!id;

  const query = useQuery({
    queryKey: ["leaderboard-entry", kind, id, scorePeriod?.year ?? null, scorePeriod?.month ?? null],
    enabled,
    staleTime: 30_000,
    retry: (failureCount, err) => {
      const msg = (err as Error)?.message ?? "";
      if (/Forbidden|Not found|sign in/i.test(msg)) return false;
      return failureCount < 1;
    },
    queryFn: async () => {
      try {
        if (kind === "disciplinary") return await leaderboardApi.getDisciplinary(id!);
        if (kind === "appreciation") return await leaderboardApi.getAppreciation(id!);
        return await leaderboardApi.getEvents(id!, scorePeriod!.year, scorePeriod?.month);
      } catch (err) {
        console.error("[leaderboard-view]", { kind, id, err });
        throw err;
      }
    },
  });

  useEffect(() => {
    if (query.isError && open) {
      toast.error((query.error as Error)?.message ?? "Could not load entry");
    }
  }, [query.isError, query.error, open]);

  const title =
    kind === "disciplinary"
      ? "Disciplinary entry"
      : kind === "appreciation"
        ? "Appreciation entry"
        : `Score history${scoreEmployeeName ? ` — ${scoreEmployeeName}` : ""}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {kind === "score"
              ? "All score events for the selected period."
              : "Full record details. Access is enforced by your role."}
          </DialogDescription>
        </DialogHeader>

        {!id ? (
          <EmptyState message="No record selected." />
        ) : query.isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-6 w-1/2" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : query.isError ? (
          <div className="rounded-md border border-destructive/30 bg-destructive/5 p-4 text-sm">
            <div className="flex items-center gap-2 font-medium text-destructive">
              <AlertCircle className="h-4 w-4" /> Couldn't load this entry
            </div>
            <p className="mt-1 text-muted-foreground">
              {(query.error as Error)?.message ?? "Unknown error."}
            </p>
            <Button size="sm" variant="outline" className="mt-3" onClick={() => query.refetch()}>
              Retry
            </Button>
          </div>
        ) : !query.data ? (
          <EmptyState message="No data found." />
        ) : kind === "disciplinary" ? (
          <DisciplinaryView data={query.data as Awaited<ReturnType<typeof leaderboardApi.getDisciplinary>>} />
        ) : kind === "appreciation" ? (
          <AppreciationView data={query.data as Awaited<ReturnType<typeof leaderboardApi.getAppreciation>>} />
        ) : (
          <ScoreView data={query.data as Awaited<ReturnType<typeof leaderboardApi.getEvents>>} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function EmptyState({ message }: { message: string }) {
  return <div className="p-6 text-center text-sm text-muted-foreground">{message}</div>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="text-sm">{children ?? "—"}</div>
    </div>
  );
}

function EmpLine({ e }: { e: { first_name: string; last_name: string; employee_code: string; designation: string | null } | null }) {
  if (!e) return <span className="text-muted-foreground">—</span>;
  return (
    <span>
      {e.first_name} {e.last_name}{" "}
      <span className="text-xs text-muted-foreground font-mono">({e.employee_code})</span>
      {e.designation ? <span className="text-xs text-muted-foreground"> · {e.designation}</span> : null}
    </span>
  );
}

function DisciplinaryView({ data }: { data: Awaited<ReturnType<typeof leaderboardApi.getDisciplinary>> }) {
  const r = data.row;
  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Employee"><EmpLine e={data.employee} /></Field>
        <Field label="Incident date">{safeDate(r.incident_date)}</Field>
        <Field label="Level">
          <Badge variant="outline">{r.level ?? r.severity ?? "—"}</Badge>
        </Field>
        <Field label="Fine">{paiseToRupees(r.fine_paise ?? 0)}</Field>
      </div>
      <Field label="Description">
        <p className="whitespace-pre-wrap text-sm">{r.description || "—"}</p>
      </Field>
      {r.action_taken ? (
        <Field label="Action taken">
          <p className="whitespace-pre-wrap text-sm">{r.action_taken}</p>
        </Field>
      ) : null}
      <Field label="Logged on">{safeDate(r.created_at)}</Field>
    </div>
  );
}

function AppreciationView({ data }: { data: Awaited<ReturnType<typeof leaderboardApi.getAppreciation>> }) {
  const r = data.row;
  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Employee"><EmpLine e={data.employee} /></Field>
        <Field label="Nominator"><EmpLine e={data.nominator} /></Field>
        <Field label="Category"><Badge variant="outline">{r.category}</Badge></Field>
        <Field label="Points">
          <Badge className="bg-emerald-600 text-white">+{r.points}</Badge>
        </Field>
        <Field label="Status"><Badge variant="outline">{r.status}</Badge></Field>
        <Field label="Submitted">{safeDate(r.created_at)}</Field>
        <Field label="Approver 1">{r.approver1_at ? safeDate(r.approver1_at) : "Pending"}</Field>
        <Field label="Approver 2">{r.approver2_at ? safeDate(r.approver2_at) : "Pending"}</Field>
      </div>
      <Field label="Reason">
        <p className="whitespace-pre-wrap text-sm">{r.reason || "—"}</p>
      </Field>
      {r.rejected_reason ? (
        <Field label="Rejection reason">
          <p className="whitespace-pre-wrap text-sm">{r.rejected_reason}</p>
        </Field>
      ) : null}
    </div>
  );
}

function ScoreView({ data }: { data: Awaited<ReturnType<typeof leaderboardApi.getEvents>> }) {
  const events = data?.events ?? [];
  const streak = data?.streak ?? null;
  return (
    <div className="space-y-3">
      {streak ? (
        <div className="rounded-md border bg-muted/30 px-3 py-2 text-sm">
          Current streak: <span className="font-semibold">{streak.current_streak} days</span>
          {streak.highest_milestone > 0 ? <> · Highest milestone: {streak.highest_milestone} days</> : null}
        </div>
      ) : null}
      {events.length === 0 ? (
        <EmptyState message="No score events in this period." />
      ) : (
        <div className="max-h-[50dvh] overflow-auto rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Event</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead className="text-right">Points</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {events.map((e) => (
                <TableRow key={e.id}>
                  <TableCell>{safeDate(e.occurred_on)}</TableCell>
                  <TableCell className="text-xs uppercase tracking-wide">
                    {e.event_type.replace(/_/g, " ")}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">{e.reason ?? "—"}</TableCell>
                  <TableCell className="text-right">
                    <Badge
                      className={
                        Number(e.points) > 0
                          ? "bg-emerald-600 text-white"
                          : Number(e.points) < 0
                            ? "bg-destructive text-destructive-foreground"
                            : "bg-muted text-muted-foreground"
                      }
                    >
                      {Number(e.points) > 0 ? `+${e.points}` : e.points}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
