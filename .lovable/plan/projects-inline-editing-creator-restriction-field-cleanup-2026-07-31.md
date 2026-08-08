# Projects: inline editing, creator restriction, field cleanup

## 1. Only MD, HR, Leader, Manager can create projects

- The "New project" button in the Projects header renders only for those four roles (via `useHasRole(["MD","HR","LEADER","MANAGER"])`).
- Supervisors and ICs still see all views, search, filters and can read every project.
- Note: this is a UI-level restriction. Row-level database rules for project creation are not part of this change; say the word if you also want the backend locked to those roles.

## 2. Remove the edit button, edit inline (Notion style)

The pencil button and the edit dialog disappear from the table, gallery and board. Instead each cell becomes directly editable in place for users allowed to edit:

- Status: click the status pill, pick from a grouped dropdown (To-do / In Progress / Complete), saves instantly.
- Priority: click the priority pill, pick from the list, saves instantly.
- Start date / Due date: click the date, a calendar popover opens, pick a day (or clear), saves instantly.
- URL: click the cell, type inline, saves on blur or Enter; shows as a link when set.
- Project name and description remain editable inline as text.

Each change writes immediately and shows a small toast on failure only, so editing feels instant.

## 3. Remove Department and Completion

- Drop the Department column/pill and the Completion progress bar from the table, gallery cards, board cards, timeline and dashboard.
- Remove Department and Completion inputs from the create form.
- Remove the Department filter and the Completion sort option from the toolbar.
- Remove the "By Department" view and its tab; remaining views: All, Active, Timeline, Board, Status Breakdown, Dashboard, Gallery, Calendar.
- The database columns stay in place (harmless, no migration needed) — they simply stop being shown or written.

## Technical notes

- New `src/pages/projects/components/inline/` cells: `StatusCell`, `PriorityCell`, `DateCell`, `UrlCell`, `TextCell`, all built on the existing popover/select/calendar primitives and calling `useUpdateProject`, with optimistic cache updates in `src/features/projects/hooks.ts`.
- `ProjectDialog` becomes create-only (no `project` prop path); `ProjectTable`, `GalleryView`, `BoardView`, `TimelineView`, `DashboardView`, `StatusBreakdownView` updated to use the inline cells and drop the removed fields.
- Delete `views/DepartmentsView.tsx` and `src/routes/_app/_gate/projects.departments.tsx`; strip department/completion from `ProjectsContext` filters, `SortKey`, and `ProjectsToolbar`.
- `badges.tsx`: remove `DepartmentBadge`, `departmentClass`, `CompletionBar`.
- A `canEditProjects` helper (same four roles) gates the inline editors; others see read-only values.
