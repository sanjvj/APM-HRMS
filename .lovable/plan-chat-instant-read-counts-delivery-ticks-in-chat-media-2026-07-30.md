# Chat: instant read counts, delivery ticks, in-chat media

## 1. Unread badge clears instantly

Today the badge only clears after a slow refetch: marking a chat as read writes to the database but nothing tells the chat list or the notification bell to refresh, and neither listens for read-state changes.

Changes:
- When a chat is opened (and on each new incoming message while it is open), immediately set that chat's unread count to 0 in the local cache, then write the read marker to the backend and refresh the list.
- Debounce the read marker so rapid message arrivals don't spam the backend.
- Subscribe the chat list and the notification bell to read-state updates so the badge also clears on other devices/tabs in real time.
- Mark read on window focus/tab visibility when a chat is open.

## 2. WhatsApp-style ticks

Add a delivery/read state per message for chats you send:
- Single grey tick — message saved on the server.
- Double grey tick — every other participant's device has received it.
- Double blue tick — every other participant has read it.

Technical approach:
- Add a `delivered_at` column to chat membership rows (alongside the existing `last_read_at`). A recipient's open app stamps `delivered_at` when it receives a message in real time or loads the chat.
- Ticks for a message are computed by comparing the message time against the other members' `delivered_at` / `last_read_at`, so state updates live over the existing realtime channel with no polling.
- Group chats use the "all members" rule (blue only when everyone has read).
- Ticks render inline next to the timestamp, only on your own messages.

## 3. View media inside the chat

Right now only images render inline; videos, audio and documents show as a download row, so files must be opened on the device.

Changes:
- Video attachments: inline player with poster/controls in the bubble, tap to expand into the existing lightbox for full-screen playback.
- Audio attachments: inline audio player.
- PDFs: inline preview in the lightbox viewer (with a download fallback).
- Other formats keep the file-card + download row.
- Signed URLs for media are refreshed before expiry so playback doesn't break mid-view, and the lightbox is extended to handle image / video / pdf.
- Note: `.mov` files play only where the browser supports the codec; unsupported files fall back to the download card with a short "preview not supported" note.

## Files touched

- `src/pages/chat/ChatPage.tsx` — cache updates, tick rendering, attachment/lightbox rework
- `src/api/chat.ts` — read/delivered writers, per-channel receipt fetch
- `src/components/layout/NotificationBell.tsx` — realtime read-state refresh
- One database migration — `delivered_at` column, index, and receipt read function
