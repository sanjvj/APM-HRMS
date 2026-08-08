# Tasks: assignee editing, department focus, notifications, guided assignment

## 1. Assignee can edit their own task

Today only the project creator (or MD) can edit task cells inline; the database already allows an assignee to update their own task rows. Change the UI so edit rights are decided per task:

- Creator/MD keeps full edit rights on every task in the project.
- Assignee gets inline editing on tasks assigned to them for: title, description, status, priority, due date, attachments.
- Assignee cannot change Assignee or Department (those stay read-only for them) — the database rejects reassigning away anyway.

## 2. Department focus in the project view

On the project page and the department tasks table, tasks that belong to the viewer's own business department are shown normally; tasks from other departments are dimmed (reduced opacity, muted text) so the user's own department stands out. The department goal cards on the project page get the same treatment: the viewer's department card is highlighted, the rest are dimmed but still clickable.

Viewer department comes from the employee record's business department. MD/HR (no single department focus) see everything at full opacity.

## 3. Assignment notifications

The app already has a notifications table and bell in the topbar, but it only shows chat messages and nothing writes a notification when a task is assigned.

- Add a database trigger on tasks that creates a notification for the assignee when a task is created with an assignee, or when the assignee changes. The notification carries the task title, the project name, and a link to the project's department tasks page.
- Extend the notification bell to merge these task notifications with chat ones: unread items appear in the same list, count in the badge, clicking opens the linked page and marks it read. Live updates via realtime on the notifications table.

## 4. Guided assign-task form (department first)

In the Assign task dialog:
- Department is the first field and is required.
- The Assignee field stays disabled/hidden until a department is chosen.
- Once chosen, the assignee list only contains employees belonging to that department (active employees). Changing the department clears the selected assignee.
- When opened from a department goals page the department is pre-selected and locked, and the assignee list is already filtered to it.
- If a department has no employees, the picker shows "No employees in this department".

## Technical notes

- `src/pages/projects/detail/permissions.ts`: add a per-task hook (`useTaskEditRights(project, task)`) returning `{ canEdit, canReassign }`; wire it through `TaskTable` and `cells.tsx` instead of the single `canEdit` boolean.
- Dimming: compare `task.department_id` with the current employee's `business_function_id` (from `useCurrentEmployee`).
- Migration: `SECURITY DEFINER` trigger function on `public.tasks` (AFTER INSERT OR UPDATE OF assigned_to) inserting into `public.notifications` (`recipient_user_id` resolved from `employees.user_id`, category `task_assigned`, link to `/project/<id>/<dept-slug>`). No new table; existing RLS on notifications already limits reads to the recipient.
- `NotificationBell.tsx`: add a query for unread rows in `notifications`, merge with chat items, mark `read_at` on open, subscribe to realtime inserts.
- `AssignTaskDialog.tsx`: filter `useEmployees` result by selected `department_id`; reset `assigned_to` on department change.
