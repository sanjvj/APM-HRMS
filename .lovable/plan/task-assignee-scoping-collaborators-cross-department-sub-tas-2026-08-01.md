# Task assignee scoping + Collaborators (cross-department sub-tasks)

## 1. Assignee picker limited to the task's department

Today the inline "Assignee" picker in the task table lists every employee in the company (as in the screenshot). It will instead list only active employees whose business department matches the task's own department, with the search box filtering inside that list. If the task has no department set, the picker asks to pick a department first. The Assign task dialog already behaves this way and stays as-is.

## 2. Collaborate: pull in people from other departments

A task gets a new **Collaborate** action (row menu on desktop, card action on mobile). It opens a dialog that lists **all** employees across every department, grouped by department, with search.

Choosing a collaborator creates a **collaboration sub-task**: a real task row linked to the parent task, carrying the full task fields (title prefilled from the parent, description, status, priority, start/due date, attachments) but owned by the collaborator and stamped with the collaborator's own department. Because it is a normal task in the same project, it appears:

- on the collaborator's own department page inside that project, and
- nested under the parent task on the parent department's page, shown as an indented "Collaboration" row with the collaborator's name and department.

The collaborator (and their creator/leaders) can edit their sub-task exactly like any other task; the parent task's owner sees its status live. Removing a collaboration deletes the sub-task, restricted to the parent task's creator/MD.

## 3. Notifications

- Collaborator: "You have been asked to collaborate on <task> in <project>".
- Collaborator's reporting chain upward (manager, leader, and above, same walk already used for assignments): "Your teammate <name> has been asked to collaborate on <task>".
- Existing assignment notifications keep firing unchanged for regular tasks; the sub-task's own assignment notification is replaced by the collaboration wording so the person doesn't get two messages.
- All notifications deep-link to the project page with the sub-task highlighted, using the existing link handling in the notification bell.

## Technical notes

- Migration on `public.tasks`: add `parent_task_id uuid references public.tasks(id) on delete cascade` and `is_collaboration boolean not null default false`, plus an index on `parent_task_id`.
- RLS: extend existing task visibility so a user who can see the parent task can also see its collaboration children, and the collaborator (plus their upward chain via `manages_task_assignee_in_project`) can see the parent's project. Keep the existing `SECURITY DEFINER` helpers to avoid the earlier circular-policy problem.
- `notify_task_assignee()` trigger: branch on `is_collaboration` to choose the wording ("asked to collaborate" vs "assigned a task") for both the direct recipient and the reporting-chain recipients; keep the existing 10-level upward walk and link format `/project/<id>?task=<task_id>`.
- `src/api/tasks.ts`: add `parent_task_id` / `is_collaboration` to the `Task` type and `TaskInput`, plus `listCollaborations(parentId)` (or include children in the existing project query and group client-side).
- `src/pages/projects/detail/tasks/cells.tsx` → `TaskAssigneeCell`: filter `useEmployees` by `task.department_id` before the search filter; empty state "No employees in this department".
- New `src/pages/projects/detail/tasks/CollaborateDialog.tsx` reusing the AssignTaskDialog field set, but department-agnostic (all employees, grouped by department) and writing `parent_task_id` + `is_collaboration: true` + the collaborator's `business_function_id` as `department_id`.
- `TaskTable.tsx`: render collaboration children indented under their parent in the desktop table and as nested cards on mobile; add the Collaborate trigger next to the existing delete action, gated by `useTaskRights(...).canEdit`.
