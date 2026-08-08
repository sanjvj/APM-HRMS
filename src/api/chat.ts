import { supabase } from "./client";
import { toAppError } from "@/lib/errors";

export type ChatChannelType = "DM" | "GROUP" | "COMMUNITY";
export type ChatMemberRole = "ADMIN" | "MEMBER";

export interface ChatMessage {
  id: string;
  channel_id: string;
  sender_user_id: string;
  sender_employee_id: string | null;
  content: string | null;
  created_at: string;
  edited_at: string | null;
  deleted_at: string | null;
  file_url: string | null;
  file_name: string | null;
  file_size: number | null;
  mime_type: string | null;
  reply_to_id: string | null;
  mentions: string[] | null;
}

export interface MessageReaction {
  message_id: string;
  emoji: string;
  user_id: string;
}

export const CHAT_ATTACHMENTS_BUCKET = "chat-attachments";

export interface ChannelSummary {
  channel_id: string;
  type: ChatChannelType;
  name: string | null;
  description: string | null;
  updated_at: string;
  my_last_read: string;
  my_role: ChatMemberRole;
  member_count: number;
  last_message_id: string | null;
  last_message_content: string | null;
  last_message_at: string | null;
  last_sender_user_id: string | null;
  unread_count: number;
  other_full_name: string | null;
  other_employee_code: string | null;
  other_user_id: string | null;
}

export interface ChannelMember {
  user_id: string;
  employee_id: string | null;
  role: ChatMemberRole;
  full_name: string | null;
  employee_code: string | null;
  designation?: string | null;
  joined_at?: string | null;
}

export interface ChannelInfo {
  channel_id: string;
  type: ChatChannelType;
  name: string | null;
  description: string | null;
  created_at: string;
  creator_name: string | null;
  creator_employee_code: string | null;
  member_count: number;
  my_role: ChatMemberRole | null;
}

export interface PeerProfile {
  user_id: string;
  employee_id: string;
  full_name: string | null;
  employee_code: string | null;
  designation: string | null;
  department: string | null;
  location: string | null;
  email: string | null;
  phone: string | null;
  date_of_joining: string | null;
  manager_name: string | null;
}


export interface DirectoryEntry {
  user_id: string;
  employee_id: string;
  full_name: string | null;
  employee_code: string | null;
  designation: string | null;
}

export function displayTitle(c: ChannelSummary): string {
  if (c.type === "DM") return c.other_full_name || c.other_employee_code || "Direct message";
  return c.name || "Untitled channel";
}

export function displaySubtitle(c: ChannelSummary): string {
  if (c.type === "DM") return c.other_employee_code ?? "";
  return `${c.member_count} member${c.member_count === 1 ? "" : "s"}${c.type === "COMMUNITY" ? " · Community" : ""}`;
}

export async function listMyChannels(): Promise<ChannelSummary[]> {
  const { data, error } = await supabase.rpc("chat_list_my_channels");
  if (error) throw toAppError(error, "Couldn't load your chats.");
  return (data ?? []) as ChannelSummary[];
}

export async function listMessages(channelId: string, limit = 200): Promise<ChatMessage[]> {
  const { data, error } = await supabase.rpc("chat_list_messages", { _channel: channelId, _limit: limit });
  if (error) throw toAppError(error, "Couldn't load messages.");
  return (data ?? []) as ChatMessage[];
}

export async function listMembers(channelId: string): Promise<ChannelMember[]> {
  const { data, error } = await supabase.rpc("chat_list_channel_members", { _channel: channelId });
  if (error) throw toAppError(error, "Couldn't load members.");
  return (data ?? []) as ChannelMember[];
}

export async function listDirectory(): Promise<DirectoryEntry[]> {
  const { data, error } = await supabase.rpc("chat_employee_directory");
  if (error) throw toAppError(error, "Couldn't load employees.");
  return (data ?? []) as DirectoryEntry[];
}

export async function sendMessage(input: {
  channelId: string;
  senderUserId: string;
  senderEmployeeId: string | null;
  content: string;
  replyToId?: string | null;
  mentions?: string[] | null;
  attachment?: {
    fileUrl: string;
    fileName: string;
    fileSize: number;
    mimeType: string;
  } | null;
}): Promise<ChatMessage> {
  const trimmed = input.content.trim();
  const payload = {
    channel_id: input.channelId,
    sender_user_id: input.senderUserId,
    sender_employee_id: input.senderEmployeeId,
    content: trimmed.length > 0 ? trimmed : null,
    file_url: input.attachment?.fileUrl ?? null,
    file_name: input.attachment?.fileName ?? null,
    file_size: input.attachment?.fileSize ?? null,
    mime_type: input.attachment?.mimeType ?? null,
    reply_to_id: input.replyToId ?? null,
    mentions: input.mentions && input.mentions.length > 0 ? input.mentions : null,
  };
  const { data, error } = await supabase
    .from("chat_messages")
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .insert(payload as any)
    .select("*")
    .single();
  if (error) throw toAppError(error, "Couldn't send message.");
  return data as ChatMessage;
}

/** Soft-deletes a message for everyone (sender only, enforced by RLS). */
export async function deleteMessage(messageId: string): Promise<void> {
  const { error } = await supabase
    .from("chat_messages")
    .update({
      deleted_at: new Date().toISOString(),
      content: null,
      file_url: null,
      file_name: null,
      file_size: null,
      mime_type: null,
    })
    .eq("id", messageId);
  if (error) throw toAppError(error, "Couldn't delete that message.");
}

/** Forwards a message into other channels. */
export async function forwardMessage(input: {
  message: ChatMessage;
  channelIds: string[];
  senderUserId: string;
  senderEmployeeId: string | null;
}): Promise<void> {
  for (const channelId of input.channelIds) {
    await sendMessage({
      channelId,
      senderUserId: input.senderUserId,
      senderEmployeeId: input.senderEmployeeId,
      content: input.message.content ?? "",
      attachment: input.message.file_url
        ? {
            fileUrl: input.message.file_url,
            fileName: input.message.file_name ?? "file",
            fileSize: input.message.file_size ?? 0,
            mimeType: input.message.mime_type ?? "application/octet-stream",
          }
        : null,
    });
  }
}

export async function listReactions(channelId: string): Promise<MessageReaction[]> {

  const { data, error } = await supabase.rpc("chat_list_reactions", { _channel: channelId });
  if (error) throw toAppError(error, "Couldn't load reactions.");
  return (data ?? []) as MessageReaction[];
}

export async function toggleReaction(messageId: string, emoji: string): Promise<boolean> {
  const { data, error } = await supabase.rpc("chat_toggle_reaction", { _message: messageId, _emoji: emoji });
  if (error) throw toAppError(error, "Couldn't update reaction.");
  return data as boolean;
}

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 120) || "file";
}

export async function uploadChatAttachment(input: {
  channelId: string;
  file: File;
  onProgress?: (pct: number) => void;
}): Promise<{ path: string; size: number; mime: string; name: string }> {
  const { channelId, file, onProgress } = input;
  const ext = file.name.includes(".") ? file.name.split(".").pop() : "";
  const base = sanitizeFileName(file.name.replace(/\.[^.]+$/, ""));
  const path = `${channelId}/${crypto.randomUUID()}-${base}${ext ? "." + ext : ""}`;

  // Use XHR for progress since supabase-js .upload() doesn't emit progress.
  const { data: sess } = await supabase.auth.getSession();
  const token = sess.session?.access_token;
  if (!token) throw new Error("Not authenticated");

  const url = `${(supabase as unknown as { supabaseUrl: string }).supabaseUrl}/storage/v1/object/${CHAT_ATTACHMENTS_BUCKET}/${encodeURI(path)}`;

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.setRequestHeader("x-upsert", "false");
    xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else {
        try {
          const j = JSON.parse(xhr.responseText);
          reject(new Error(j.message || j.error || `Upload failed (${xhr.status})`));
        } catch {
          reject(new Error(`Upload failed (${xhr.status})`));
        }
      }
    };
    xhr.onerror = () => reject(new Error("Network error while uploading"));
    xhr.send(file);
  });

  return { path, size: file.size, mime: file.type || "application/octet-stream", name: file.name };
}

export async function getAttachmentSignedUrl(path: string, ttlSeconds = 60): Promise<string> {
  const { data, error } = await supabase.storage
    .from(CHAT_ATTACHMENTS_BUCKET)
    .createSignedUrl(path, ttlSeconds);
  if (error) throw toAppError(error, "Couldn't load attachment.");
  return data.signedUrl;
}

export async function openDm(otherUserId: string): Promise<string> {
  const { data, error } = await supabase.rpc("get_or_create_dm", { _other_user: otherUserId });
  if (error) throw toAppError(error, "Couldn't open direct message.");
  return data as string;
}

export async function createChannel(input: {
  type: "GROUP" | "COMMUNITY";
  name: string;
  description?: string;
  memberUserIds: string[];
  memberEmployeeMap?: Record<string, string | null>;
  createdByEmployeeId: string | null;
}): Promise<string> {
  const { data: sess } = await supabase.auth.getSession();
  const creatorUserId = sess.session?.user?.id;
  if (!creatorUserId) throw new Error("Not authenticated");

  const channelId = crypto.randomUUID();
  const { error: cErr } = await supabase
    .from("chat_channels")
    .insert({
      id: channelId,
      type: input.type,
      name: input.name,
      description: input.description ?? null,
      created_by: input.createdByEmployeeId,
    });
  if (cErr) throw toAppError(cErr, "Couldn't create channel.");

  // The database trigger adds the creator as ADMIN; this upsert is a safe fallback
  // for older rows/environments while avoiding duplicate-member failures.
  const { error: adminErr } = await supabase.from("chat_members").upsert(
    {
      channel_id: channelId,
      user_id: creatorUserId,
      employee_id: input.createdByEmployeeId,
      role: "ADMIN" as ChatMemberRole,
    },
    { onConflict: "channel_id,user_id", ignoreDuplicates: true },
  );
  if (adminErr) throw toAppError(adminErr, "Channel created, but couldn't add you as admin.");

  const others = input.memberUserIds.filter((uid) => uid !== creatorUserId);
  if (others.length > 0) {
    const rows = others.map((uid) => ({
      channel_id: channelId,
      user_id: uid,
      employee_id: input.memberEmployeeMap?.[uid] ?? null,
      role: "MEMBER" as ChatMemberRole,
    }));
    const { error: mErr } = await supabase.from("chat_members").insert(rows);
    if (mErr) throw toAppError(mErr, "Channel created, but couldn't add members.");
  }
  return channelId;
}

export interface ChannelReceipt {
  user_id: string;
  last_read_at: string;
  delivered_at: string;
}

export async function listReceipts(channelId: string): Promise<ChannelReceipt[]> {
  const { data, error } = await supabase.rpc("chat_list_receipts", { _channel: channelId });
  if (error) throw toAppError(error, "Couldn't load message status.");
  return (data ?? []) as ChannelReceipt[];
}

/** Marks the channel as read (and delivered) for the current user. */
export async function markRead(channelId: string, userId: string): Promise<void> {
  const now = new Date().toISOString();
  await supabase
    .from("chat_members")
    .update({ last_read_at: now, delivered_at: now })
    .eq("channel_id", channelId)
    .eq("user_id", userId);
}

/** Marks messages as delivered (received by this device) without marking them read. */
export async function markDelivered(channelId: string, userId: string): Promise<void> {
  await supabase
    .from("chat_members")
    .update({ delivered_at: new Date().toISOString() })
    .eq("channel_id", channelId)
    .eq("user_id", userId);
}


// ---------------- Group info & member management ----------------

export async function getChannelInfo(channelId: string): Promise<ChannelInfo | null> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any).rpc("chat_channel_info", { _channel: channelId });
  if (error) throw toAppError(error, "Couldn't load group details.");
  const row = Array.isArray(data) ? data[0] : data;
  return (row ?? null) as ChannelInfo | null;
}

export async function setMemberRole(channelId: string, userId: string, role: ChatMemberRole): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase as any).rpc("chat_set_member_role", {
    _channel: channelId,
    _user: userId,
    _role: role,
  });
  if (error) throw toAppError(error, "Couldn't update that member.");
}

export async function removeMember(channelId: string, userId: string): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase as any).rpc("chat_remove_member", { _channel: channelId, _user: userId });
  if (error) throw toAppError(error, "Couldn't remove that member.");
}

export async function addMembers(channelId: string, userIds: string[]): Promise<void> {
  if (userIds.length === 0) return;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase as any).rpc("chat_add_members", { _channel: channelId, _users: userIds });
  if (error) throw toAppError(error, "Couldn't add members.");
}

export async function updateChannel(channelId: string, name: string, description: string | null): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase as any).rpc("chat_update_channel", {
    _channel: channelId,
    _name: name,
    _description: description,
  });
  if (error) throw toAppError(error, "Couldn't update the group.");
}

export async function getPeerProfile(userId: string): Promise<PeerProfile | null> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any).rpc("chat_peer_profile", { _user: userId });
  if (error) throw toAppError(error, "Couldn't load this person's profile.");
  const row = Array.isArray(data) ? data[0] : data;
  return (row ?? null) as PeerProfile | null;
}
