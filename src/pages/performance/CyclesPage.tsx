import { useMemo, useState } from "react";
import { Loader2, Plus, Lock, CheckCircle2, PlayCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { performanceApi } from "@/api/performance";
import { useCycles, useInvalidatePerf } from "@/features/performance/hooks";

const TYPES = ["MONTHLY", "QUARTERLY", "HALF_YEARLY", "ANNUAL"];
const now = new Date();

export default function CyclesPage() {
  const { data, isLoading } = useCycles();
  const invalidate = useInvalidatePerf();
  const [open, setOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: `${now.toLocaleString("en", { month: "long" })} ${now.getFullYear()}`,
    cycle_type: "MONTHLY",
    period_year: String(now.getFullYear()),
    period_month: String(now.getMonth() + 1),
  });

  const rows = useMemo(() => (data?.data ?? []) as Array<Record<string, unknown>>, [data]);

  const create = async () => {
    try {
      await performanceApi.createCycle({
        name: form.name,
        cycle_type: form.cycle_type,
        period_year: Number(form.period_year),
        period_month: form.cycle_type === "MONTHLY" ? Number(form.period_month) : null,
        status: "DRAFT",
      });
      toast({ title: "Cycle created" });
      setOpen(false);
      invalidate();
    } catch (e) {
      toast({ title: "Failed", description: (e as Error).message, variant: "destructive" });
    }
  };

  const action = async (id: string, kind: "open" | "lock" | "close") => {
    setBusyId(id);
    try {
      if (kind === "open") await performanceApi.openCycle(id);
      if (kind === "lock") await performanceApi.lockCycle(id);
      if (kind === "close") await performanceApi.closeCycle(id);
      toast({ title: `Cycle ${kind}ed` });
      invalidate();
    } catch (e) {
      toast({ title: "Failed", description: (e as Error).message, variant: "destructive" });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>Review cycles</CardTitle>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm"><Plus className="h-4 w-4 mr-1" /> New cycle</Button>
          </DialogTrigger>
          <DialogContent className="max-w-md">
            <DialogHeader><DialogTitle>Create cycle</DialogTitle></DialogHeader>
            <div className="grid gap-3">
              <div className="grid gap-1.5">
                <Label>Name</Label>
                <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="grid gap-1.5">
                  <Label>Type</Label>
                  <Select value={form.cycle_type} onValueChange={(v) => setForm({ ...form, cycle_type: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="grid gap-1.5">
                  <Label>Year</Label>
                  <Input type="number" value={form.period_year} onChange={(e) => setForm({ ...form, period_year: e.target.value })} />
                </div>
                <div className="grid gap-1.5">
                  <Label>Month</Label>
                  <Input type="number" min={1} max={12} value={form.period_month}
                    disabled={form.cycle_type !== "MONTHLY"}
                    onChange={(e) => setForm({ ...form, period_month: e.target.value })} />
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button onClick={create}>Create</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No cycles yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Period</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Status</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id as string}>
                  <TableCell className="font-medium">{r.name as string}</TableCell>
                  <TableCell>{r.period_year as number}{r.period_month ? `-${String(r.period_month).padStart(2, "0")}` : ""}</TableCell>
                  <TableCell><Badge variant="secondary">{r.cycle_type as string}</Badge></TableCell>
                  <TableCell>
                    <Badge variant={r.status === "OPEN" ? "default" : r.status === "CLOSED" ? "outline" : "secondary"}>
                      {r.status as string}
                    </Badge>
                  </TableCell>
                  <TableCell className="flex gap-2 justify-end">
                    {r.status === "DRAFT" && (
                      <Button size="sm" variant="outline" disabled={busyId === r.id} onClick={() => action(r.id as string, "open")}>
                        <PlayCircle className="h-4 w-4 mr-1" /> Open
                      </Button>
                    )}
                    {r.status === "OPEN" && (
                      <Button size="sm" variant="outline" disabled={busyId === r.id} onClick={() => action(r.id as string, "lock")}>
                        <Lock className="h-4 w-4 mr-1" /> Lock
                      </Button>
                    )}
                    {(r.status === "OPEN" || r.status === "LOCKED") && (
                      <Button size="sm" variant="outline" disabled={busyId === r.id} onClick={() => action(r.id as string, "close")}>
                        <CheckCircle2 className="h-4 w-4 mr-1" /> Close
                      </Button>
                    )}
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
