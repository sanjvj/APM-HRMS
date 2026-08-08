import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus, Search, Trash2, X } from "lucide-react";
import { employeesApi } from "@/api";
import { appraisalsApi, type AppraisalGoal } from "@/api/appraisals";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Checkbox } from "@/components/ui/checkbox";
import { Slider } from "@/components/ui/slider";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useHasRole } from "@/features/auth/useRoles";
import { useToast } from "@/hooks/use-toast";
import type { Employee } from "@/types/domain";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  defaultCycle?: string;
}

function defaultCycleStr() {
  const d = new Date();
  return `${d.toLocaleString("en-US", { month: "short" })}-${d.getFullYear()}`;
}

export function GiveAppraisalDialog({ open, onOpenChange, defaultCycle }: Props) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const isMD = useHasRole("MD");

  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [cycle, setCycle] = useState(defaultCycle ?? defaultCycleStr());
  const [rating, setRating] = useState<string>("4");
  const [kra, setKra] = useState<number>(80);
  const [skills, setSkills] = useState<number>(80);
  const [attitude, setAttitude] = useState<number>(80);
  const overall = Math.round(kra * 0.5 + skills * 0.3 + attitude * 0.2);

  const applyRating = (v: string) => {
    setRating(v);
    const base = Math.max(0, Math.min(100, Number(v) * 20));
    setKra(base);
    setSkills(base);
    setAttitude(base);
  };
  const [summary, setSummary] = useState("");
  const [goals, setGoals] = useState<AppraisalGoal[]>([]);
  const [approveNow, setApproveNow] = useState(isMD);

  const employeesQ = useQuery({
    queryKey: ["employees", "for-appraisal"],
    queryFn: () => employeesApi.listEmployees({ includeArchived: false }),
    enabled: open,
  });

  const employees = (employeesQ.data ?? []) as Employee[];
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter((e) => {
      const name = `${e.first_name ?? ""} ${e.last_name ?? ""}`.toLowerCase();
      return (
        name.includes(q) ||
        (e.employee_code ?? "").toLowerCase().includes(q) ||
        (e.designation ?? "").toLowerCase().includes(q)
      );
    });
  }, [employees, search]);

  const toggle = (id: string) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const createM = useMutation({
    mutationFn: () =>
      appraisalsApi.createMany({
        employee_ids: selectedIds,
        cycle,
        rating: rating ? Number(rating) : null,
        kra_score: kra,
        skills_score: skills,
        attitude_score: attitude,
        summary,
        goals: goals.filter((g) => g.title.trim()),
        status: approveNow && isMD ? "APPROVED" : "PENDING",
      }),
    onSuccess: (rows) => {
      toast({ title: "Appraisal saved", description: `${rows.length} record(s) created.` });
      qc.invalidateQueries({ queryKey: ["appraisals"] });
      qc.invalidateQueries({ queryKey: ["appraisal"] });
      qc.invalidateQueries({ queryKey: ["points-ledger"] });
      qc.invalidateQueries({ queryKey: ["leaderboard"] });
      onOpenChange(false);
      setSelectedIds([]);
      setSummary("");
      setGoals([]);
    },
    onError: (e: Error) => toast({ title: "Failed", description: e.message, variant: "destructive" }),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Give Appraisal</DialogTitle>
        </DialogHeader>

        <div className="grid gap-4 md:grid-cols-2">
          {/* Employees picker */}
          <div className="space-y-2">
            <Label>Employees ({selectedIds.length} selected)</Label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search name, code, designation…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8"
              />
            </div>
            {selectedIds.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {selectedIds.map((id) => {
                  const e = employees.find((x) => x.id === id);
                  if (!e) return null;
                  return (
                    <Badge key={id} variant="secondary" className="gap-1">
                      {e.first_name} {e.last_name}
                      <button onClick={() => toggle(id)} type="button" aria-label="Remove">
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  );
                })}
              </div>
            )}
            <ScrollArea className="h-64 rounded-md border">
              {employeesQ.isLoading ? (
                <div className="flex h-full items-center justify-center p-4 text-sm text-muted-foreground">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading…
                </div>
              ) : filtered.length === 0 ? (
                <p className="p-4 text-center text-sm text-muted-foreground">No employees match.</p>
              ) : (
                <ul className="divide-y">
                  {filtered.map((e) => (
                    <li
                      key={e.id}
                      className="flex items-center gap-2 px-3 py-2 hover:bg-muted/50"
                      onClick={() => toggle(e.id)}
                    >
                      <Checkbox checked={selectedSet.has(e.id)} onCheckedChange={() => toggle(e.id)} />
                      <div className="flex-1 cursor-pointer">
                        <div className="text-sm font-medium">
                          {e.first_name} {e.last_name}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {e.employee_code} • {e.designation ?? "—"}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </ScrollArea>
          </div>

          {/* Form */}
          <div className="space-y-3">
            <div>
              <Label htmlFor="cycle">Cycle</Label>
              <Input id="cycle" value={cycle} onChange={(e) => setCycle(e.target.value)} placeholder="e.g. Jul-2026, 2026-Q3" />
            </div>
            <div>
              <Label htmlFor="rating">Rating (1–5)</Label>
              <Select value={rating} onValueChange={applyRating}>
                <SelectTrigger id="rating">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <SelectItem key={n} value={String(n)}>
                      {n} — {["Needs improvement", "Below expectations", "Meets", "Exceeds", "Outstanding"][n - 1]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-3 rounded-lg border p-3">
              <div className="flex items-center justify-between">
                <Label className="text-xs uppercase tracking-wide text-muted-foreground">
                  Performance pillars
                </Label>
                <Badge variant="secondary">Overall {overall}</Badge>
              </div>
              {([
                ["KRA / Delivery", kra, setKra, "50%"],
                ["Skills", skills, setSkills, "30%"],
                ["Attitude", attitude, setAttitude, "20%"],
              ] as const).map(([label, val, set, weight]) => (
                <div key={label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium">
                      {label} <span className="text-muted-foreground">({weight})</span>
                    </span>
                    <span className="tabular-nums text-muted-foreground">{val}</span>
                  </div>
                  <Slider
                    value={[val]}
                    min={0}
                    max={100}
                    step={1}
                    onValueChange={([v]) => set(v)}
                  />
                </div>
              ))}
            </div>
            <div>
              <Label htmlFor="summary">Summary / Remarks</Label>
              <Textarea
                id="summary"
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                rows={4}
                placeholder="Highlights, strengths, areas to improve…"
              />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Goals / KRAs (optional)</Label>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setGoals((g) => [...g, { title: "", detail: "" }])}
                >
                  <Plus className="mr-1 h-3.5 w-3.5" /> Add
                </Button>
              </div>
              {goals.map((g, i) => (
                <div key={i} className="flex items-start gap-2">
                  <Input
                    placeholder="Goal title"
                    value={g.title}
                    onChange={(e) =>
                      setGoals((gs) => gs.map((x, j) => (i === j ? { ...x, title: e.target.value } : x)))
                    }
                  />
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={() => setGoals((gs) => gs.filter((_, j) => j !== i))}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
            {isMD && (
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={approveNow} onCheckedChange={(v) => setApproveNow(!!v)} />
                Approve immediately (MD)
              </label>
            )}
            {!isMD && (
              <p className="text-xs text-muted-foreground">
                Submitted for MD approval. Employees see the appraisal once approved.
              </p>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => createM.mutate()}
            disabled={createM.isPending || selectedIds.length === 0}
          >
            {createM.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save Appraisal{selectedIds.length > 1 ? "s" : ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
