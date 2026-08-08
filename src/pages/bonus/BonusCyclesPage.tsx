import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { bonusApi, type BonusCycle } from "@/api/bonus";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { useHasRole } from "@/features/auth/useRoles";
import { Textarea } from "@/components/ui/textarea";

export default function BonusCyclesPage() {
  const canHr = useHasRole(["MD", "MANAGER"]);
  const qc = useQueryClient();
  const cyclesQ = useQuery({ queryKey: ["bonus-cycles"], queryFn: () => bonusApi.cycles() });
  const settingsQ = useQuery({ queryKey: ["bonus-settings"], queryFn: () => bonusApi.settings() });

  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState<Partial<BonusCycle>>({});

  const activateM = useMutation({
    mutationFn: (id: string) => bonusApi.activateCycle(id),
    onSuccess: () => { toast({ title: "Cycle activated" }); qc.invalidateQueries({ queryKey: ["bonus-cycles"] }); },
    onError: (e: any) => toast({ title: "Failed", description: e.message, variant: "destructive" }),
  });
  const lockM = useMutation({
    mutationFn: (id: string) => bonusApi.lockCycle(id),
    onSuccess: () => { toast({ title: "Cycle locked" }); qc.invalidateQueries({ queryKey: ["bonus-cycles"] }); },
  });
  const upsertM = useMutation({
    mutationFn: (payload: any) => bonusApi.upsertCycle(payload),
    onSuccess: () => { toast({ title: "Saved" }); setOpen(false); qc.invalidateQueries({ queryKey: ["bonus-cycles"] }); },
    onError: (e: any) => toast({ title: "Failed", description: e.message, variant: "destructive" }),
  });

  const [policy, setPolicy] = useState<Record<string, any>>({});
  const settings = { ...(settingsQ.data ?? {}), ...policy };
  const saveSettingsM = useMutation({
    mutationFn: () => bonusApi.updateSettings(policy),
    onSuccess: () => { toast({ title: "Settings saved" }); setPolicy({}); qc.invalidateQueries({ queryKey: ["bonus-settings"] }); },
  });

  if (!canHr) return <div className="p-6 text-sm text-muted-foreground">HR access required.</div>;

  return (
    <div className="space-y-6 p-4 md:p-6 pb-16">
      <div>
        <div className="text-[10px] uppercase tracking-[0.2em] text-gold font-semibold">Configuration</div>
        <h1 className="font-serif text-3xl font-semibold">Bonus Cycles & Policy</h1>
        <p className="text-sm text-muted-foreground">Manage Diwali cycles and outlet payroll/bonus formulas.</p>
      </div>

      <Card className="rounded-lg shadow-editorial">
        <CardHeader className="flex flex-row items-end justify-between gap-3">
          <div>
            <CardTitle className="font-serif">Cycles</CardTitle>
            <CardDescription>Diwali-to-Diwali. Only one can be ACTIVE at a time.</CardDescription>
          </div>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button onClick={() => setEdit({ name: "", diwali_date: "", cycle_start: "", cycle_end: "", status: "UPCOMING" })}>
                New Cycle
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>{edit.id ? "Edit Cycle" : "New Bonus Cycle"}</DialogTitle></DialogHeader>
              <div className="grid gap-3">
                <div><Label>Name</Label><Input value={edit.name ?? ""} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="Diwali 2027" /></div>
                <div><Label>Diwali Date</Label><Input type="date" value={edit.diwali_date ?? ""} onChange={(e) => setEdit({ ...edit, diwali_date: e.target.value })} /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div><Label>Cycle Start</Label><Input type="date" value={edit.cycle_start ?? ""} onChange={(e) => setEdit({ ...edit, cycle_start: e.target.value })} /></div>
                  <div><Label>Cycle End</Label><Input type="date" value={edit.cycle_end ?? ""} onChange={(e) => setEdit({ ...edit, cycle_end: e.target.value })} /></div>
                </div>
                <div><Label>Notes</Label><Textarea value={edit.notes ?? ""} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} /></div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
                <Button onClick={() => upsertM.mutate(edit)} disabled={upsertM.isPending}>Save</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead><TableHead>Diwali</TableHead><TableHead>Start</TableHead>
                <TableHead>End</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(cyclesQ.data ?? []).map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-medium">{c.name}</TableCell>
                  <TableCell>{c.diwali_date}</TableCell>
                  <TableCell>{c.cycle_start}</TableCell>
                  <TableCell>{c.cycle_end}</TableCell>
                  <TableCell><Badge variant="outline">{c.status}</Badge></TableCell>
                  <TableCell className="text-right space-x-2">
                    <Button size="sm" variant="ghost" onClick={() => { setEdit(c); setOpen(true); }}>Edit</Button>
                    {c.status !== "ACTIVE" && c.status !== "LOCKED" && (
                      <Button size="sm" variant="outline" onClick={() => activateM.mutate(c.id)}>Activate</Button>
                    )}
                    {c.status === "ACTIVE" && (
                      <Button size="sm" variant="outline" onClick={() => lockM.mutate(c.id)}>Lock</Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {!cyclesQ.data?.length && <TableRow><TableCell colSpan={6} className="text-center text-sm text-muted-foreground py-6">No cycles configured.</TableCell></TableRow>}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card className="rounded-lg shadow-editorial">
        <CardHeader>
          <CardTitle className="font-serif">Outlet Payroll & Bonus Policy</CardTitle>
          <CardDescription>These values drive daily wage, eligibility and bonus formulas system-wide.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 md:grid-cols-3">
            {[
              ["standard_days", "Salary Base Days", 30],
              ["required_working_days", "Required Working Days", 26],
              ["paid_weekoffs", "Paid Weekly Offs", 4],
              ["bonus_min_days", "Bonus Minimum Days", 160],
              ["bonus_max_days", "Bonus Maximum Days", 300],
              ["bonus_divisor", "Bonus Divisor", 12],
            ].map(([k, label]) => (
              <div key={k as string}>
                <Label>{label as string}</Label>
                <Input
                  type="number"
                  value={settings[k as string] ?? ""}
                  onChange={(e) => setPolicy({ ...policy, [k as string]: Number(e.target.value) })}
                />
              </div>
            ))}
          </div>
          <div className="mt-4 rounded-md border border-line bg-muted/30 p-3 text-xs text-muted-foreground">
            <div><b>Daily Wage</b> = Monthly Salary ÷ Salary Base Days</div>
            <div><b>Eligible Months</b> = Approved Working Days ÷ 26 (rounded to 1 decimal, half up)</div>
            <div><b>Bonus</b> = Eligible Months × (Monthly Salary ÷ Bonus Divisor). Capped at Monthly Salary.</div>
          </div>
          <div className="mt-4 flex justify-end">
            <Button onClick={() => saveSettingsM.mutate()} disabled={saveSettingsM.isPending || Object.keys(policy).length === 0}>Save Policy</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
