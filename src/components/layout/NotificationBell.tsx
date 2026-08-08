import { useEffect, useMemo } from "react";
import { Bell, ClipboardList, MessageCircle } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@/lib/router-compat";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { supabase } from "@/api/client";
import * as chatApi from "@/api/chat";
import { notificationsApi } from "@/api/notifications";
import { useAuth } from "@/features/auth/useAuth";
import { cn } from "@/lib/utils";

/**
 * Generic notification item — future sources (leaves, roster, helpdesk…)
 * can push items of the same shape into `items` below.
 */
export interface AppNotification {
  id: string;
  source: "chat" | "app";
  title: string;
  body: string;
  at: string | null;
  count: number;
  onOpen: () => void;
}

function timeAgo(iso: string | null): string {
  if (!iso) return "";
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  return `${Math.floor(hrs / 24)}d`;
}

const UUID = "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}";

/** Repairs legacy/invalid deep links so a notification never lands on a 404. */
export function normalizeNotificationLink(link: string | null): string {
  if (!link) return "/";
  // Legacy "/projects/<uuid>" — the detail route is singular "/project/<uuid>".
  const legacy = new RegExp(`^/projects/(${UUID})(.*)$`).exec(link);
  if (legacy) return `/project/${legacy[1]}${legacy[2] ?? ""}`;
  return link;
}


export function NotificationBell() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const channelsQ = useQuery({
    queryKey: ["chat-channels"],
    queryFn: chatApi.listMyChannels,
    enabled: !!user,
    refetchOnWindowFocus: true,
  });

  const appQ = useQuery({
    queryKey: ["app-notifications"],
    queryFn: notificationsApi.listUnread,
    enabled: !!user,
    refetchOnWindowFocus: true,
  });

  useEffect(() => {
    if (!user) return;
    const ch = supabase
      .channel("notif-bell-app")
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications" }, () =>
        qc.invalidateQueries({ queryKey: ["app-notifications"] }),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [user, qc]);

  // Realtime: refresh unread counts on any new message / membership change
  useEffect(() => {
    if (!user) return;
    const ch = supabase
      .channel("notif-bell")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_messages" }, () =>
        qc.invalidateQueries({ queryKey: ["chat-channels"] }),
      )
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_members" }, () =>
        qc.invalidateQueries({ queryKey: ["chat-channels"] }),
      )
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "chat_members" }, () =>
        qc.invalidateQueries({ queryKey: ["chat-channels"] }),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [user, qc]);

  const items: AppNotification[] = useMemo(() => {
    const channels = channelsQ.data ?? [];
    const chatItems = channels
      .filter((c) => c.unread_count > 0)
      .sort((a, b) => (b.last_message_at ?? "").localeCompare(a.last_message_at ?? ""))
      .map((c) => ({
        id: `chat:${c.channel_id}`,
        source: "chat" as const,
        title: chatApi.displayTitle(c),
        body: c.last_message_content || "New message",
        at: c.last_message_at,
        count: c.unread_count,
        onOpen: () => navigate(`/chat?c=${c.channel_id}`),
      }));

    const appItems = (appQ.data ?? []).map((n) => ({
      id: `app:${n.id}`,
      source: "app" as const,
      title: n.title,
      body: n.body ?? "",
      at: n.created_at,
      count: 1,
      onOpen: () => {
        void notificationsApi.markRead(n.id).then(() => {
          qc.invalidateQueries({ queryKey: ["app-notifications"] });
        });
        navigate(normalizeNotificationLink(n.link));
      },
    }));

    return [...appItems, ...chatItems].sort((a, b) =>
      (b.at ?? "").localeCompare(a.at ?? ""),
    );
  }, [channelsQ.data, appQ.data, navigate, qc]);

  const total = items.reduce((n, i) => n + i.count, 0);

  const markAllRead = async () => {
    const unreadChannels = (channelsQ.data ?? []).filter((c) => c.unread_count > 0);
    try {
      await notificationsApi.markAllRead();
      if (user) {
        await Promise.all(
          unreadChannels.map((c) => chatApi.markRead(c.channel_id, user.id).catch(() => undefined)),
        );
      }
    } finally {
      qc.invalidateQueries({ queryKey: ["app-notifications"] });
      qc.invalidateQueries({ queryKey: ["chat-channels"] });
    }
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={total > 0 ? `${total} unread notifications` : "Notifications"}
          className="tap-target relative inline-flex h-9 w-9 items-center justify-center rounded-md border border-line-2 bg-raise text-ink-2 transition hover:border-[hsl(var(--cta)/0.5)] hover:text-[hsl(var(--cta))]"
        >
          <Bell className="h-4 w-4" />
          {total > 0 && (
            <span className="absolute -right-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-none text-primary-foreground">
              {total > 99 ? "99+" : total}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        collisionPadding={8}
        className="flex max-h-[min(70vh,28rem)] w-[min(22rem,calc(100vw-1.5rem))] flex-col overflow-hidden p-0"
      >
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-2 gap-y-1 border-b border-border px-3 py-2">
          <span className="text-sm font-semibold">Notifications</span>
          <div className="flex items-center gap-2">
            {total > 0 && <span className="text-xs text-muted-foreground">{total} unread</span>}
            {total > 0 && (
              <button
                type="button"
                onClick={() => void markAllRead()}
                className="tap-target rounded-md px-2 py-1 text-xs font-medium text-primary transition hover:bg-primary/10"
              >
                Mark all read
              </button>
            )}
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {items.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-muted-foreground">You're all caught up.</p>
          ) : (
            <ul className="divide-y divide-border">
              {items.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={n.onOpen}
                    className={cn(
                      "flex w-full items-start gap-3 px-3 py-3 text-left transition hover:bg-muted/60 active:bg-muted",
                    )}
                  >
                    <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                      {n.source === "chat" ? (
                        <MessageCircle className="h-4 w-4" />
                      ) : (
                        <ClipboardList className="h-4 w-4" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-start justify-between gap-2">
                        <span className="line-clamp-2 text-sm font-medium">{n.title}</span>
                        <span className="shrink-0 text-[11px] text-muted-foreground">{timeAgo(n.at)}</span>
                      </span>
                      <span className="mt-0.5 line-clamp-2 block text-xs text-muted-foreground">{n.body}</span>
                    </span>
                    <span className="mt-1 inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-semibold text-primary-foreground">
                      {n.count}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

