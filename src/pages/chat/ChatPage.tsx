import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  MessageCircle, Plus, Search, Send, Users, User as UserIcon, ArrowLeft,
  Paperclip, X, Download, FileText, FileSpreadsheet, FileAudio, FileArchive,
  FileVideo, File as FileIcon, Loader2, Reply, Smile, CornerUpLeft, Check, CheckCheck,
} from "lucide-react";
import { supabase } from "@/api/client";
import * as chatApi from "@/api/chat";
import type { ChannelSummary, ChatMessage, MessageReaction, ChannelMember } from "@/api/chat";
import { useAuth } from "@/features/auth/useAuth";
import { useCurrentEmployee } from "@/features/auth/useCurrentEmployee";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { useSearchParams } from "@/lib/router-compat";
import { ChannelInfoSheet } from "@/components/chat/ChannelInfoSheet";
import { PeerProfileSheet } from "@/components/chat/PeerProfileSheet";
import { SwipeableMessage } from "@/components/chat/SwipeableMessage";
import { MessageActionsSheet } from "@/components/chat/MessageActionsSheet";
import { MessageActionsMenu } from "@/components/chat/MessageActionsMenu";
import { ForwardMessageDialog } from "@/components/chat/ForwardMessageDialog";
import TaskDialog from "@/pages/tasks/components/TaskDialog";
import { useIsMobile } from "@/hooks/use-mobile";



const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024; // 25 MB

function formatBytes(n: number | null | undefined): string {
  if (!n || n <= 0) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

type MediaKind = "image" | "video" | "audio" | "pdf" | "file";

function mediaKind(mime: string | null | undefined, name?: string | null): MediaKind {
  const m = (mime || "").toLowerCase();
  const ext = (name || "").toLowerCase().split(".").pop() ?? "";
  if (m.startsWith("image/") || ["jpg", "jpeg", "png", "gif", "webp", "avif", "bmp"].includes(ext)) return "image";
  if (m.startsWith("video/") || ["mp4", "mov", "webm", "m4v", "ogv", "3gp"].includes(ext)) return "video";
  if (m.startsWith("audio/") || ["mp3", "wav", "m4a", "aac", "ogg", "opus"].includes(ext)) return "audio";
  if (m === "application/pdf" || ext === "pdf") return "pdf";
  return "file";
}

function iconForMime(mime: string | null | undefined) {
  const m = (mime || "").toLowerCase();
  if (m.startsWith("audio/")) return FileAudio;
  if (m.startsWith("video/")) return FileVideo;
  if (m === "application/pdf") return FileText;
  if (m.includes("spreadsheet") || m === "text/csv" || m.includes("excel")) return FileSpreadsheet;
  if (m.includes("zip") || m.includes("rar") || m.includes("7z") || m.includes("tar")) return FileArchive;
  if (m.startsWith("text/") || m.includes("word") || m.includes("document")) return FileText;
  return FileIcon;
}


function initials(name: string | null | undefined): string {
  if (!name) return "?";
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() ?? "")
    .join("");
}

function formatWhen(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const daysAgo = Math.floor((now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24));
  if (daysAgo < 7) return d.toLocaleDateString([], { weekday: "short" });
  return d.toLocaleDateString([], { day: "2-digit", month: "short" });
}

function dayLabel(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(); yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString([], { weekday: "long", day: "2-digit", month: "short" });
}

export default function ChatPage() {
  const { user } = useAuth();
  const empQ = useCurrentEmployee();
  const qc = useQueryClient();
  const [searchParams] = useSearchParams();
  const requestedChannel = searchParams.get("c");
  const [activeId, setActiveId] = useState<string | null>(requestedChannel);
  const [tab, setTab] = useState<"all" | "unread" | "groups">("all");
  const [search, setSearch] = useState("");
  const [newChatOpen, setNewChatOpen] = useState<false | "dm" | "group" | "community">(false);

  useEffect(() => {
    if (requestedChannel) setActiveId(requestedChannel);
  }, [requestedChannel]);


  const channelsQ = useQuery({
    queryKey: ["chat-channels"],
    queryFn: chatApi.listMyChannels,
    enabled: !!user,
    refetchOnWindowFocus: false,
  });

  // Realtime: any new message → refresh sidebar; if in active channel, refresh messages
  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel("chat-global")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "chat_messages" },
        (payload) => {
          const msg = payload.new as ChatMessage;
          qc.invalidateQueries({ queryKey: ["chat-channels"] });
          qc.setQueryData<ChatMessage[]>(["chat-messages", msg.channel_id], (prev) => {
            if (!prev) return prev;
            if (prev.some((m) => m.id === msg.id)) return prev;
            return [...prev, msg];
          });
          // Delivery receipt: this device received the message.
          if (msg.sender_user_id !== user.id) {
            chatApi.markDelivered(msg.channel_id, user.id).catch(() => {});
          }
        },
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "chat_members" },
        () => qc.invalidateQueries({ queryKey: ["chat-channels"] }),
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "chat_members" },
        (payload) => {
          const row = payload.new as { channel_id?: string };
          qc.invalidateQueries({ queryKey: ["chat-channels"] });
          if (row?.channel_id) {
            qc.invalidateQueries({ queryKey: ["chat-receipts", row.channel_id] });
          }
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "message_reactions" },
        () => qc.invalidateQueries({ queryKey: ["chat-reactions"] }),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, qc]);


  const channels = channelsQ.data ?? [];
  const filtered = useMemo(() => {
    let list = channels;
    if (tab === "unread") list = list.filter((c) => c.unread_count > 0);
    if (tab === "groups") list = list.filter((c) => c.type !== "DM");
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter((c) => chatApi.displayTitle(c).toLowerCase().includes(q));
    }
    return list;
  }, [channels, tab, search]);

  const active = channels.find((c) => c.channel_id === activeId) ?? null;

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-background">
      <div className="grid h-full min-h-0 w-full grid-cols-1 md:grid-cols-[340px_1fr]">
        {/* Sidebar */}
        <aside
          className={cn(
            "flex h-full flex-col border-r border-border bg-card",
            active && "hidden md:flex",
          )}
        >
          <div className="flex items-center justify-between gap-2 border-b border-border p-3">
            <div className="flex items-center gap-2 font-semibold">
              <MessageCircle className="h-5 w-5 text-primary" />
              Chats
            </div>
            <NewChatMenu onPick={setNewChatOpen} />
          </div>
          <div className="border-b border-border p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search chats"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8"
              />
            </div>
            <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)} className="mt-3">
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="all">All</TabsTrigger>
                <TabsTrigger value="unread">Unread</TabsTrigger>
                <TabsTrigger value="groups">Groups</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
          <ScrollArea className="flex-1">
            {channelsQ.isLoading && (
              <p className="p-6 text-center text-sm text-muted-foreground">Loading…</p>
            )}
            {!channelsQ.isLoading && filtered.length === 0 && (
              <div className="p-6 text-center text-sm text-muted-foreground">
                {channels.length === 0 ? "No conversations yet. Start one from the + menu." : "No matches."}
              </div>
            )}
            <ul>
              {filtered.map((c) => (
                <li key={c.channel_id}>
                  <button
                    onClick={() => setActiveId(c.channel_id)}
                    className={cn(
                      "flex w-full items-start gap-3 border-b border-border/60 px-3 py-3 text-left transition hover:bg-muted/50",
                      activeId === c.channel_id && "bg-muted",
                    )}
                  >
                    <Avatar className="h-10 w-10">
                      <AvatarFallback className={c.type === "DM" ? "bg-primary/10 text-primary" : "bg-accent/20 text-accent-foreground"}>
                        {c.type === "DM" ? initials(c.other_full_name) : initials(c.name)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate font-medium">{chatApi.displayTitle(c)}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {formatWhen(c.last_message_at ?? c.updated_at)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm text-muted-foreground">
                          {c.last_message_content ?? chatApi.displaySubtitle(c)}
                        </p>
                        {c.unread_count > 0 && (
                          <Badge className="h-5 min-w-[1.25rem] rounded-full bg-primary px-1.5 text-[10px] text-primary-foreground">
                            {c.unread_count}
                          </Badge>
                        )}
                      </div>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          </ScrollArea>
        </aside>

        {/* Chat window */}
        <section className={cn("flex h-full min-h-0 min-w-0 flex-col overflow-hidden bg-muted/30", !active && "hidden md:flex")}>
          {active ? (
            <ChatWindow
              key={active.channel_id}
              channel={active}
              currentUserId={user!.id}
              currentEmployeeId={empQ.data?.id ?? null}
              onBack={() => setActiveId(null)}
            />
          ) : (
            <EmptyState />
          )}
        </section>
      </div>

      <NewChatDialog
        mode={newChatOpen || null}
        onClose={() => setNewChatOpen(false)}
        onCreated={(channelId) => {
          setNewChatOpen(false);
          setActiveId(channelId);
          qc.invalidateQueries({ queryKey: ["chat-channels"] });
        }}
        currentEmployeeId={empQ.data?.id ?? null}
      />
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
      <div className="rounded-full bg-primary/10 p-6">
        <MessageCircle className="h-10 w-10 text-primary" />
      </div>
      <h2 className="text-lg font-semibold">Select a conversation</h2>
      <p className="max-w-sm text-sm text-muted-foreground">
        Pick a chat from the left to start messaging your teammates. Real-time updates powered by your APM workspace.
      </p>
    </div>
  );
}

function NewChatMenu({ onPick }: { onPick: (m: "dm" | "group" | "community") => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <Button size="icon" variant="ghost" onClick={() => setOpen((v) => !v)} aria-label="New chat">
        <Plus className="h-5 w-5" />
      </Button>
      {open && (
        <div
          className="absolute right-0 top-full z-10 mt-1 w-48 overflow-hidden rounded-md border border-border bg-popover shadow-md"
          onMouseLeave={() => setOpen(false)}
        >
          {(
            [
              { key: "dm", label: "Direct message", icon: UserIcon },
              { key: "group", label: "New group", icon: Users },
              { key: "community", label: "New community", icon: Users },
            ] as const
          ).map((it) => (
            <button
              key={it.key}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted"
              onClick={() => {
                setOpen(false);
                onPick(it.key);
              }}
            >
              <it.icon className="h-4 w-4" />
              {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function ChatWindow({
  channel,
  currentUserId,
  currentEmployeeId,
  onBack,
}: {
  channel: ChannelSummary;
  currentUserId: string;
  currentEmployeeId: string | null;
  onBack: () => void;
}) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState("");
  const [infoOpen, setInfoOpen] = useState(false);

  const scrollerRef = useRef<HTMLDivElement>(null);

  const messagesQ = useQuery({
    queryKey: ["chat-messages", channel.channel_id],
    queryFn: () => chatApi.listMessages(channel.channel_id),
    refetchOnWindowFocus: false,
  });

  const membersQ = useQuery({
    queryKey: ["chat-members", channel.channel_id],
    queryFn: () => chatApi.listMembers(channel.channel_id),
    refetchOnWindowFocus: false,
  });

  const messages = messagesQ.data ?? [];

  // Auto scroll to bottom on channel open, and when a new message arrives
  // if the user is already near the bottom (don't yank them away from history).
  const lastLenRef = useRef(0);
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const prevLen = lastLenRef.current;
    const nextLen = messages.length;
    lastLenRef.current = nextLen;
    if (prevLen === 0) {
      // initial load for this channel
      requestAnimationFrame(() => { el.scrollTop = el.scrollHeight; });
      return;
    }
    if (nextLen > prevLen) {
      const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 160;
      if (nearBottom) {
        requestAnimationFrame(() => { el.scrollTop = el.scrollHeight; });
      }
    }
  }, [messages.length, channel.channel_id]);


  // Read receipts for the other members (drives the delivery ticks)
  const receiptsQ = useQuery({
    queryKey: ["chat-receipts", channel.channel_id],
    queryFn: () => chatApi.listReceipts(channel.channel_id),
    refetchOnWindowFocus: false,
  });
  const otherReceipts = useMemo(
    () => (receiptsQ.data ?? []).filter((r) => r.user_id !== currentUserId),
    [receiptsQ.data, currentUserId],
  );

  // Mark read whenever we view / receive — clear the badge instantly in cache,
  // then persist (debounced) so the server catches up without a refresh.
  const markTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!currentUserId) return;
    qc.setQueryData<ChannelSummary[]>(["chat-channels"], (prev) =>
      prev?.map((c) =>
        c.channel_id === channel.channel_id && c.unread_count > 0 ? { ...c, unread_count: 0 } : c,
      ),
    );
    if (markTimer.current) clearTimeout(markTimer.current);
    markTimer.current = setTimeout(() => {
      chatApi.markRead(channel.channel_id, currentUserId).catch(() => {});
    }, 250);
    return () => {
      if (markTimer.current) clearTimeout(markTimer.current);
    };
  }, [channel.channel_id, currentUserId, messages.length, qc]);


  const [uploading, setUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [lightbox, setLightbox] = useState<{ url: string; name: string; kind: MediaKind } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Reply target + mention state
  const [replyTarget, setReplyTarget] = useState<ChatMessage | null>(null);
  const [mentionUserIds, setMentionUserIds] = useState<Set<string>>(new Set());
  const [mentionOpen, setMentionOpen] = useState(false);
  const [mentionQuery, setMentionQuery] = useState("");
  const [highlightId, setHighlightId] = useState<string | null>(null);

  // Mobile gestures: long-press action sheet + forward picker
  const isMobile = useIsMobile();
  const [coarsePointer, setCoarsePointer] = useState(false);
  useEffect(() => {
    setCoarsePointer(window.matchMedia("(pointer: coarse)").matches);
  }, []);
  const gesturesEnabled = isMobile || coarsePointer;
  const [actionTarget, setActionTarget] = useState<ChatMessage | null>(null);
  const [forwardTarget, setForwardTarget] = useState<ChatMessage | null>(null);
  const [taskTarget, setTaskTarget] = useState<ChatMessage | null>(null);


  const deleteM = useMutation({
    mutationFn: (id: string) => chatApi.deleteMessage(id),
    onSuccess: (_v, id) => {
      qc.setQueryData<ChatMessage[]>(["chat-messages", channel.channel_id], (prev) =>
        (prev ?? []).filter((m) => m.id !== id),
      );
      qc.invalidateQueries({ queryKey: ["chat-channels"] });
      toast.success("Message deleted");
    },
    onError: (err: Error) => toast.error(err.message),
  });



  // Reactions
  const reactionsQ = useQuery({
    queryKey: ["chat-reactions", channel.channel_id],
    queryFn: () => chatApi.listReactions(channel.channel_id),
    refetchOnWindowFocus: false,
  });
  const reactionsByMessage = useMemo(() => {
    const map = new Map<string, MessageReaction[]>();
    (reactionsQ.data ?? []).forEach((r) => {
      const arr = map.get(r.message_id) ?? [];
      arr.push(r);
      map.set(r.message_id, arr);
    });
    return map;
  }, [reactionsQ.data]);

  const toggleReactionM = useMutation({
    mutationFn: (args: { messageId: string; emoji: string }) =>
      chatApi.toggleReaction(args.messageId, args.emoji),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["chat-reactions", channel.channel_id] }),
    onError: (err: Error) => toast.error(err.message),
  });

  const sendM = useMutation({
    mutationFn: (args: {
      content: string;
      attachment?: Parameters<typeof chatApi.sendMessage>[0]["attachment"];
      replyToId?: string | null;
      mentions?: string[] | null;
    }) =>
      chatApi.sendMessage({
        channelId: channel.channel_id,
        senderUserId: currentUserId,
        senderEmployeeId: currentEmployeeId,
        content: args.content,
        attachment: args.attachment ?? null,
        replyToId: args.replyToId ?? null,
        mentions: args.mentions ?? null,
      }),
    onSuccess: (msg) => {
      qc.setQueryData<ChatMessage[]>(["chat-messages", channel.channel_id], (prev) => {
        const list = prev ?? [];
        if (list.some((m) => m.id === msg.id)) return list;
        return [...list, msg];
      });
      qc.invalidateQueries({ queryKey: ["chat-channels"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const memberNameByUser = useMemo(() => {
    const map = new Map<string, string>();
    (membersQ.data ?? []).forEach((m) => map.set(m.user_id, m.full_name || m.employee_code || "Unknown"));
    return map;
  }, [membersQ.data]);

  const messageById = useMemo(() => {
    const map = new Map<string, ChatMessage>();
    messages.forEach((m) => map.set(m.id, m));
    return map;
  }, [messages]);

  const filteredMentions = useMemo(() => {
    const q = mentionQuery.toLowerCase().trim();
    const members = (membersQ.data ?? []).filter((m) => m.user_id !== currentUserId);
    if (!q) return members.slice(0, 8);
    return members
      .filter((m) => `${m.full_name ?? ""} ${m.employee_code ?? ""}`.toLowerCase().includes(q))
      .slice(0, 8);
  }, [mentionQuery, membersQ.data, currentUserId]);

  // Extract UIDs still referenced in draft as @Name
  const collectMentions = useCallback((text: string): string[] => {
    if (mentionUserIds.size === 0) return [];
    const active: string[] = [];
    for (const uid of mentionUserIds) {
      const name = memberNameByUser.get(uid);
      if (!name) continue;
      const first = name.split(/\s+/)[0];
      if (text.includes("@" + first) || text.includes("@" + name)) active.push(uid);
    }
    return active;
  }, [mentionUserIds, memberNameByUser]);

  const clearComposer = useCallback(() => {
    setDraft("");
    setReplyTarget(null);
    setMentionUserIds(new Set());
    setMentionOpen(false);
  }, []);

  const handleSend = useCallback(() => {
    const text = draft.trim();
    if (!text || sendM.isPending || uploading) return;
    const mentions = collectMentions(text);
    const replyId = replyTarget?.id ?? null;
    clearComposer();
    sendM.mutate({ content: text, replyToId: replyId, mentions });
  }, [draft, sendM, uploading, collectMentions, replyTarget, clearComposer]);

  const handleFilePicked = useCallback(async (file: File) => {
    if (file.size > MAX_ATTACHMENT_BYTES) {
      toast.error(`File too large. Max ${formatBytes(MAX_ATTACHMENT_BYTES)}.`);
      return;
    }
    setPendingFile(file);
    setUploading(true);
    setUploadPct(0);
    try {
      const res = await chatApi.uploadChatAttachment({
        channelId: channel.channel_id,
        file,
        onProgress: setUploadPct,
      });
      const text = draft.trim();
      const mentions = collectMentions(text);
      const replyId = replyTarget?.id ?? null;
      clearComposer();
      await sendM.mutateAsync({
        content: text,
        attachment: { fileUrl: res.path, fileName: res.name, fileSize: res.size, mimeType: res.mime },
        replyToId: replyId,
        mentions,
      });
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setUploading(false);
      setPendingFile(null);
      setUploadPct(0);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }, [channel.channel_id, draft, sendM, collectMentions, replyTarget, clearComposer]);

  const scrollToMessage = useCallback((id: string) => {
    const el = document.getElementById(`msg-${id}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      setHighlightId(id);
      window.setTimeout(() => setHighlightId((cur) => (cur === id ? null : cur)), 1400);
    }
  }, []);

  const handleDraftChange = useCallback((value: string, caret: number) => {
    setDraft(value);
    // Detect @token being typed at caret
    const upto = value.slice(0, caret);
    const match = /(^|\s)@([\p{L}\d._-]{0,30})$/u.exec(upto);
    if (match) {
      setMentionOpen(true);
      setMentionQuery(match[2]);
    } else {
      setMentionOpen(false);
      setMentionQuery("");
    }
  }, []);

  const insertMention = useCallback((member: ChannelMember) => {
    const ta = textareaRef.current;
    if (!ta) return;
    const caret = ta.selectionStart ?? draft.length;
    const before = draft.slice(0, caret);
    const after = draft.slice(caret);
    const replaced = before.replace(/(^|\s)@([\p{L}\d._-]{0,30})$/u, (_full, lead: string) => {
      const first = (member.full_name || member.employee_code || "user").split(/\s+/)[0];
      return `${lead}@${first} `;
    });
    const next = replaced + after;
    setDraft(next);
    setMentionUserIds((prev) => new Set(prev).add(member.user_id));
    setMentionOpen(false);
    setMentionQuery("");
    // restore caret at end of inserted mention
    requestAnimationFrame(() => {
      const pos = replaced.length;
      ta.focus();
      ta.setSelectionRange(pos, pos);
    });
  }, [draft]);


  // Group messages by day
  const grouped = useMemo(() => {
    const days: { day: string; items: ChatMessage[] }[] = [];
    for (const m of messages) {
      const label = dayLabel(m.created_at);
      const last = days[days.length - 1];
      if (last && last.day === label) last.items.push(m);
      else days.push({ day: label, items: [m] });
    }
    return days;
  }, [messages]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Header */}
      <header className="flex shrink-0 items-center gap-3 border-b border-border bg-card px-3 py-2.5">
        <Button variant="ghost" size="icon" className="md:hidden" onClick={onBack} aria-label="Back">
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <button
          type="button"
          onClick={() => setInfoOpen(true)}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-1 py-1 text-left transition-colors hover:bg-muted/60"
          aria-label={channel.type === "DM" ? "View contact info" : "View group info"}
        >
          <Avatar className="h-9 w-9">
            <AvatarFallback className={channel.type === "DM" ? "bg-primary/10 text-primary" : "bg-accent/20 text-accent-foreground"}>
              {channel.type === "DM" ? initials(channel.other_full_name) : initials(channel.name)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <div className="truncate font-medium">{chatApi.displayTitle(channel)}</div>
            <div className="truncate text-xs text-muted-foreground">
              {channel.type === "DM"
                ? channel.other_employee_code ?? "Direct message"
                : `${channel.member_count} members${channel.type === "COMMUNITY" ? " · Community" : ""}`}
            </div>
          </div>
        </button>
      </header>

      {channel.type === "DM" ? (
        <PeerProfileSheet
          open={infoOpen}
          onOpenChange={setInfoOpen}
          userId={channel.other_user_id}
          fallbackName={channel.other_full_name}
        />
      ) : (
        <ChannelInfoSheet
          open={infoOpen}
          onOpenChange={setInfoOpen}
          channelId={channel.channel_id}
          currentUserId={currentUserId}
          onLeft={onBack}
        />
      )}


      {/* Messages */}
      <div ref={scrollerRef} className="min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-6">
        {messagesQ.isLoading && <p className="text-center text-sm text-muted-foreground">Loading…</p>}
        {!messagesQ.isLoading && messages.length === 0 && (
          <p className="mt-16 text-center text-sm text-muted-foreground">Say hello 👋</p>
        )}
        <AnimatePresence initial={false}>
          {grouped.map((g) => (
            <div key={g.day}>
              <div className="my-4 flex justify-center">
                <span className="rounded-full bg-card px-3 py-1 text-[11px] font-medium text-muted-foreground shadow-xs">
                  {g.day}
                </span>
              </div>
              {g.items.map((m, i) => {
                const mine = m.sender_user_id === currentUserId;
                const prev = g.items[i - 1];
                const showAuthor = channel.type !== "DM" && !mine && (!prev || prev.sender_user_id !== m.sender_user_id);
                const reply = m.reply_to_id ? messageById.get(m.reply_to_id) : null;
                const groupedR = groupReactions(reactionsByMessage.get(m.id) ?? [], currentUserId);
                const iAmMentioned = Array.isArray(m.mentions) && m.mentions.includes(currentUserId);
                return (
                  <motion.div
                    id={`msg-${m.id}`}
                    key={m.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.15 }}
                    className={cn(
                      "group relative mb-1.5 flex scroll-mt-24",
                      mine ? "justify-end" : "justify-start",
                      highlightId === m.id && "animate-pulse",
                    )}
                  >
                    <SwipeableMessage
                      mine={mine}
                      enabled={gesturesEnabled}
                      onReply={() => { setReplyTarget(m); textareaRef.current?.focus(); }}
                      onLongPress={() => setActionTarget(m)}
                      className="max-w-[78%] sm:max-w-[65%]"
                    >
                    <div className="relative">

                      <div
                        className={cn(
                          "rounded-2xl px-3 py-2 text-sm shadow-xs",
                          mine ? "rounded-br-sm bg-primary text-primary-foreground" : "rounded-bl-sm bg-card text-card-foreground",
                          iAmMentioned && !mine && "ring-2 ring-accent/60",
                        )}
                      >
                        {showAuthor && (
                          <div className="mb-0.5 text-[11px] font-semibold text-primary">
                            {memberNameByUser.get(m.sender_user_id) ?? "Member"}
                          </div>
                        )}
                        {reply && (
                          <button
                            type="button"
                            onClick={() => scrollToMessage(reply.id)}
                            className={cn(
                              "mb-1.5 block w-full rounded-md border-l-2 px-2 py-1 text-left text-[11px]",
                              mine
                                ? "border-primary-foreground/60 bg-primary-foreground/10 text-primary-foreground/90 hover:bg-primary-foreground/15"
                                : "border-primary/60 bg-muted text-muted-foreground hover:bg-muted/70",
                            )}
                          >
                            <div className={cn("font-semibold", mine ? "text-primary-foreground" : "text-primary")}>
                              {memberNameByUser.get(reply.sender_user_id) ?? "Member"}
                            </div>
                            <div className="line-clamp-2 opacity-90">
                              {reply.content ?? (reply.file_name ? `📎 ${reply.file_name}` : "Attachment")}
                            </div>
                          </button>
                        )}
                        {m.file_url && (
                          <AttachmentBlock
                            message={m}
                            mine={mine}
                            onImageOpen={(url, name, kind) => setLightbox({ url, name, kind })}
                          />
                        )}
                        {m.content && (
                          <div className={cn("whitespace-pre-wrap break-words", m.file_url && "mt-1.5")}>
                            {renderContentWithMentions(m.content, m.mentions, memberNameByUser, currentUserId, mine)}
                          </div>
                        )}
                        <div className={cn("mt-0.5 flex items-center justify-end gap-1 text-[10px]", mine ? "text-primary-foreground/70" : "text-muted-foreground")}>
                          <span>{new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                          {mine && <MessageTicks createdAt={m.created_at} receipts={otherReceipts} />}
                        </div>

                      </div>

                      {groupedR.length > 0 && (
                        <div className={cn("mt-1 flex flex-wrap gap-1", mine ? "justify-end" : "justify-start")}>
                          {groupedR.map((r) => (
                            <button
                              type="button"
                              key={r.emoji}
                              onClick={() => toggleReactionM.mutate({ messageId: m.id, emoji: r.emoji })}
                              className={cn(
                                "flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition",
                                r.mine
                                  ? "border-primary bg-primary/10 text-primary"
                                  : "border-border bg-card hover:bg-muted",
                              )}
                            >
                              <span>{r.emoji}</span>
                              <span className="tabular-nums">{r.count}</span>
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Hover action row */}
                      <div
                        className={cn(
                          "absolute top-0 flex -translate-y-1/2 items-center gap-0.5 rounded-full border border-border bg-popover px-1 py-0.5 opacity-0 shadow-md transition group-hover:opacity-100 group-focus-within:opacity-100",
                          mine ? "right-2" : "left-2",
                        )}
                      >
                        <EmojiPickerButton onPick={(e) => toggleReactionM.mutate({ messageId: m.id, emoji: e })} />
                        <button
                          type="button"
                          className="rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                          onClick={() => { setReplyTarget(m); textareaRef.current?.focus(); }}
                          aria-label="Reply"
                          title="Reply"
                        >
                          <Reply className="h-3.5 w-3.5" />
                        </button>
                        <MessageActionsMenu
                          message={m}
                          mine={mine}
                          onReply={() => { setReplyTarget(m); textareaRef.current?.focus(); }}
                          onForward={() => setForwardTarget(m)}
                          onAddTask={() => setTaskTarget(m)}
                          onDelete={() => deleteM.mutate(m.id)}
                        />
                      </div>

                    </div>
                    </SwipeableMessage>

                  </motion.div>
                );
              })}
            </div>
          ))}
        </AnimatePresence>
      </div>

      <MessageActionsSheet
        message={actionTarget}
        mine={actionTarget?.sender_user_id === currentUserId}
        onOpenChange={(v) => { if (!v) setActionTarget(null); }}
        onReply={() => {
          if (actionTarget) setReplyTarget(actionTarget);
          setActionTarget(null);
          textareaRef.current?.focus();
        }}
        onForward={() => {
          setForwardTarget(actionTarget);
          setActionTarget(null);
        }}
        onAddTask={() => {
          setTaskTarget(actionTarget);
          setActionTarget(null);
        }}
        onDelete={() => {
          if (actionTarget) deleteM.mutate(actionTarget.id);
          setActionTarget(null);
        }}
        onReact={(emoji) => {
          if (actionTarget) toggleReactionM.mutate({ messageId: actionTarget.id, emoji });
        }}
      />

      <ForwardMessageDialog
        message={forwardTarget}
        currentUserId={currentUserId}
        currentEmployeeId={currentEmployeeId}
        excludeChannelId={channel.channel_id}
        onOpenChange={(v) => { if (!v) setForwardTarget(null); }}
      />

      <TaskDialog
        open={!!taskTarget}
        onOpenChange={(v) => { if (!v) setTaskTarget(null); }}
        initialTitle={taskFromMessage(taskTarget, memberNameByUser).title}
        initialDescription={taskFromMessage(taskTarget, memberNameByUser).description}
      />




      {/* Composer */}
      <div className="shrink-0 border-t border-border bg-card p-3 pb-safe">
        {pendingFile && (
          <div className="mb-2 flex items-center gap-3 rounded-md border border-border bg-muted/40 px-3 py-2 text-sm">
            {uploading ? <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" /> : <Paperclip className="h-4 w-4 shrink-0 text-primary" />}
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium">{pendingFile.name}</div>
              <div className="text-xs text-muted-foreground">
                {formatBytes(pendingFile.size)}{uploading ? ` · ${uploadPct}%` : ""}
              </div>
              {uploading && (
                <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-border">
                  <div className="h-full bg-primary transition-all" style={{ width: `${uploadPct}%` }} />
                </div>
              )}
            </div>
            {!uploading && (
              <Button type="button" variant="ghost" size="icon" onClick={() => setPendingFile(null)} aria-label="Cancel">
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>
        )}
        {replyTarget && (
          <div className="mb-2 flex items-start gap-2 rounded-md border-l-2 border-primary bg-muted/40 px-3 py-2 text-sm">
            <CornerUpLeft className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-semibold text-primary">
                Replying to {memberNameByUser.get(replyTarget.sender_user_id) ?? "Member"}
              </div>
              <div className="truncate text-xs text-muted-foreground">
                {replyTarget.content ?? (replyTarget.file_name ? `📎 ${replyTarget.file_name}` : "Attachment")}
              </div>
            </div>
            <Button type="button" variant="ghost" size="icon" className="h-6 w-6" onClick={() => setReplyTarget(null)} aria-label="Cancel reply">
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
        )}
        <form
          className="relative flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFilePicked(f);
            }}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            aria-label="Attach file"
          >
            <Paperclip className="h-5 w-5" />
          </Button>
          <div className="relative flex-1">
            {mentionOpen && filteredMentions.length > 0 && (
              <div className="absolute bottom-full left-0 right-0 z-10 mb-1 max-h-56 overflow-auto rounded-md border border-border bg-popover shadow-lg">
                {filteredMentions.map((m) => (
                  <button
                    key={m.user_id}
                    type="button"
                    onMouseDown={(e) => { e.preventDefault(); insertMention(m); }}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted"
                  >
                    <Avatar className="h-6 w-6">
                      <AvatarFallback className="bg-primary/10 text-primary text-[10px]">{initials(m.full_name)}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{m.full_name || "Member"}</div>
                      <div className="truncate text-xs text-muted-foreground">{m.employee_code}</div>
                    </div>
                  </button>
                ))}
              </div>
            )}
            <textarea
              ref={textareaRef}
              value={draft}
              onChange={(e) => handleDraftChange(e.target.value, e.target.selectionStart ?? e.target.value.length)}
              onKeyDown={(e) => {
                if (mentionOpen && (e.key === "Escape")) { setMentionOpen(false); return; }
                if (e.key === "Enter" && !e.shiftKey && !mentionOpen) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              rows={1}
              placeholder={uploading ? "Uploading attachment…" : "Type a message (use @ to mention)"}
              className="max-h-40 min-h-[40px] w-full resize-none rounded-md border border-input bg-background px-3 py-2 text-sm outline-hidden ring-offset-background placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
          <Button type="submit" size="icon" disabled={!draft.trim() || sendM.isPending || uploading} aria-label="Send">
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </div>

      <Dialog open={!!lightbox} onOpenChange={(v) => { if (!v) setLightbox(null); }}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle className="truncate">{lightbox?.name}</DialogTitle>
          </DialogHeader>
          {lightbox?.kind === "video" && (
            // eslint-disable-next-line jsx-a11y/media-has-caption
            <video src={lightbox.url} controls autoPlay playsInline className="max-h-[75vh] w-full rounded-md bg-black" />
          )}
          {lightbox?.kind === "pdf" && (
            <iframe src={lightbox.url} title={lightbox.name} className="h-[75vh] w-full rounded-md border border-border" />
          )}
          {lightbox && lightbox.kind !== "video" && lightbox.kind !== "pdf" && (
            <img src={lightbox.url} alt={lightbox.name} className="max-h-[75vh] w-full rounded-md object-contain" />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** WhatsApp-style ticks: sent (single), delivered (double grey), read (double blue). */
function MessageTicks({
  createdAt,
  receipts,
}: {
  createdAt: string;
  receipts: chatApi.ChannelReceipt[];
}) {
  const t = new Date(createdAt).getTime();
  const ts = (v: string | null) => {
    const n = v ? new Date(v).getTime() : NaN;
    return Number.isNaN(n) ? -Infinity : n;
  };
  const readByAll = receipts.length > 0 && receipts.every((r) => ts(r.last_read_at) >= t);
  const deliveredToAll = receipts.length > 0 && receipts.every((r) => Math.max(ts(r.delivered_at), ts(r.last_read_at)) >= t);

  const label = readByAll ? "Read" : deliveredToAll ? "Delivered" : "Sent";
  return (
    <span
      aria-label={label}
      title={label}
      className={cn("inline-flex items-center", readByAll ? "text-sky-300" : "opacity-80")}
    >
      {readByAll || deliveredToAll ? <CheckCheck className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />}
    </span>
  );
}

function AttachmentBlock({
  message,
  mine,
  onImageOpen,
}: {
  message: ChatMessage;
  mine: boolean;
  onImageOpen: (url: string, name: string, kind: MediaKind) => void;
}) {
  const path = message.file_url!;
  const kind = mediaKind(message.mime_type, message.file_name);
  const urlQ = useQuery({
    queryKey: ["chat-attachment-url", path],
    queryFn: () => chatApi.getAttachmentSignedUrl(path, 300),
    staleTime: 4 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  async function handleDownload() {
    try {
      const url = urlQ.data ?? (await chatApi.getAttachmentSignedUrl(path, 60));
      const a = document.createElement("a");
      a.href = url;
      a.download = message.file_name ?? "download";
      a.rel = "noopener";
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  const loading = (
    <div className="flex h-40 w-60 items-center justify-center rounded-lg bg-muted">
      <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
    </div>
  );

  if (kind === "image") {
    return (
      <button
        type="button"
        onClick={() => urlQ.data && onImageOpen(urlQ.data, message.file_name ?? "image", "image")}
        className="block overflow-hidden rounded-lg"
      >
        {urlQ.data ? (
          <img
            src={urlQ.data}
            alt={message.file_name ?? "image"}
            className="h-auto max-h-60 w-60 rounded-lg object-cover"
            loading="lazy"
          />
        ) : loading}
      </button>
    );
  }

  if (kind === "video") {
    return (
      <div className="w-60 max-w-full space-y-1 sm:w-72">
        {urlQ.data ? (
          <VideoAttachment
            url={urlQ.data}
            name={message.file_name ?? "video"}
            mime={message.mime_type}
            onExpand={() => onImageOpen(urlQ.data!, message.file_name ?? "video", "video")}
            onDownload={handleDownload}
          />
        ) : loading}
      </div>
    );
  }

  if (kind === "audio") {
    return (
      <div className="w-60 max-w-full sm:w-72">
        {urlQ.data ? (
          // eslint-disable-next-line jsx-a11y/media-has-caption
          <audio src={urlQ.data} controls className="w-full" />
        ) : (
          <div className="flex h-12 items-center justify-center rounded-lg bg-muted">
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          </div>
        )}
        <div className={cn("mt-1 truncate text-[11px]", mine ? "text-primary-foreground/70" : "text-muted-foreground")}>
          {message.file_name}
        </div>
      </div>
    );
  }

  if (kind === "pdf") {
    return (
      <div className="w-60 max-w-full overflow-hidden rounded-lg border border-border bg-background sm:w-72">
        <button
          type="button"
          onClick={() => urlQ.data && onImageOpen(urlQ.data, message.file_name ?? "document", "pdf")}
          className="relative block h-36 w-full overflow-hidden bg-muted"
          aria-label={`Preview ${message.file_name ?? "document"}`}
        >
          {urlQ.data ? (
            <>
              <iframe
                src={`${urlQ.data}#toolbar=0&navpanes=0&scrollbar=0&view=FitH`}
                title={message.file_name ?? "document"}
                className="pointer-events-none h-[300%] w-full origin-top scale-[0.99] border-0 bg-white"
                tabIndex={-1}
              />
              <span className="absolute inset-0" />
            </>
          ) : (
            <span className="flex h-full items-center justify-center">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </span>
          )}
        </button>
        <div className="flex items-center gap-2 border-t border-border px-2.5 py-2">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-destructive/10 text-destructive">
            <FileText className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium text-foreground">{message.file_name ?? "Document"}</div>
            <div className="text-[11px] text-muted-foreground">
              PDF{message.file_size ? ` · ${formatBytes(message.file_size)}` : ""}
            </div>
          </div>
          <Button type="button" size="icon" variant="ghost" className="h-8 w-8 shrink-0" onClick={handleDownload} aria-label="Download">
            <Download className="h-4 w-4" />
          </Button>
        </div>
      </div>
    );
  }

  const Icon = iconForMime(message.mime_type);
  return (
    <div
      className={cn(
        "flex items-center gap-3 rounded-lg border px-3 py-2",
        mine ? "border-primary-foreground/20 bg-primary-foreground/10" : "border-border bg-background",
      )}
    >
      <div className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-md", mine ? "bg-primary-foreground/20" : "bg-primary/10 text-primary")}>
        <Icon className="h-5 w-5" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">{message.file_name ?? "Attachment"}</div>
        <div className={cn("text-xs", mine ? "text-primary-foreground/70" : "text-muted-foreground")}>
          {formatBytes(message.file_size)}
        </div>
      </div>
      <Button
        type="button"
        size="icon"
        variant={mine ? "secondary" : "ghost"}
        className="h-8 w-8 shrink-0"
        onClick={handleDownload}
        aria-label="Download"
      >
        <Download className="h-4 w-4" />
      </Button>
    </div>
  );
}

/** Inline player with a graceful fallback for codecs the browser can't decode (e.g. some .mov files). */
function VideoAttachment({
  url,
  name,
  mime,
  onExpand,
  onDownload,
}: {
  url: string;
  name: string;
  mime: string | null;
  onExpand: () => void;
  onDownload: () => void;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className="flex items-center gap-3 rounded-lg border border-border bg-background px-3 py-2">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
          <FileVideo className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">{name}</div>
          <div className="text-xs text-muted-foreground">This browser can't play this video format</div>
        </div>
        <Button type="button" size="icon" variant="ghost" className="h-8 w-8 shrink-0" onClick={onDownload} aria-label="Download">
          <Download className="h-4 w-4" />
        </Button>
      </div>
    );
  }
  return (
    <>
      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
      <video
        src={url}
        controls
        playsInline
        preload="metadata"
        onError={() => setFailed(true)}
        className="max-h-64 w-full rounded-lg bg-black"
      >
        <source src={url} type={mime || "video/mp4"} />
      </video>
      <button type="button" onClick={onExpand} className="text-[11px] underline opacity-80">
        Open full screen
      </button>
    </>
  );
}



function NewChatDialog({
  mode,
  onClose,
  onCreated,
  currentEmployeeId,
}: {
  mode: "dm" | "group" | "community" | null;
  onClose: () => void;
  onCreated: (channelId: string) => void;
  currentEmployeeId: string | null;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const dirQ = useQuery({
    queryKey: ["chat-directory"],
    queryFn: chatApi.listDirectory,
    enabled: !!mode,
  });

  useEffect(() => {
    if (!mode) {
      setName(""); setDescription(""); setSelected(new Set()); setQ("");
    }
  }, [mode]);

  const dir = dirQ.data ?? [];
  const filtered = dir.filter((e) =>
    !q.trim() ? true : `${e.full_name ?? ""} ${e.employee_code ?? ""}`.toLowerCase().includes(q.toLowerCase()),
  );

  async function submit() {
    if (!mode) return;
    setSubmitting(true);
    try {
      if (mode === "dm") {
        const userId = Array.from(selected)[0];
        if (!userId) { toast.error("Pick someone to message"); return; }
        const channelId = await chatApi.openDm(userId);
        toast.success("Direct message opened");
        onCreated(channelId);
      } else {
        if (!name.trim()) { toast.error("Give the channel a name"); return; }
        if (selected.size === 0) { toast.error("Add at least one member"); return; }
        const empMap: Record<string, string | null> = {};
        dir.forEach((d) => { empMap[d.user_id] = d.employee_id; });
        const channelId = await chatApi.createChannel({
          type: mode === "group" ? "GROUP" : "COMMUNITY",
          name: name.trim(),
          description: description.trim() || undefined,
          memberUserIds: Array.from(selected),
          memberEmployeeMap: empMap,
          createdByEmployeeId: currentEmployeeId,
        });
        toast.success(mode === "group" ? "Group created" : "Community created");
        onCreated(channelId);
      }

    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  const title =
    mode === "dm" ? "Start direct message" : mode === "group" ? "Create group" : "Create community";

  return (
    <Dialog open={!!mode} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          {mode !== "dm" && (
            <>
              <Input placeholder="Channel name" value={name} onChange={(e) => setName(e.target.value)} />
              <Input placeholder="Description (optional)" value={description} onChange={(e) => setDescription(e.target.value)} />
            </>
          )}
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search employees" value={q} onChange={(e) => setQ(e.target.value)} className="pl-8" />
          </div>
          <ScrollArea className="h-64 rounded-md border border-border">
            <ul>
              {dirQ.isLoading && <li className="p-4 text-sm text-muted-foreground">Loading employees…</li>}
              {!dirQ.isLoading && filtered.length === 0 && (
                <li className="p-4 text-sm text-muted-foreground">No employees found.</li>
              )}
              {filtered.map((e) => {
                const checked = selected.has(e.user_id);
                return (
                  <li key={e.user_id}>
                    <label className="flex cursor-pointer items-center gap-3 border-b border-border/60 px-3 py-2 hover:bg-muted/50">
                      <input
                        type={mode === "dm" ? "radio" : "checkbox"}
                        name="chat-select"
                        checked={checked}
                        onChange={() => {
                          setSelected((prev) => {
                            const next = new Set(mode === "dm" ? [] : prev);
                            if (checked) next.delete(e.user_id);
                            else next.add(e.user_id);
                            return next;
                          });
                        }}
                      />
                      <Avatar className="h-8 w-8">
                        <AvatarFallback className="bg-primary/10 text-primary text-xs">{initials(e.full_name)}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium">{e.full_name || "Unnamed"}</div>
                        <div className="truncate text-xs text-muted-foreground">
                          {e.employee_code}
                          {e.designation ? ` · ${e.designation}` : ""}
                        </div>
                      </div>
                    </label>
                  </li>
                );
              })}
            </ul>
          </ScrollArea>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} disabled={submitting || selected.size === 0 || (mode !== "dm" && !name.trim())}>
            {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {mode === "dm" ? "Start chat" : "Create"}
          </Button>

        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------- Reactions & mentions helpers ----------

function taskFromMessage(
  m: ChatMessage | null,
  names: Map<string, string>,
): { title: string; description: string } {
  if (!m) return { title: "", description: "" };
  const text = (m.content ?? "").trim();
  const firstLine = text.split("\n")[0]?.trim() ?? "";
  const title = (firstLine || m.file_name || "Chat message").slice(0, 120);
  const who = names.get(m.sender_user_id) ?? "a teammate";
  const when = new Date(m.created_at).toLocaleString();
  const parts = [text || (m.file_name ? `Attachment: ${m.file_name}` : ""), `— from chat message by ${who} on ${when}`];
  return { title, description: parts.filter(Boolean).join("\n\n").slice(0, 2000) };
}

const QUICK_EMOJIS = ["👍", "❤️", "😂", "🎉", "🙏", "🔥"];


function groupReactions(
  rows: MessageReaction[],
  meUserId: string,
): Array<{ emoji: string; count: number; mine: boolean }> {
  const map = new Map<string, { count: number; mine: boolean }>();
  for (const r of rows) {
    const cur = map.get(r.emoji) ?? { count: 0, mine: false };
    cur.count += 1;
    if (r.user_id === meUserId) cur.mine = true;
    map.set(r.emoji, cur);
  }
  return Array.from(map.entries()).map(([emoji, v]) => ({ emoji, ...v }));
}

function renderContentWithMentions(
  content: string,
  mentions: string[] | null,
  memberNameByUser: Map<string, string>,
  meUserId: string,
  mine: boolean,
): React.ReactNode {
  if (!mentions || mentions.length === 0) return content;
  // Build set of first-name and full-name tokens keyed to userId
  const tokens: Array<{ name: string; uid: string }> = [];
  for (const uid of mentions) {
    const full = memberNameByUser.get(uid);
    if (!full) continue;
    tokens.push({ name: full, uid });
    const first = full.split(/\s+/)[0];
    if (first && first !== full) tokens.push({ name: first, uid });
  }
  if (tokens.length === 0) return content;
  // Sort by length desc for greedy longest-match
  tokens.sort((a, b) => b.name.length - a.name.length);
  const pattern = new RegExp(
    `@(${tokens.map((t) => t.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`,
    "g",
  );
  const out: React.ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  let key = 0;
  while ((m = pattern.exec(content))) {
    if (m.index > last) out.push(content.slice(last, m.index));
    const tok = tokens.find((t) => t.name === m![1]);
    const isMe = tok?.uid === meUserId;
    out.push(
      <span
        key={key++}
        className={cn(
          "rounded-sm px-1 font-medium",
          isMe
            ? "bg-accent/40 text-accent-foreground"
            : mine
              ? "bg-primary-foreground/20 text-primary-foreground"
              : "bg-primary/10 text-primary",
        )}
      >
        @{m[1]}
      </span>,
    );
    last = m.index + m[0].length;
  }
  if (last < content.length) out.push(content.slice(last));
  return out;
}

function EmojiPickerButton({ onPick }: { onPick: (emoji: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
        aria-label="Add reaction"
        title="Add reaction"
      >
        <Smile className="h-3.5 w-3.5" />
      </button>
      {open && (
        <div
          className="absolute bottom-full right-0 z-20 mb-1 flex gap-1 rounded-full border border-border bg-popover px-2 py-1 shadow-lg"
          onMouseLeave={() => setOpen(false)}
        >
          {QUICK_EMOJIS.map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => { onPick(e); setOpen(false); }}
              className="text-lg leading-none hover:scale-125 transition"
            >
              {e}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

