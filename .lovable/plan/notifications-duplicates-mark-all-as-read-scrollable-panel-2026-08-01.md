# Notifications: duplicates, mark all as read, scrollable panel

## 1. Duplicate notifications (confirmed cause)

The tasks table has two identical triggers calling the same notification function:
`tasks_notify_assignee` and `trg_notify_task_assignee`. Every assignment/collaboration
therefore inserts two identical rows — which is exactly what the screenshot shows.

Fix:
- Drop the duplicate trigger, keeping one.
- Clean up existing duplicate notification rows (same user, title, body, link created within the same second — keep the earliest).

## 2. Mark all as read

- Add a "Mark all read" action in the notification panel header, shown only when there are unread items.
- It marks all unread app notifications as read and marks all chat channels as read, so the badge drops to 0 immediately (optimistic update, then refetch).

## 3. Scrollable and mobile responsive panel

- The list currently uses a scroll area with only a max-height, so long lists can overflow instead of scrolling. Give the list a real bounded height (about 60% of viewport height, capped) so it always scrolls internally.
- Make the panel width fit narrow screens, keep the header (title, unread count, mark-all-read) fixed while the list scrolls, and stop long titles/bodies from clipping by wrapping to two lines instead of a hard truncate.
- Larger tap targets for each row on touch devices.

## Technical notes

- Migration: `DROP TRIGGER IF EXISTS tasks_notify_assignee ON public.tasks;` plus a de-dup `DELETE` using `row_number()` over (user_id, title, body, link, date_trunc('second', created_at)).
- `src/api/notifications.ts`: add `markAllRead()` (update `read_at` where `read_at is null`).
- `src/components/layout/NotificationBell.tsx`: header button wired to `markAllRead` + existing chat `markChannelRead` for unread channels; responsive popover sizing and scroll container fix.
