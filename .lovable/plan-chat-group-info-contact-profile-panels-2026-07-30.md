# Chat: Group info & contact profile panels

Clicking the chat header opens a WhatsApp-style info panel — group details with admin controls for groups, a contact profile for direct messages.

## Group info panel (GROUP / COMMUNITY)

Opens as a side sheet (full-screen on mobile) when the header name is tapped:

- Group avatar, name, description
- "Created by <name> on <date>" line
- Member count, with the full member list: name, employee code, designation, "Admin" tag, "You" tag
- Admins section listed first, then members (alphabetical)
- Admin-only actions on each member row (three-dot menu): **Make admin**, **Dismiss as admin**, **Remove from group**
- Admin-only: **Add members** (picker reusing the existing employee directory), **Edit group name/description**
- Everyone: **Exit group** (leaves the channel; last admin must promote someone first)
- Non-admins see the same details read-only

## DM profile panel

Tapping the contact name opens a profile sheet showing that person's safe details: avatar initials, full name, employee code, designation, department, reporting manager, work email/phone, and date of joining. No salary, personal documents, or sensitive fields. Includes a "View full profile" link for MD/HR only.

## Technical notes

Database migration:
- `chat_channel_info(_channel)` — SECURITY DEFINER, member-only: name, description, created_at, creator name/code, member count, caller's role.
- Extend `chat_list_channel_members` to also return `joined_at` and `designation`.
- `chat_set_member_role(_channel, _user, _role)` — admin-only; refuses to remove the last admin.
- `chat_remove_member(_channel, _user)` — admin-only, or self (leave).
- `chat_add_members(_channel, _user_ids[])` — admin-only.
- `chat_peer_profile(_user)` — SECURITY DEFINER, returns the limited profile fields above only when the caller shares a channel with that user (keeps the `employees` table locked to MD/HR).
- Tighten the `self or admin update member` RLS policy on `chat_members` so a member can only update their own `last_read_at` / `delivered_at`, not their own `role` (currently self-promotion to ADMIN is possible). Role changes go through the new RPC.
- Grant EXECUTE on all new functions to `authenticated` only.

Frontend:
- New `src/components/chat/ChannelInfoSheet.tsx` (group) and `src/components/chat/PeerProfileSheet.tsx` (DM), driven from the `ChatPage` header, which becomes a button.
- New `chatApi` wrappers for the RPCs; invalidate `chat-members` / `chat-channels` queries after mutations.
