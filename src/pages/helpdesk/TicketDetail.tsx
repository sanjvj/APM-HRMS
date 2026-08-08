import { useState } from "react";
import { useParams } from "@/lib/router-compat";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { helpdeskApi, type HelpdeskStatus } from "@/api/helpdesk";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { StatusChip, PriorityChip } from "@/components/helpdesk/PriorityChip";
import { SLABadge } from "@/components/helpdesk/SLABadge";
import { useAuthProfile } from "@/features/auth/useAuthProfile";
import { useCurrentEmployee } from "@/features/auth/useCurrentEmployee";
import { AlertCircle, CheckCircle2, Loader2, Paperclip, Star, X } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";

const STAFF_STATUSES: HelpdeskStatus[] = ["ASSIGNED", "IN_PROGRESS", "WAITING_EMPLOYEE", "RESOLVED", "CLOSED", "REJECTED"];

export default function TicketDetail() {
  const { id = "" } = useParams();
  const qc = useQueryClient();
  const profile = useAuthProfile();
  const emp = useCurrentEmployee();
  const roles = (profile.data?.roles ?? []) as string[];
  const isStaff = roles.some((r) => ["MD", "MANAGER", "HR", "MANAGER", "LEADER"].includes(r));

  const q = useQuery({ queryKey: ["helpdesk", "ticket", id], queryFn: () => helpdeskApi.getTicket(id), enabled: !!id });
  const data = q.data;

  const [comment, setComment] = useState("");
  const [internal, setInternal] = useState(false);

  const commentMut = useMutation({
    mutationFn: () => helpdeskApi.addComment(id, comment.trim(), internal),
    onSuccess: () => { toast.success("Comment posted"); setComment(""); qc.invalidateQueries({ queryKey: ["helpdesk", "ticket", id] }); },
    onError: (e: any) => toast.error(e.message ?? "Failed"),
  });

  const statusMut = useMutation({
    mutationFn: (to: HelpdeskStatus) => helpdeskApi.changeStatus(id, to),
    onSuccess: () => { toast.success("Status updated"); qc.invalidateQueries({ queryKey: ["helpdesk"] }); },
    onError: (e: any) => toast.error(e.message ?? "Failed"),
  });

  const approveMut = useMutation({
    mutationFn: ({ approval_id, decision, remarks }: { approval_id: string; decision: "APPROVED" | "REJECTED"; remarks?: string }) =>
      helpdeskApi.decideApproval(approval_id, decision, remarks),
    onSuccess: () => { toast.success("Decision recorded"); qc.invalidateQueries({ queryKey: ["helpdesk"] }); },
    onError: (e: any) => toast.error(e.message ?? "Failed"),
  });

  const rateMut = useMutation({
    mutationFn: ({ score, feedback }: { score: number; feedback?: string }) => helpdeskApi.rate(id, score, feedback),
    onSuccess: () => { toast.success("Thanks for your feedback!"); qc.invalidateQueries({ queryKey: ["helpdesk", "ticket", id] }); },
  });

  async function uploadFile(f: File) {
    try {
      const sign = await helpdeskApi.attachSign(id, f.name, f.type || "application/octet-stream", f.size);
      const up = await supabase.storage.from("helpdesk").uploadToSignedUrl(sign.path, sign.token, f, { contentType: f.type });
      if (up.error) throw up.error;
      await helpdeskApi.attachFinalize({ ticket_id: id, path: sign.path, filename: f.name, mime: f.type, size_bytes: f.size });
      toast.success("Attached"); qc.invalidateQueries({ queryKey: ["helpdesk", "ticket", id] });
    } catch (e: any) { toast.error(e.message ?? "Upload failed"); }
  }

  if (q.isLoading) return <div className="p-8 flex justify-center"><Loader2 className="h-6 w-6 animate-spin" /></div>;
  if (!data) return <div className="p-8 text-center text-muted-foreground">Ticket not found.</div>;
  const { ticket, comments, attachments, events, approvals, rating } = data;

  const canRate = ticket.raised_by_employee_id === emp.data?.id && ["RESOLVED", "CLOSED"].includes(ticket.status_code) && !rating;
  const closeBlocked = ticket.is_exit_ticket && !(approvals.find((a: any) => a.gate === "MANAGER")?.status === "APPROVED" && approvals.find((a: any) => a.gate === "HR")?.status === "APPROVED");

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-6xl mx-auto">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <div className="text-xs font-mono text-muted-foreground">{ticket.ticket_code}</div>
          <h1 className="text-xl font-semibold">{ticket.subject}</h1>
        </div>
        <div className="ml-auto flex flex-wrap gap-2 items-center">
          <StatusChip status={ticket.status_code} />
          <PriorityChip priority={ticket.priority} />
          <SLABadge dueAt={ticket.sla_resolution_by} breached={ticket.sla_breached} />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-4">
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base">Description</CardTitle></CardHeader>
            <CardContent className="text-sm whitespace-pre-wrap">{ticket.description || <span className="text-muted-foreground">—</span>}</CardContent>
          </Card>

          {approvals.length > 0 && (
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-base">Approvals</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {approvals.map((a: any) => {
                  const canDecide = a.status === "PENDING" && (a.approver_user_id === emp.data?.user_id || isStaff);
                  return (
                    <div key={a.id} className="flex items-center gap-2 border rounded-sm p-2">
                      <span className="text-sm font-medium w-24">{a.gate}</span>
                      <StatusChip status={a.status} />
                      {a.remarks && <span className="text-xs text-muted-foreground">{a.remarks}</span>}
                      {canDecide && (
                        <div className="ml-auto flex gap-2">
                          <Button size="sm" variant="outline" onClick={() => approveMut.mutate({ approval_id: a.id, decision: "APPROVED" })}>Approve</Button>
                          <Button size="sm" variant="outline" onClick={() => approveMut.mutate({ approval_id: a.id, decision: "REJECTED" })}>Reject</Button>
                        </div>
                      )}
                    </div>
                  );
                })}
                {closeBlocked && (
                  <p className="text-xs text-amber-700 flex items-center gap-1"><AlertCircle className="h-3 w-3" /> Both Manager and HR approvals are required before closing this exit ticket.</p>
                )}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base">Conversation</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {comments.map((c: any) => (
                <div key={c.id} className={"rounded-sm p-3 " + (c.is_internal ? "bg-amber-50 border border-amber-200" : "bg-muted")}>
                  <div className="text-xs text-muted-foreground flex justify-between">
                    <span>{c.is_internal ? "Internal note" : "Reply"}</span>
                    <span>{format(new Date(c.created_at), "PPp")}</span>
                  </div>
                  <div className="text-sm whitespace-pre-wrap mt-1">{c.body}</div>
                </div>
              ))}
              {!comments.length && <p className="text-sm text-muted-foreground">No comments yet.</p>}
              <div className="space-y-2">
                <Textarea value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Add a reply…" rows={3} />
                <div className="flex items-center gap-3">
                  {isStaff && (
                    <label className="text-xs flex items-center gap-1">
                      <Checkbox checked={internal} onCheckedChange={(v) => setInternal(!!v)} /> Internal note
                    </label>
                  )}
                  <label className="text-xs flex items-center gap-1 cursor-pointer">
                    <Paperclip className="h-3 w-3" /> Attach
                    <input type="file" className="hidden" onChange={(e) => e.target.files?.[0] && uploadFile(e.target.files[0])} />
                  </label>
                  <Button size="sm" className="ml-auto" disabled={!comment.trim() || commentMut.isPending} onClick={() => commentMut.mutate()}>
                    Post
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {attachments.length > 0 && (
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-base">Attachments</CardTitle></CardHeader>
              <CardContent className="space-y-1">
                {attachments.map((a: any) => (
                  <button key={a.id} className="block text-sm hover:underline text-left"
                    onClick={async () => { const u = await helpdeskApi.attachSignedUrl(a.storage_path); window.open(u, "_blank"); }}>
                    <Paperclip className="inline h-3 w-3 mr-1" /> {a.filename}
                  </button>
                ))}
              </CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-4">
          {isStaff && (
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-base">Actions</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                <Label className="text-xs">Change status</Label>
                <Select onValueChange={(v) => statusMut.mutate(v as HelpdeskStatus)}>
                  <SelectTrigger><SelectValue placeholder="Choose…" /></SelectTrigger>
                  <SelectContent>
                    {STAFF_STATUSES.map((s) => <SelectItem key={s} value={s} disabled={s === "CLOSED" && closeBlocked}>{s.split("_").join(" ")}</SelectItem>)}
                  </SelectContent>
                </Select>
                {ticket.status_code === "CLOSED" && <Button size="sm" variant="outline" className="w-full" onClick={() => statusMut.mutate("REOPENED")}>Reopen</Button>}
              </CardContent>
            </Card>
          )}

          {canRate && (
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-base">Rate resolution</CardTitle></CardHeader>
              <CardContent className="flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} onClick={() => rateMut.mutate({ score: n })} className="p-1">
                    <Star className="h-6 w-6 text-amber-500" />
                  </button>
                ))}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base">Timeline</CardTitle></CardHeader>
            <CardContent className="space-y-2 max-h-96 overflow-auto text-xs">
              {events.map((e: any) => (
                <div key={e.id} className="flex gap-2">
                  <span className="text-muted-foreground shrink-0">{format(new Date(e.created_at), "MMM d, HH:mm")}</span>
                  <span><b>{e.event_type}</b> {e.from_value && `${e.from_value} → `}{e.to_value} {e.note && <span className="text-muted-foreground">— {e.note}</span>}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
