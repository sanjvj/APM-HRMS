# Department cards: lock dimmed ones, unlock collaborations

## What changes

On the project detail page, the department goal cards currently dim every department except your own, but all of them are still clickable. Two fixes:

1. **Dimmed departments become read-only.** A dimmed card still shows its name and counts (total / completed / in progress / overdue) but is no longer clickable, keyboard-focusable, or hover-highlighted. The cursor stays default and a tooltip explains it belongs to another department.
2. **Collaboration departments are no longer dimmed.** If a task in another department is a collaboration item assigned to you — or to anyone reporting under you — that department card stays fully visible and clickable, exactly like your own department.

Managers/leaders keep upward visibility: a collaboration assigned to a subordinate unlocks that department for their reporting chain too. MD and HR are unaffected — they already see every department at full opacity.

## Technical notes

- New security-definer RPC `public.my_team_employee_ids()` returning the signed-in employee's id plus every descendant through `employees.reporting_manager_id` (recursive CTE, capped depth), granted to `authenticated`. This avoids needing broad read access on `employees` for ICs. Wrapped by a small hook in `src/features/employees/hooks.ts`.
- `useMyDepartmentId()` in `src/pages/projects/detail/permissions.ts` stays as-is. A new `useAccessibleDepartmentIds(tasks)` helper returns `null` for MD/HR (all open), otherwise a `Set` of: my `business_function_id` + `department_id` of every task where `is_collaboration` is true and `assigned_to` is in my team id set.
- `ProjectGoalsPage.tsx`: `dimmed = accessible !== null && !accessible.has(d.id)`. When dimmed, drop `role="button"`, `tabIndex`, `onClick`, `onKeyDown`, and the hover/cursor classes; render with `opacity-40 cursor-not-allowed` and a `title` attribute.
- `src/routes/_app/_gate/project.$projectId.$dept.tsx` / `DepartmentTasksPage.tsx`: guard direct URL access — if the department is not in the accessible set, show the read-only "not your department" message instead of the task table (deep links from notifications still work because those departments will be accessible).
