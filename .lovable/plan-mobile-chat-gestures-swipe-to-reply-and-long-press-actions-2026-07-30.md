# Mobile chat gestures: swipe-to-reply and long-press actions

Bring WhatsApp-style touch interactions to the chat message list on mobile.

## What you get

1. **Swipe to reply** — drag any message bubble horizontally (right for others' messages, left for your own). Past a short threshold a reply arrow fades in, a light haptic buzz fires, the bubble snaps back, and that message is loaded into the composer's reply box with the keyboard focused.
2. **Long-press menu** — press and hold a bubble for ~450ms to open a bottom sheet with:
   - **Reply** — same as swipe.
   - **Forward** — opens a chat picker (your existing channel list, searchable, multi-select) and re-sends the message text/attachment to each selected chat.
   - **Copy** — for text messages.
   - **Delete** — only on your own messages; soft-deletes for everyone and the bubble becomes "This message was deleted".
   - Quick emoji reaction row at the top of the sheet.
3. Existing desktop hover actions stay exactly as they are; gestures only activate on touch/coarse pointers.

## Technical notes

- New `src/components/chat/SwipeableMessage.tsx` wrapping each bubble: pointer/touch handlers with a translate transform, threshold ~60px, cancels if vertical movement dominates so list scrolling still works. Long-press timer cancels on move/scroll.
- New `src/components/chat/MessageActionsSheet.tsx` using the existing shadcn `Sheet` (bottom side) + `src/components/chat/ForwardMessageDialog.tsx` reusing `chatApi.listMyChannels`.
- `src/pages/chat/ChatPage.tsx`: hold action state (`actionTarget`), reuse existing `setReplyTarget`, render the two new components, and render deleted messages as an italic placeholder.
- `src/api/chat.ts`: add `deleteMessage(id)` (sets `deleted_at`, clears content/file fields) and `forwardMessage(...)` reusing `sendMessage`.
- Database migration: RLS policy allowing a sender to UPDATE their own row in `chat_messages` for the soft-delete, plus grant check. `chat_list_messages` continues to return the row so peers see the placeholder.
- Gesture gating via the existing `useIsMobile` hook plus a `(pointer: coarse)` check.
