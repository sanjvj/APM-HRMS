# Project detail page, tasks, and department goals

## What you get

1. Clicking a project opens its Goals page first: 7 department cards with the count of tasks assigned in each.
2. Clicking a department card opens that department's task page inside the project — tasks can be created there too, with the department already fixed (no department field asked).
3. The Goals page also has an "Assign task" button, which does ask for the department.
4. Task table matches your reference: Task Name, Status, Priority, Department, Assignee, Created Date, Due Date, Task Duration, Files & Media — no Project column, no Send to Slack column.
5. Everything edits inline, Notion-style, exactly like the projects section — no edit button.
6. The assignee gets a notification and gains access to the project and the task.

## Department list

The 7 departments used across tasks and goals:
IT, Management, Sales, Marketing, Operations, Accounts and Finance, Human Resources.

Current business departments in the system are Finance, Human Resources, Management, Marketing, Operations, Sales, plus a leftover "test". So: add IT, rename Finance to "Accounts and Finance", and remove the "test" entry.

## Project → Goals page (landing)

Route: `/projects/:projectId` (opened from Table, Board, Gallery, Active, Timeline, Calendar views).

Contents:
- Compact project header: name, status, priority, dates, URL — all inline-editable (reuses the existing project inline cells).
- Grid of 7 department goal cards. Each card shows: department name, total task count, and a small breakdown (to-do / in progress / complete / overdue) plus a progress bar from completed vs total.
- "Assign task" button (project creator and MD) — opens the task dialog with a Department field.
- Clicking a card navigates to `/projects/:projectId/:departmentSlug`.

## Department task page

Route: `/projects/:projectId/:departmentSlug`.

- Back link to the project's Goals page, department name as heading.
- Task table filtered to that department, with an "Assign task" button that creates directly into this department (no Department field in the form; the column still shows in the table).

## Task form / inline editing

Task dialog fields:
- Task name (required)
- Department (only on the Goals-page button; hidden on the department page)
- Assignee (employee picker, required — gets notified and gains access)
- Status: To-do, Scheduled, In Progress, On Hold, In Review, Re-Work, Dropped, Completed (grouped To-do / In progress / Complete, like the reference)
- Priority: Low, Medium, High, Critical
- Due date (calendar)
- Description
- Files & media (attachments)

In the table, Task name / Status / Priority / Department / Assignee / Due date all edit inline with the same popover pattern as projects. Task Duration is computed ("No due date set", or an "Overdue Xd HH:MM" chip when past due).


## Counts stay live

Department counts on the Goals page are derived from the project's tasks, so creating a task or changing its department/status updates the card counts immediately.

## Notifications and access

- On task assignment (and reassignment), a notification is created for the assignee: "You were assigned a task in <project>", linking to that department's task page.
- The assignee can read the parent project even if they are not the project's assignee, so the link works. This extends the current rule (MD sees all, creator sees own, project assignee sees own) with: task assignee sees the project the task belongs to.

## Technical notes

- Migration: add `department_id` (FK business_functions) and `attachments` to `tasks`; widen the task status check constraint to the 8 statuses; seed IT, rename Finance, drop "test"; add a trigger that inserts a notification row on assignment; add a `projects` SELECT policy allowing employees who have a task in that project; add a `tasks` SELECT policy for project creator/MD.
- New files: `src/pages/projects/detail/ProjectGoalsPage.tsx`, `detail/DepartmentTasksPage.tsx`, `components/tasks/TaskTable.tsx`, `components/tasks/TaskDialog.tsx`, inline task cells, plus routes `projects.$projectId.tsx` and `projects.$projectId.$dept.tsx` under `src/routes/_app/_gate/`.
- `src/api/tasks.ts` gains department, attachments, and per-project queries; `src/features/tasks/hooks.ts` gains optimistic inline updates like `useUpdateProject`.

- Storage bucket for task attachments with policies scoped to project participants.
