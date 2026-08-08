import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Search, Loader2 } from "lucide-react";
import { toast } from "sonner";
import * as chatApi from "@/api/chat";
import type { ChatMessage } from "@/api/chat";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";

interface Props {
  message: ChatMessage | null;
  currentUserId: string;
  currentEmployeeId: string | null;
  excludeChannelId?: string;
  onOpenChange: (open: boolean) => void;
}

export function ForwardMessageDialog({
  message,
  currentUserId,
  currentEmployeeId,
  excludeChannelId,
  onOpenChange,
}: Props) {
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const open = !!message;

  const channelsQ = useQuery({
    queryKey: ["chat-channels"],
    queryFn: chatApi.listMyChannels,
    enabled: open,
  });

  const channels = useMemo(() => {
    const term = q.toLowerCase().trim();
    return (channelsQ.data ?? [])
      .filter((c) => c.channel_id !== excludeChannelId)
      .filter((c) => !term || chatApi.displayTitle(c).toLowerCase().includes(term));
  }, [channelsQ.data, q, excludeChannelId]);

  const forwardM = useMutation({
    mutationFn: async () => {
      if (!message) return;
      await chatApi.forwardMessage({
        message,
        channelIds: [...selected],
        senderUserId: currentUserId,
        senderEmployeeId: currentEmployeeId,
      });
    },
    onSuccess: () => {
      toast.success(`Forwarded to ${selected.size} chat${selected.size === 1 ? "" : "s"}`);
      setSelected(new Set());
      setQ("");
      onOpenChange(false);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) {
          setSelected(new Set());
          setQ("");
        }
        onOpenChange(v);
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Forward to…</DialogTitle>
        </DialogHeader>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search chats" className="pl-9" />
        </div>
        <ScrollArea className="h-72 pr-2">
          <div className="space-y-1">
            {channels.length === 0 && (
              <p className="py-8 text-center text-sm text-muted-foreground">No chats found.</p>
            )}
            {channels.map((c) => {
              const checked = selected.has(c.channel_id);
              return (
                <label
                  key={c.channel_id}
                  className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 hover:bg-muted"
                >
                  <Checkbox
                    checked={checked}
                    onCheckedChange={(v) =>
                      setSelected((prev) => {
                        const next = new Set(prev);
                        if (v) next.add(c.channel_id);
                        else next.delete(c.channel_id);
                        return next;
                      })
                    }
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{chatApi.displayTitle(c)}</div>
                    <div className="truncate text-xs text-muted-foreground">{chatApi.displaySubtitle(c)}</div>
                  </div>
                </label>
              );
            })}
          </div>
        </ScrollArea>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={selected.size === 0 || forwardM.isPending} onClick={() => forwardM.mutate()}>
            {forwardM.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Forward
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
