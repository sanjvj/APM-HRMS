# Restrict project visibility to MD, creator, and assignee

Projects currently leak wider than intended: HR sees every project, and Managers/Leaders see any project assigned to anyone in their reporting line.

## New visibility rules

| Who | Sees |
|---|---|
| MD | Every project, regardless of creator |
| HR / Leader / Manager | Only projects they created |
| Anyone assigned to a project | That project (read), even if they didn't create it |

Creation stays limited to MD, HR, Leader and Manager (unchanged). Editing/deleting a project stays with MD and the project's creator; an assignee can update their own project row but cannot delete it.

## Preparing for tasks and goals

Nothing is built for tasks/goals in this change, but the rule "only the assigned person sees the project exists" is enforced at the database level here, so future task and goal records nested inside a project inherit the same boundary rather than needing a second, parallel rule.

## Technical notes

Single migration replacing the four policies on `public.projects`:

- `projects_admin_all` — narrow from `MD, HR` to `MD` only (all commands).
- `projects_creator_all` (new) — replaces `projects_manager_scope`; `created_by = current_employee_id()` for all commands, so HR/Leader/Manager get full control of their own projects and nothing else. Removes the `manages_employee_recursive` downstream visibility.
- `projects_assignee_read` — narrow to `assigned_to = current_employee_id()` (the `created_by` branch is now covered by the creator policy).
- `projects_assignee_update` — unchanged.

No frontend changes are required: the list query already returns whatever RLS allows, and `useCanManageProjects` (MD/HR/Leader/Manager) still governs the New-project button and inline editors. Existing rows keep their `created_by`, so current owners retain access; any project with a null `created_by` will only be visible to MD and its assignee.
