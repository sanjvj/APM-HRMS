# Chat message menu: 3-dot actions + "Add as Task"

## What you get

1. **Three-dot button on desktop** — the hover row on each message bubble keeps the emoji and reply icons and gains a "..." button. Clicking it opens a dropdown with:
   - Reply
   - Forward
   - Copy (text messages)
   - Add this as Task
   - Delete (own messages only)
2. **Same actions on mobile** — the existing long-press bottom sheet gains **Add this as Task** alongside Reply, Forward, Copy, Delete and the quick reactions.
3. **Add this as Task** opens the existing task dialog pre-filled from the message: title = first line of the message text (trimmed, or the file name for attachments), description = full message text plus who sent it and when. The user can edit everything, pick assignee/priority/due date as usual, and save. Nothing is created silently.

## Technical notes

- New `src/components/chat/MessageActionsMenu.tsx`: shadcn `DropdownMenu` triggered by a `MoreHorizontal` icon button, rendered inside the existing hover action row in `ChatPage.tsx` (desktop/fine-pointer only, same visibility rules as today's row).
- `src/components/chat/MessageActionsSheet.tsx`: add a `ListTodo` item "Add this as Task" wired to a new `onAddTask` prop.
- `src/pages/chat/ChatPage.tsx`: add `taskTarget` state; both menu and sheet set it. Render the existing `src/pages/tasks/components/TaskDialog.tsx` with prefilled defaults; on success show a toast with a link to Tasks.
- If `TaskDialog` doesn't accept initial values, add optional `defaultValues`/`initialTitle` props without changing its current behaviour when unset.
- Reuses `useCreateTask` from `src/features/tasks/hooks.ts`; no database or API changes.
