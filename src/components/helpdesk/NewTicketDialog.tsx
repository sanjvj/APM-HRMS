import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { helpdeskApi, type HelpdeskPriority } from "@/api/helpdesk";
import { Plus, Loader2 } from "lucide-react";
import { toast } from "sonner";

export function NewTicketDialog({ children }: { children?: React.ReactNode }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<HelpdeskPriority>("MEDIUM");
  const [categoryId, setCategoryId] = useState("");
  const [subcategoryId, setSubcategoryId] = useState("");

  const catsQ = useQuery({ queryKey: ["helpdesk", "categories"], queryFn: helpdeskApi.listCategories });
  const categories = catsQ.data ?? [];
  const parents = useMemo(() => categories.filter((c) => !c.parent_id && c.active), [categories]);
  const subs = useMemo(() => categories.filter((c) => c.parent_id === categoryId && c.active), [categories, categoryId]);

  const createMut = useMutation({
    mutationFn: () => helpdeskApi.createTicket({
      subject: subject.trim(),
      description: description.trim() || undefined,
      category_id: categoryId,
      subcategory_id: subcategoryId || undefined,
      priority,
    }),
    onSuccess: (t) => {
      toast.success(`Ticket ${t.ticket_code} created`);
      qc.invalidateQueries({ queryKey: ["helpdesk"] });
      setOpen(false);
      setSubject(""); setDescription(""); setCategoryId(""); setSubcategoryId(""); setPriority("MEDIUM");
    },
    onError: (e: any) => toast.error(e.message ?? "Could not create ticket"),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {children ?? <Button size="sm"><Plus className="mr-1 h-4 w-4" /> New ticket</Button>}
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>Raise a new ticket</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Subject</Label>
            <Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Brief summary" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Category</Label>
              <Select value={categoryId} onValueChange={(v) => { setCategoryId(v); setSubcategoryId(""); }}>
                <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>
                  {parents.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Subcategory</Label>
              <Select value={subcategoryId} onValueChange={setSubcategoryId} disabled={subs.length === 0}>
                <SelectTrigger><SelectValue placeholder={subs.length ? "Select" : "—"} /></SelectTrigger>
                <SelectContent>
                  {subs.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <Label>Priority</Label>
            <Select value={priority} onValueChange={(v) => setPriority(v as HelpdeskPriority)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {(["LOW", "MEDIUM", "HIGH", "CRITICAL"] as HelpdeskPriority[]).map((p) => (
                  <SelectItem key={p} value={p}>{p}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Description</Label>
            <Textarea rows={4} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Explain what happened…" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={() => createMut.mutate()} disabled={!subject.trim() || !categoryId || createMut.isPending}>
            {createMut.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Submit
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
