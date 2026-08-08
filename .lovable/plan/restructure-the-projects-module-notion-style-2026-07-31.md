# Restructure the Projects module (Notion-style)

Rebuild the Projects page to match the reference: a grouped status system, department tagging, richer columns, and a proper set of views.

## Status system (grouped)

Replace the current 5 flat statuses with 6 statuses in 3 groups:

```text
To-do        : Backlog
In Progress  : Planning, In Progress, Paused
Complete     : Done, Cancelled
```

Colour treatment stays subtle/pastel like the rest of the app:
Backlog grey, Planning blue, In Progress amber, Paused violet, Done green, Cancelled red.

Existing status values map as: PLANNING -> Planning, ACTIVE -> In Progress,
ON_HOLD -> Paused, COMPLETED -> Done, CANCELLED -> Cancelled. Backlog is new.

## Departments

Projects get a Department field pointing at the existing Business Departments
already in the system: Finance, Human Resources, Management, Marketing,
Operations, Sales. No hardcoded list — the dropdown reads the same table the
employee profile uses, so new departments appear automatically. Each department
renders as a coloured pill (Operations green, Sales pink, Management purple,
Human Resources orange, Finance blue, Marketing teal).

## Fields per project

Project name, Department, Status, Owner (employee picker), Start date, Due date,
Priority (Low/Medium/High/Critical), Completion % (0-100 with an inline progress
bar), URL (optional link), Description.

## Views (top tab bar)

| View | What it shows |
|---|---|
| All | Full table of every project, sortable, with all columns |
| By Department | Same table grouped into collapsible sections per department, with counts |
| Active | Table filtered to Planning / In Progress / Paused only |
| Timeline | Horizontal month timeline with a bar per project from start to due date |
| Board | Kanban columns by status (grouped To-do / In Progress / Complete), drag to change status |
| Status Breakdown | Projects grouped by status with counts and completion roll-up |
| Dashboard | KPI cards + status donut + department bar chart + overdue list |
| Calendar | Existing month calendar, kept |

Toolbar on the right of the tabs: search, filter (department / status / priority /
owner), sort, and the "New" button.

## Technical notes

- Migration: add `department_id uuid references business_functions(id)`,
  `completion int not null default 0`, `url text` to `public.projects`; widen the
  status check to the 6 new values and migrate existing rows with the mapping above.
  Keep RLS/GRANTs as they are today.
- `src/api/projects.ts`: new `ProjectStatus` union, status group metadata,
  department + owner joins in `list()`, and update mutations for status/completion.
- `src/pages/projects/`: `ProjectsLayout.tsx` gets the new tab set and toolbar;
  add `views/BoardView.tsx`, `views/TimelineView.tsx`, `views/ByDepartmentView.tsx`,
  `views/StatusBreakdownView.tsx`; rework `TableView`, `DashboardView`, `GalleryView`.
- New route files under `src/routes/_app/_gate/` for each added view.
- `components/badges.tsx` gains department and completion badges; colours come
  from semantic tokens, no hardcoded hex.
- `ProjectDialog` extended with department, owner, completion and URL fields.
