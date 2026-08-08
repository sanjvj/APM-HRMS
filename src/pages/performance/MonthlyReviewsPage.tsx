import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Clock, CheckCircle2, Lock, ExternalLink } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { useCurrentEmployee } from "@/features/auth";
import {
  monthlyReviewsApi,
  weightProfile,
  weightedFinal,
  type MonthlyReviewWithNames,
} from "@/api/monthlyReviews";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function currentMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function bannerFor(row: MonthlyReviewWithNames, day: number) {
  if (row.status === "submitted") {
    return {
      tone: "green" as const,
      icon: CheckCircle2,
      text: `Submitted${row.submitted_at ? ` on ${new Date(row.submitted_at).toLocaleDateString("en-IN")}` : ""}`,
    };
  }
  if (day > 10) {
    return {
      tone: "grey" as const,
      icon: Lock,
      text: "Monthly review window closed — contact HR to unlock",
    };
  }
  if (day >= 6) {
    return { tone: "red" as const, icon: AlertTriangle, text: "OVERDUE — submit before the 10th" };
  }
  const remaining = Math.max(0, 5 - day);
  return {
    tone: "yellow" as const,
    icon: Clock,
    text: remaining === 0 ? "Due today" : `Due in ${remaining} day${remaining === 1 ? "" : "s"}`,
  };
}

const TONE_CLASS: Record<"green" | "grey" | "red" | "yellow", string> = {
  green: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  grey: "border-border bg-muted text-muted-foreground",
  red: "border-destructive/40 bg-destructive/10 text-destructive",
  yellow: "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300",
};

export default function MonthlyReviewsPage() {
  const qc = useQueryClient();
  const meQ = useCurrentEmployee();
  const meId = meQ.data?.id ?? null;
  const month = currentMonth();
  const today = new Date();
  const day = today.getDate();
  const submitClosed = day > 10;

  const q = useQuery({
    queryKey: ["monthly_reviews", month],
    queryFn: () => monthlyReviewsApi.list(month),
  });

  const [active, setActive] = useState<MonthlyReviewWithNames | null>(null);

  const rows = q.data ?? [];
  const asReviewer = useMemo(
    () => (meId ? rows.filter((r) => r.reviewer_id === meId && r.status === "pending") : []),
    [rows, meId],
  );
  const submittedByMe = useMemo(
    () => (meId ? rows.filter((r) => r.reviewer_id === meId && r.status === "submitted") : []),
    [rows, meId],
  );
  const myOwn = useMemo(
    () => (meId ? rows.filter((r) => r.reviewee_id === meId) : []),
    [rows, meId],
  );

  const submit = useMutation({
    mutationFn: monthlyReviewsApi.submit,
    onSuccess: () => {
      toast.success("Monthly review submitted");
      setActive(null);
      qc.invalidateQueries({ queryKey: ["monthly_reviews"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const [month0, year0] = [today.getMonth(), today.getFullYear()];
  const heading = `${MONTHS[month0]} ${year0}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">Appraisal</p>
        <h2 className="text-2xl font-bold tracking-tight">Monthly reviews — {heading}</h2>
        <p className="text-sm text-muted-foreground">
          Score your direct reports on Results, Skills and Attitude. Submissions lock after the 10th.
        </p>
      </div>

      {submitClosed && asReviewer.length > 0 && (
        <Alert className={TONE_CLASS.grey}>
          <Lock className="h-4 w-4" />
          <AlertDescription>
            The submission window closed on the 10th. Ask HR to unlock specific reviews if needed.
          </AlertDescription>
        </Alert>
      )}

      {/* My reviews to complete */}
      <section className="space-y-3">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Reviews to complete
        </h3>
        {q.isLoading ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-32 rounded-lg" />
            ))}
          </div>
        ) : asReviewer.length === 0 ? (
          <p className="rounded-md border border-dashed border-border bg-muted/30 p-6 text-center text-sm text-muted-foreground">
            {meId ? "You're all caught up for this month." : "No direct reports assigned."}
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {asReviewer.map((r) => {
              const b = bannerFor(r, day);
              const Icon = b.icon;
              return (
                <Card key={r.id} className="flex flex-col">
                  <CardHeader className="pb-2">
                    <CardTitle className="flex items-center justify-between text-base">
                      <span>{r.reviewee_name}</span>
                      <Badge variant="outline">{r.reviewee_code}</Badge>
                    </CardTitle>
                    <p className="text-xs text-muted-foreground">Tier: {r.reviewee_tier}</p>
                  </CardHeader>
                  <CardContent className="flex flex-1 flex-col gap-3">
                    <div
                      className={`flex items-center gap-2 rounded-md border px-3 py-2 text-xs font-medium ${TONE_CLASS[b.tone]}`}
                    >
                      <Icon className="h-4 w-4" />
                      <span>{b.text}</span>
                    </div>
                    <Button
                      className="mt-auto"
                      disabled={submitClosed}
                      onClick={() => setActive(r)}
                    >
                      {submitClosed ? "Locked" : "Fill review"}
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* Submitted by me */}
      {submittedByMe.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Submitted this month
          </h3>
          <div className="overflow-x-auto rounded-md border">
            <table className="w-full text-sm">
              <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">Employee</th>
                  <th className="px-3 py-2">Results</th>
                  <th className="px-3 py-2">Skills</th>
                  <th className="px-3 py-2">Attitude</th>
                  <th className="px-3 py-2">Final</th>
                  <th className="px-3 py-2">Submitted</th>
                </tr>
              </thead>
              <tbody>
                {submittedByMe.map((r) => (
                  <tr key={r.id} className="border-t">
                    <td className="px-3 py-2 font-medium">
                      {r.reviewee_name}{" "}
                      <span className="text-xs text-muted-foreground">({r.reviewee_code})</span>
                    </td>
                    <td className="px-3 py-2 tabular-nums">{r.results_score ?? "—"}</td>
                    <td className="px-3 py-2 tabular-nums">{r.skills_score ?? "—"}</td>
                    <td className="px-3 py-2 tabular-nums">{r.attitude_score ?? "—"}</td>
                    <td className="px-3 py-2 font-semibold tabular-nums">{r.final_score ?? "—"}</td>
                    <td className="px-3 py-2 text-xs text-muted-foreground">
                      {r.submitted_at ? new Date(r.submitted_at).toLocaleDateString("en-IN") : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* My own score */}
      {myOwn.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            My monthly score
          </h3>
          {myOwn.map((r) => {
            if (r.status !== "submitted") {
              return (
                <Card key={r.id}>
                  <CardContent className="p-4 text-sm text-muted-foreground">
                    Your reviewer hasn't submitted this month's review yet.
                  </CardContent>
                </Card>
              );
            }
            return (
              <Card key={r.id}>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center justify-between text-base">
                    <span>{heading}</span>
                    <Badge variant="secondary">Reviewed by {r.reviewer_name}</Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid grid-cols-4 gap-3 text-center">
                    <ScoreCell label="Results" value={r.results_score} />
                    <ScoreCell label="Skills" value={r.skills_score} />
                    <ScoreCell label="Attitude" value={r.attitude_score} />
                    <ScoreCell label="Final" value={r.final_score} highlight />
                  </div>
                  {r.comments && (
                    <p className="rounded-md border bg-muted/30 p-3 text-sm">{r.comments}</p>
                  )}
                  <Button variant="link" asChild className="h-auto p-0 text-xs">
                    <a
                      href={`/helpdesk?category=PERFORMANCE&ref=monthly_review:${r.id}`}
                    >
                      Dispute this score via Helpdesk <ExternalLink className="ml-1 inline h-3 w-3" />
                    </a>
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </section>
      )}

      <ReviewSheet
        row={active}
        submitClosed={submitClosed}
        onClose={() => setActive(null)}
        onSubmit={(payload) => submit.mutate(payload)}
        submitting={submit.isPending}
      />
    </div>
  );
}

function ScoreCell({ label, value, highlight }: { label: string; value: number | null; highlight?: boolean }) {
  return (
    <div className={`rounded-md border p-3 ${highlight ? "border-primary/40 bg-primary/5" : ""}`}>
      <div className="text-2xl font-bold tabular-nums">{value ?? "—"}</div>
      <div className="text-xs uppercase tracking-wider text-muted-foreground">{label}</div>
    </div>
  );
}

function ReviewSheet({
  row,
  submitClosed,
  onClose,
  onSubmit,
  submitting,
}: {
  row: MonthlyReviewWithNames | null;
  submitClosed: boolean;
  onClose: () => void;
  onSubmit: (p: {
    id: string;
    results_score: number;
    skills_score: number;
    attitude_score: number;
    comments: string;
  }) => void;
  submitting: boolean;
}) {
  const [results, setResults] = useState(7);
  const [skills, setSkills] = useState(7);
  const [attitude, setAttitude] = useState(7);
  const [comments, setComments] = useState("");

  const tier = row?.reviewee_tier ?? "IC";
  const w = weightProfile(tier);
  const preview = weightedFinal(tier, Number(results) || 0, Number(skills) || 0, Number(attitude) || 0);

  const valid =
    [results, skills, attitude].every((v) => Number.isFinite(v) && v >= 1 && v <= 10) &&
    comments.length <= 300;

  return (
    <Sheet
      open={!!row}
      onOpenChange={(v) => {
        if (!v) {
          onClose();
          setResults(7);
          setSkills(7);
          setAttitude(7);
          setComments("");
        }
      }}
    >
      <SheetContent className="w-full sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>
            Monthly review — {row?.reviewee_name}
            <span className="ml-2 text-xs font-normal text-muted-foreground">
              ({row?.reviewee_code})
            </span>
          </SheetTitle>
        </SheetHeader>

        <div className="mt-4 space-y-4">
          <p className="text-xs text-muted-foreground">
            Weights for tier <span className="font-semibold text-foreground">{tier}</span>:{" "}
            Results {Math.round(w.r * 100)}% · Skills {Math.round(w.s * 100)}% · Attitude {Math.round(w.a * 100)}%
          </p>

          <ScoreInput label="Results (1–10)" value={results} onChange={setResults} />
          <ScoreInput label="Skills (1–10)" value={skills} onChange={setSkills} />
          <ScoreInput label="Attitude (1–10)" value={attitude} onChange={setAttitude} />

          <div className="rounded-md border border-primary/40 bg-primary/5 p-3 text-center">
            <div className="text-3xl font-bold tabular-nums text-primary">{preview.toFixed(2)}</div>
            <div className="text-xs uppercase tracking-wider text-muted-foreground">
              Weighted final score
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="comments">Comments</Label>
            <Textarea
              id="comments"
              rows={3}
              placeholder="Short note (optional)…"
              value={comments}
              onChange={(e) => setComments(e.target.value.slice(0, 300))}
            />
            <p className="text-right text-xs text-muted-foreground">{comments.length}/300</p>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button
              disabled={!row || !valid || submitting || submitClosed}
              onClick={() =>
                row &&
                onSubmit({
                  id: row.id,
                  results_score: Number(results),
                  skills_score: Number(skills),
                  attitude_score: Number(attitude),
                  comments,
                })
              }
            >
              {submitClosed ? "Window closed" : submitting ? "Submitting…" : "Submit review"}
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function ScoreInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <div className="space-y-1">
      <Label>{label}</Label>
      <Input
        type="number"
        min={1}
        max={10}
        step={0.5}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}
