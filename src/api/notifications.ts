import { supabase } from "@/api/client";
import { toAppError } from "@/lib/errors";

export type AppNotificationRow = {
  id: string;
  category: string;
  title: string;
  body: string | null;
  link: string | null;
  created_at: string;
  read_at: string | null;
};

export const notificationsApi = {
  async listUnread(): Promise<AppNotificationRow[]> {
    const { data, error } = await supabase
      .from("notifications")
      .select("id,category,title,body,link,created_at,read_at")
      .is("read_at", null)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw toAppError(error);
    return (data ?? []) as AppNotificationRow[];
  },

  async markRead(id: string): Promise<void> {
    const { error } = await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", id);
    if (error) throw toAppError(error);
  },

  async markAllRead(): Promise<void> {
    const { error } = await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .is("read_at", null);
    if (error) throw toAppError(error);
  },
};

