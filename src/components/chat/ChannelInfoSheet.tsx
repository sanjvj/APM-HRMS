import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Crown, LogOut, MoreVertical, Pencil, Search, ShieldMinus, ShieldPlus, UserPlus, UserMinus, Check,
} from "lucide-react";
import { toast } from "sonner";
import * as chatApi from "@/api/chat";
import type { ChannelMember } from "@/api/chat";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";

function initials(name: string | null | undefined): string {
  if (!name) return "?";
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("");
}

export function ChannelInfoSheet({
  open,
  onOpenChange,
  channelId,
  currentUserId,
  onLeft,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  channelId: string;
  currentUserId: string;
  onLeft?: () => void;
}) {
  const qc = useQueryClient();
  const [editOpen, setEditOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);

  const infoQ = useQuery({
    queryKey: ["chat-channel-info", channelId],
    queryFn: () => chatApi.getChannelInfo(channelId),
    enabled: open,
  });
  const membersQ = useQuery({
    queryKey: ["chat-members", channelId],
    queryFn: () => chatApi.listMembers(channelId),
    enabled: open,
  });

  const info = infoQ.data;
  const members = useMemo(() => membersQ.data ?? [], [membersQ.data]);
  const iAmAdmin = members.some((m) => m.user_id === currentUserId && m.role === "ADMIN");

  const sorted = useMemo(() => {
    const byName = (a: ChannelMember, b: ChannelMember) =>
      (a.full_name || a.employee_code || "").localeCompare(b.full_name || b.employee_code || "");
    return [
      ...members.filter((m) => m.role === "ADMIN").sort(byName),
      ...members.filter((m) => m.role !== "ADMIN").sort(byName),
    ];
  }, [members]);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["chat-members", channelId] });
    qc.invalidateQueries({ queryKey: ["chat-channel-info", channelId] });
    qc.invalidateQueries({ queryKey: ["chat-channels"] });
  };

  const roleM = useMutation({
    mutationFn: (v: { userId: string; role: "ADMIN" | "MEMBER" }) =>
      chatApi.setMemberRole(channelId, v.userId, v.role),
    onSuccess: (_d, v) => {
      refresh();
      toast.success(v.role === "ADMIN" ? "Member is now an admin" : "Admin rights removed");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const removeM = useMutation({
    mutationFn: (userId: string) => chatApi.removeMember(channelId, userId),
    onSuccess: (_d, userId) => {
      refresh();
      if (userId === currentUserId) {
        toast.success("You left the group");
        onOpenChange(false);
        onLeft?.();
      } else {
        toast.success("Member removed");
      }
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="right" className="flex w-full flex-col gap-0 overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>Group info</SheetTitle>
          </SheetHeader>

          <div className="mt-4 flex flex-col items-center text-center">
            <Avatar className="h-20 w-20">
              <AvatarFallback className="bg-accent/20 text-xl text-accent-foreground">
                {initials(info?.name)}
              </AvatarFallback>
            </Avatar>
            <h3 className="mt-3 text-lg font-semibold">{info?.name ?? "Group"}</h3>
            <p className="text-sm text-muted-foreground">
              {info?.type === "COMMUNITY" ? "Community" : "Group"} · {info?.member_count ?? members.length} members
            </p>
            {info?.description && <p className="mt-2 text-sm">{info.description}</p>}
            {iAmAdmin && (
              <Button variant="outline" size="sm" className="mt-3" onClick={() => setEditOpen(true)}>
                <Pencil className="mr-2 h-3.5 w-3.5" /> Edit group
              </Button>
            )}
          </div>

          <Separator className="my-4" />

          <p className="text-xs text-muted-foreground">
            Created by {info?.creator_name ?? "Unknown"}
            {info?.created_at
              ? ` on ${new Date(info.created_at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}`
              : ""}
          </p>

          <Separator className="my-4" />

          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-medium">{members.length} members</p>
            {iAmAdmin && (
              <Button variant="ghost" size="sm" onClick={() => setAddOpen(true)}>
                <UserPlus className="mr-2 h-4 w-4" /> Add
              </Button>
            )}
          </div>

          <div className="flex-1">
            {membersQ.isLoading && <p className="text-sm text-muted-foreground">Loading members…</p>}
            {sorted.map((m) => {
              const isMe = m.user_id === currentUserId;
              return (
                <div key={m.user_id} className="flex items-center gap-3 rounded-lg px-1 py-2 hover:bg-muted/50">
                  <Avatar className="h-9 w-9">
                    <AvatarFallback className="bg-primary/10 text-primary">{initials(m.full_name)}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {m.full_name || m.employee_code || "Member"}{" "}
                      {isMe && <span className="text-muted-foreground">(You)</span>}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {[m.employee_code, m.designation].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  {m.role === "ADMIN" && (
                    <Badge variant="secondary" className="shrink-0">
                      <Crown className="mr-1 h-3 w-3" /> Admin
                    </Badge>
                  )}
                  {iAmAdmin && !isMe && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label="Member options">
                          <MoreVertical className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {m.role === "MEMBER" ? (
                          <DropdownMenuItem onClick={() => roleM.mutate({ userId: m.user_id, role: "ADMIN" })}>
                            <ShieldPlus className="mr-2 h-4 w-4" /> Make group admin
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem onClick={() => roleM.mutate({ userId: m.user_id, role: "MEMBER" })}>
                            <ShieldMinus className="mr-2 h-4 w-4" /> Dismiss as admin
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem className="text-destructive" onClick={() => removeM.mutate(m.user_id)}>
                          <UserMinus className="mr-2 h-4 w-4" /> Remove from group
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </div>
              );
            })}
          </div>

          <Separator className="my-4" />
          <Button
            variant="ghost"
            className="mb-6 justify-start text-destructive hover:text-destructive"
            onClick={() => removeM.mutate(currentUserId)}
          >
            <LogOut className="mr-2 h-4 w-4" /> Exit group
          </Button>
        </SheetContent>
      </Sheet>

      <EditGroupDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        channelId={channelId}
        name={info?.name ?? ""}
        description={info?.description ?? ""}
        onSaved={refresh}
      />
      <AddMembersDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        channelId={channelId}
        existing={new Set(members.map((m) => m.user_id))}
        onAdded={refresh}
      />
    </>
  );
}

function EditGroupDialog({
  open, onOpenChange, channelId, name, description, onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  channelId: string;
  name: string;
  description: string;
  onSaved: () => void;
}) {
  const [n, setN] = useState(name);
  const [d, setD] = useState(description);

  const m = useMutation({
    mutationFn: () => chatApi.updateChannel(channelId, n, d),
    onSuccess: () => {
      onSaved();
      onOpenChange(false);
      toast.success("Group updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (v) { setN(name); setD(description); }
        onOpenChange(v);
      }}
    >
      <DialogContent>
        <DialogHeader><DialogTitle>Edit group</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <Input value={n} onChange={(e) => setN(e.target.value)} placeholder="Group name" />
          <Textarea value={d} onChange={(e) => setD(e.target.value)} placeholder="Description (optional)" rows={3} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={() => m.mutate()} disabled={!n.trim() || m.isPending}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AddMembersDialog({
  open, onOpenChange, channelId, existing, onAdded,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  channelId: string;
  existing: Set<string>;
  onAdded: () => void;
}) {
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());

  const dirQ = useQuery({
    queryKey: ["chat-directory"],
    queryFn: () => chatApi.listDirectory(),
    enabled: open,
  });

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (dirQ.data ?? [])
      .filter((e) => !existing.has(e.user_id))
      .filter((e) =>
        !term ||
        (e.full_name ?? "").toLowerCase().includes(term) ||
        (e.employee_code ?? "").toLowerCase().includes(term));
  }, [dirQ.data, existing, q]);

  const m = useMutation({
    mutationFn: () => chatApi.addMembers(channelId, [...picked]),
    onSuccess: () => {
      onAdded();
      setPicked(new Set());
      onOpenChange(false);
      toast.success("Members added");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) { setQ(""); setPicked(new Set()); } onOpenChange(v); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Add members</DialogTitle></DialogHeader>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search employees" />
        </div>
        <ScrollArea className="h-72 pr-2">
          {list.map((e) => {
            const on = picked.has(e.user_id);
            return (
              <button
                key={e.user_id}
                type="button"
                onClick={() =>
                  setPicked((prev) => {
                    const next = new Set(prev);
                    if (next.has(e.user_id)) next.delete(e.user_id); else next.add(e.user_id);
                    return next;
                  })
                }
                className={cn(
                  "flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-muted/60",
                  on && "bg-primary/10",
                )}
              >
                <Avatar className="h-8 w-8">
                  <AvatarFallback className="bg-primary/10 text-primary">{initials(e.full_name)}</AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{e.full_name || e.employee_code}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {[e.employee_code, e.designation].filter(Boolean).join(" · ")}
                  </p>
                </div>
                {on && <Check className="h-4 w-4 text-primary" />}
              </button>
            );
          })}
          {list.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No employees found.</p>}
        </ScrollArea>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={() => m.mutate()} disabled={picked.size === 0 || m.isPending}>
            Add {picked.size > 0 ? `(${picked.size})` : ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default ChannelInfoSheet;
