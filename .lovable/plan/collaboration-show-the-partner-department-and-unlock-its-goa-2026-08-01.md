# Collaboration: show the partner department and unlock its goal window

## 1. Say which department the collaboration is with

Today a collaboration row just reads "Collaboration: Testing 1" with no hint of where it came from. Each collaboration row will carry a small department chip next to its name:

- On your own department page, an incoming collaboration shows the **requesting** department (the parent task's department) — e.g. "with Accounts".
- Under a parent task, the nested collaboration row shows the **helping** department (the sub-task's own department).

The chip uses the same subtle department styling already used elsewhere, and works in both the desktop table and the mobile cards.

## 2. Open the partner department's goal window

Right now a collaboration only unlocks the department the sub-task itself belongs to — which is your own department, so nothing new opens. If Accounts asks you to collaborate, the Accounts goal card stays dimmed and locked even though the work is yours.

Change: when a collaboration is assigned to you — or to anyone in your reporting tree — both departments become accessible:

- the collaboration sub-task's own department, and
- the **parent task's department** (Accounts in the example).

So the item shows up in both places: on your own department page as an incoming collaboration, and on the requesting department's page nested under its parent task. Your managers/leaders upward get the same unlock through the existing reporting-tree lookup. MD/HR are unaffected — every department is already open for them.

## Technical notes

- `src/pages/projects/detail/permissions.ts` → `useAccessibleDepartmentIds(tasks)`: build a `Map<taskId, Task>` from the passed task list; for each collaboration whose `assigned_to` is in the team id set, add both `t.department_id` and the parent's `department_id` (looked up via `t.parent_task_id`).
- `ProjectGoalsPage.tsx` and `DepartmentTasksPage.tsx` already consume that hook and pass the full project task list, so the unlock and the direct-URL guard both follow automatically. No RLS change needed — parent tasks are already readable to collaborators via `manages_task_assignee_in_project` / `can_see_task`.
- `TaskTable.tsx`: resolve the label department per row — for a `child` row use `task.department_id`, for a non-child collaboration row use the parent's `department_id` (parent found in the same `collaborations`/`tasks` pool, falling back to the task's own department). Render `with {name}` as a muted `Badge` beside the title in the desktop row and in the mobile card header, using `useBusinessFunctions()` for the id → name map.
