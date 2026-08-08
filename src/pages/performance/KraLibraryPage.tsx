import { useMemo, useState } from "react";
import { Plus, Trash2, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { performanceApi } from "@/api/performance";
import { useKras, useInvalidatePerf } from "@/features/performance/hooks";

const GOAL_TYPES = ["NUMERIC", "PERCENTAGE", "CURRENCY", "BOOLEAN", "TEXT"];
const FREQ = ["MONTHLY", "QUARTERLY", "HALF_YEARLY", "YEARLY"];

export default function KraLibraryPage() {
  const { data, isLoading } = useKras();
  const invalidate = useInvalidatePerf();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Record<string, string>>({
    name: "",
    description: "",
    weightage: "0",
    goal_type: "NUMERIC",
    target: "",
    unit: "",
    frequency: "MONTHLY",
  });
  const [saving, setSaving] = useState(false);

  const rows = useMemo(() => (data?.data ?? []) as Array<Record<string, unknown>>, [data]);

  const save = async () => {
    if (!form.name.trim()) return toast({ title: "Name is required", variant: "destructive" });
    setSaving(true);
    try {
      await performanceApi.upsertKra({
        name: form.name,
        description: form.description || null,
        weightage: Number(form.weightage || 0),
        goal_type: form.goal_type,
        target: form.target ? Number(form.target) : null,
        unit: form.unit || null,
        frequency: form.frequency,
        status: "ACTIVE",
      });
      toast({ title: "KRA saved" });
      setOpen(false);
      setForm({ name: "", description: "", weightage: "0", goal_type: "NUMERIC", target: "", unit: "", frequency: "MONTHLY" });
      invalidate();
    } catch (e) {
      toast({ title: "Save failed", description: (e as Error).message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    if (!confirm("Archive this KRA?")) return;
    await performanceApi.deleteKra(id);
    toast({ title: "Archived" });
    invalidate();
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>KRA library</CardTitle>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm"><Plus className="h-4 w-4 mr-1" /> New KRA</Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg">
            <DialogHeader><DialogTitle>Create KRA</DialogTitle></DialogHeader>
            <div className="grid gap-3">
              <div className="grid gap-1.5">
                <Label>Name</Label>
                <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div className="grid gap-1.5">
                <Label>Description</Label>
                <Textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5">
                  <Label>Weightage (%)</Label>
                  <Input type="number" value={form.weightage} onChange={(e) => setForm({ ...form, weightage: e.target.value })} />
                </div>
                <div className="grid gap-1.5">
                  <Label>Goal type</Label>
                  <Select value={form.goal_type} onValueChange={(v) => setForm({ ...form, goal_type: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {GOAL_TYPES.map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-1.5">
                  <Label>Target</Label>
                  <Input type="number" value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value })} />
                </div>
                <div className="grid gap-1.5">
                  <Label>Unit</Label>
                  <Input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} placeholder="e.g. units, %, INR" />
                </div>
                <div className="grid gap-1.5 col-span-2">
                  <Label>Frequency</Label>
                  <Select value={form.frequency} onValueChange={(v) => setForm({ ...form, frequency: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {FREQ.map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button onClick={save} disabled={saving}>{saving && <Loader2 className="h-4 w-4 animate-spin mr-1" />}Save</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No KRAs yet. Create your first one to get started.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Target</TableHead>
                <TableHead>Weight</TableHead>
                <TableHead>Frequency</TableHead>
                <TableHead>Status</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id as string}>
                  <TableCell className="font-medium">{r.name as string}</TableCell>
                  <TableCell><Badge variant="secondary">{r.goal_type as string}</Badge></TableCell>
                  <TableCell>{r.target != null ? `${r.target}${r.unit ? " " + r.unit : ""}` : "—"}</TableCell>
                  <TableCell>{Number(r.weightage ?? 0)}%</TableCell>
                  <TableCell>{r.frequency as string}</TableCell>
                  <TableCell>
                    <Badge variant={r.status === "ACTIVE" ? "default" : "outline"}>{r.status as string}</Badge>
                  </TableCell>
                  <TableCell>
                    <Button size="icon" variant="ghost" onClick={() => remove(r.id as string)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
