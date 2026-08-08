import { useState } from "react";
import { Loader2, Save } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { toast } from "@/hooks/use-toast";
import { useReviewDetail, useReviewActions, useInvalidatePerf } from "./hooks";

interface Props {
  reviewId: string | null;
  onClose: () => void;
  mode: "self" | "approver";
}

export function ReviewSheet({ reviewId, onClose, mode }: Props) {
  const q = useReviewDetail(reviewId ?? undefined);
  const { save, submit, approve, reject } = useReviewActions();
  const invalidate = useInvalidatePerf();
  const [remarks, setRemarks] = useState("");
  const [krasDraft, setKrasDraft] = useState<Record<string, number>>({});
  const [skillsDraft, setSkillsDraft] = useState<Record<string, number>>({});

  const detail = q.data?.data;
  const review = detail?.review as Record<string, unknown> | undefined;
  const kraScores = (detail?.kraScores ?? []) as Array<Record<string, unknown>>;
  const skillScores = (detail?.skillScores ?? []) as Array<Record<string, unknown>>;
  const locked = review?.status === "APPROVED" || review?.status === "CLOSED";

  const doSave = async () => {
    if (!reviewId) return;
    const kraPayload = kraScores.map((k) => ({
      id: k.id,
      actual: krasDraft[k.id as string] ?? Number(k.actual ?? 0),
    }));
    const skillPayload = skillScores.map((s) => ({
      id: s.id,
      score: skillsDraft[s.id as string] ?? Number(s.score ?? 0),
    }));
    await save.mutateAsync({ id: reviewId, kra: kraPayload, skills: skillPayload });
    toast({ title: "Saved" });
  };

  const doSubmit = async () => {
    if (!reviewId) return;
    await submit.mutateAsync({ id: reviewId, remarks });
    toast({ title: "Submitted" });
    invalidate();
    onClose();
  };

  const doApprove = async () => {
    if (!reviewId) return;
    await approve.mutateAsync({ id: reviewId, remarks });
    toast({ title: "Approved" });
    invalidate();
    onClose();
  };

  const doReject = async () => {
    if (!reviewId) return;
    await reject.mutateAsync({ id: reviewId, remarks });
    toast({ title: "Sent back" });
    invalidate();
    onClose();
  };

  return (
    <Sheet open={!!reviewId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full sm:max-w-2xl overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Performance review</SheetTitle>
          <SheetDescription>
            {review ? <>Stage <Badge variant="secondary">{review.current_stage as string}</Badge> · Status {review.status as string}</> : "Loading…"}
          </SheetDescription>
        </SheetHeader>
        {q.isLoading || !detail ? (
          <div className="mt-8 flex justify-center"><Loader2 className="h-6 w-6 animate-spin" /></div>
        ) : (
          <div className="mt-4 space-y-6">
            <section className="space-y-3">
              <h3 className="text-sm font-semibold">KRAs</h3>
              {kraScores.length === 0 ? (
                <p className="text-xs text-muted-foreground">No KRAs assigned.</p>
              ) : kraScores.map((k) => (
                <div key={k.id as string} className="grid gap-1.5 rounded-lg border p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">{k.kra_name as string}</span>
                    <Badge variant="outline">Weight {Number(k.weightage ?? 0)}%</Badge>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs text-muted-foreground">
                    <div>Target: {String(k.target ?? "—")}</div>
                    <div>Achievement: {Number(k.achievement_pct ?? 0).toFixed(1)}%</div>
                    <div>Score: {Number(k.score ?? 0).toFixed(1)}</div>
                  </div>
                  <div className="grid gap-1">
                    <Label className="text-xs">Actual</Label>
                    <Input type="number" disabled={locked} defaultValue={Number(k.actual ?? 0)}
                      onChange={(e) => setKrasDraft((d) => ({ ...d, [k.id as string]: Number(e.target.value) }))} />
                  </div>
                </div>
              ))}
            </section>

            <Separator />

            <section className="space-y-3">
              <h3 className="text-sm font-semibold">Skills, knowledge & behaviour</h3>
              {skillScores.length === 0 ? (
                <p className="text-xs text-muted-foreground">No parameters configured.</p>
              ) : skillScores.map((s) => (
                <div key={s.id as string} className="flex items-center gap-3 rounded-lg border p-3">
                  <div className="flex-1">
                    <div className="text-sm font-medium">{s.skill_name as string}</div>
                    <div className="text-xs text-muted-foreground">{s.category as string} · Max {Number(s.max_score ?? 5)}</div>
                  </div>
                  <Input
                    type="number"
                    className="w-24"
                    min={0}
                    max={Number(s.max_score ?? 5)}
                    disabled={locked}
                    defaultValue={Number(s.score ?? 0)}
                    onChange={(e) => setSkillsDraft((d) => ({ ...d, [s.id as string]: Number(e.target.value) }))}
                  />
                </div>
              ))}
            </section>

            <Separator />

            <section className="grid gap-2">
              <Label className="text-xs">Remarks</Label>
              <Textarea rows={3} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Comments for this stage…" />
            </section>

            <section className="grid grid-cols-2 gap-3 rounded-lg border bg-muted/40 p-3 text-sm">
              <div>KRA score: <b>{Number(review?.kra_score ?? 0).toFixed(1)}</b></div>
              <div>Skills score: <b>{Number(review?.skills_score ?? 0).toFixed(1)}</b></div>
              <div>Culture score: <b>{Number(review?.culture_score ?? 0).toFixed(1)}</b></div>
              <div>Final: <b>{Number(review?.final_score ?? 0).toFixed(1)}</b></div>
            </section>

            <div className="flex flex-wrap justify-end gap-2">
              {!locked && (
                <Button variant="outline" onClick={doSave} disabled={save.isPending}>
                  <Save className="h-4 w-4 mr-1" /> Save draft
                </Button>
              )}
              {mode === "self" && !locked && (
                <Button onClick={doSubmit} disabled={submit.isPending}>Submit</Button>
              )}
              {mode === "approver" && !locked && (
                <>
                  <Button variant="destructive" onClick={doReject} disabled={reject.isPending}>Send back</Button>
                  <Button onClick={doApprove} disabled={approve.isPending}>Approve</Button>
                </>
              )}
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
