import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { helpdeskApi, type HelpdeskCategory, type HelpdeskPriority } from "@/api/helpdesk";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";

export default function HelpdeskAdmin() {
  const qc = useQueryClient();
  const catsQ = useQuery({ queryKey: ["helpdesk", "categories"], queryFn: helpdeskApi.listCategories });
  const statusQ = useQuery({ queryKey: ["helpdesk", "statuses"], queryFn: helpdeskApi.listStatuses });
  const categories = catsQ.data ?? [];
  const parents = categories.filter((c) => !c.parent_id);

  const [form, setForm] = useState<Partial<HelpdeskCategory>>({
    name: "", parent_id: null, department: "HR",
    default_priority: "MEDIUM", sla_response_min: 240, sla_resolution_min: 2880,
    sla_escalation_min: 1440, requires_two_gate: false, is_exit_category: false, active: true,
  });

  const saveMut = useMutation({
    mutationFn: () => helpdeskApi.saveCategory(form),
    onSuccess: () => { toast.success("Category saved"); qc.invalidateQueries({ queryKey: ["helpdesk", "categories"] }); setForm({ ...form, id: undefined, name: "" }); },
    onError: (e: any) => toast.error(e.message ?? "Failed"),
  });

  const toggleActive = useMutation({
    mutationFn: (c: HelpdeskCategory) => helpdeskApi.saveCategory({ id: c.id, active: !c.active }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["helpdesk", "categories"] }),
  });

  const [sla, setSla] = useState<any[]>([]);
  const slaData = statusQ.data?.sla ?? [];

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-5xl mx-auto">
      <h1 className="text-2xl font-semibold">Helpdesk configuration</h1>

      <Card>
        <CardHeader><CardTitle className="text-base">Add / edit category</CardTitle></CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2">
          <div><Label>Name</Label><Input value={form.name ?? ""} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div><Label>Department</Label><Input value={form.department ?? ""} onChange={(e) => setForm({ ...form, department: e.target.value })} /></div>
          <div>
            <Label>Parent</Label>
            <Select value={form.parent_id ?? "__root"} onValueChange={(v) => setForm({ ...form, parent_id: v === "__root" ? null : v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__root">Top level</SelectItem>
                {parents.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Default priority</Label>
            <Select value={form.default_priority} onValueChange={(v) => setForm({ ...form, default_priority: v as HelpdeskPriority })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{["LOW", "MEDIUM", "HIGH", "CRITICAL"].map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div><Label>SLA response (min)</Label><Input type="number" value={form.sla_response_min} onChange={(e) => setForm({ ...form, sla_response_min: +e.target.value })} /></div>
          <div><Label>SLA resolution (min)</Label><Input type="number" value={form.sla_resolution_min} onChange={(e) => setForm({ ...form, sla_resolution_min: +e.target.value })} /></div>
          <div><Label>Escalation (min)</Label><Input type="number" value={form.sla_escalation_min} onChange={(e) => setForm({ ...form, sla_escalation_min: +e.target.value })} /></div>
          <div className="flex items-center gap-4 pt-6">
            <label className="flex items-center gap-2"><Checkbox checked={!!form.requires_two_gate} onCheckedChange={(v) => setForm({ ...form, requires_two_gate: !!v })} /> <span className="text-sm">Requires Manager + HR approval</span></label>
            <label className="flex items-center gap-2"><Checkbox checked={!!form.is_exit_category} onCheckedChange={(v) => setForm({ ...form, is_exit_category: !!v })} /> <span className="text-sm">Exit ticket</span></label>
          </div>
          <div className="md:col-span-2">
            <Button onClick={() => saveMut.mutate()} disabled={!form.name || saveMut.isPending}>
              {saveMut.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {form.id ? "Update" : "Add"} category
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Existing categories</CardTitle></CardHeader>
        <CardContent className="space-y-1 text-sm">
          {categories.map((c) => (
            <div key={c.id} className="flex items-center gap-2 py-1 border-b last:border-0">
              <span className={c.parent_id ? "pl-6 text-muted-foreground" : "font-medium"}>{c.name}</span>
              <span className="text-xs text-muted-foreground">{c.department}</span>
              {c.requires_two_gate && <span className="text-[10px] px-1 rounded-sm bg-purple-100 text-purple-800">2-GATE</span>}
              {c.is_exit_category && <span className="text-[10px] px-1 rounded-sm bg-rose-100 text-rose-800">EXIT</span>}
              <div className="ml-auto flex items-center gap-2">
                <span className="text-xs text-muted-foreground">SLA {c.sla_resolution_min}m</span>
                <Switch checked={c.active} onCheckedChange={() => toggleActive.mutate(c)} />
                <Button size="sm" variant="ghost" onClick={() => setForm(c)}>Edit</Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Priority SLA policy</CardTitle></CardHeader>
        <CardContent className="text-sm space-y-1">
          {slaData.map((p) => (
            <div key={p.priority} className="flex items-center gap-4 py-1 border-b last:border-0">
              <span className="w-20 font-medium">{p.priority}</span>
              <span className="text-muted-foreground">Response: {p.response_min}m</span>
              <span className="text-muted-foreground">Resolution: {p.resolution_min}m</span>
              <span className="text-muted-foreground">Escalation: {p.escalation_min}m</span>
            </div>
          ))}
          <p className="text-xs text-muted-foreground pt-2">Edit priority SLA in code via <code>helpdesk_sla_policies</code>. Categories can override per subject.</p>
        </CardContent>
      </Card>
    </div>
  );
}
