# Notification deep links, mobile project menu, hierarchy visibility

## 1. Notification links never 404

Confirmed in the database: one stored notification points at `/projects/<project-id>`, which is not a real route (the project page is `/project/<project-id>`), so clicking it lands on the catch-all 404. Newer task notifications use the correct `/project/<id>/<department-slug>` shape.

Changes:
- Fix the task-assignment database function so it always emits a valid path, and add a task reference (`?task=<task-id>`) so the exact task can be highlighted.
- Backfill existing bad `/projects/<uuid>` links to `/project/<uuid>`.
- Add a small safety net in the notification bell: normalize a legacy `/projects/<uuid>` link before navigating, and fall back to the projects list if a link can't be resolved.
- On the department tasks page, read the `task` query param and scroll to plus briefly highlight that task row/card. If the notification has no department slug, open the project page instead of a broken path.

## 2. Mobile: tap to open Projects / Chat

The "Project Management" sidebar group currently reveals its children on hover only, so it is unreachable on touch devices.

Change: on mobile (existing `useIsMobile` hook), the parent row becomes a button that toggles the sub-list open/closed with a rotating chevron and a smooth expand/collapse; the sub-list contains Projects and Chat. Desktop hover behaviour stays exactly as it is. The group also stays open when one of its children is the active route.

## 3. Hierarchy-based notifications and project visibility

Reporting chain already exists in the data (`reporting_manager_id`, plus a recursive helper used by task policies).

When a task is assigned:
- The assignee gets "You have been assigned a task."
- Every manager above them in the reporting chain (Supervisor -> Manager -> Leader) gets "Your teammate has been assigned a task."
- One notification per person per assignment event; no duplicates, and no notification if the assignee is also the person who assigned it to themself beyond the single direct message.

Project visibility:
- Assignee sees the project.
- Every manager up the chain from the assignee sees the project.
- Visibility only travels upward — peers and subordinates of the assignee gain nothing.
- Existing MD / creator access is unchanged.

## Technical notes

- Migration 1: rewrite `notify_task_assignee()` to walk `employees.reporting_manager_id` upward from the assignee, inserting one row per recipient with the correct title/body, link `'/project/<project_id>/<dept-slug>?task=<task_id>'` (falling back to `/project/<project_id>` when the task has no department). Guard against cycles with a depth cap.
- Migration 2: `UPDATE public.notifications SET link = replace(link,'/projects/','/project/') WHERE link ~ '^/projects/[0-9a-f-]{36}'`.
- Migration 3: new SECURITY DEFINER function `manages_task_assignee_in_project(_project_id uuid)` returning true when any task in the project is assigned to a descendant of the current employee; add `projects_manager_chain_read` SELECT policy using it (keeps the existing anti-recursion pattern used by `has_task_in_project`).
- Frontend: `src/components/layout/AppSidebar.tsx` (mobile tap group), `src/components/layout/NotificationBell.tsx` (link normalization), `src/pages/projects/detail/DepartmentTasksPage.tsx` and `tasks/TaskTable.tsx` (task highlight from `?task=`).
