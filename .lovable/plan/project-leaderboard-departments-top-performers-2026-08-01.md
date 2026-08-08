# Project Leaderboard (Departments + Top Performers)

Add a leaderboard section at the top of each project page, above the 7 department goal cards, ranking departments and individuals by how well tasks were delivered against their due dates.

## What the user sees

On `/project/:projectId`, between the project header and "Department goals":

- Two tabs (or side-by-side cards on desktop): **Departments** and **Top performers**.
- Departments: ranked list with rank badge, department name (existing department colour), score, and a compact breakdown — completed, early, on time, late, overdue-open.
- Top performers: ranked list of individuals with avatar/initials, name, their department, score, and the same breakdown. Top 3 get subtle medal styling.
- Ranking is scoped to the current project only, and counts collaboration sub-tasks for the department they were done by.
- Empty state when the project has no completed tasks yet.
- Everyone who can open the project sees the leaderboard (it is aggregate, no task detail leaks).
- Mobile: stacked cards, horizontally safe (no overflow), same as other project sections.

## Scoring

Per task, based on completion date vs due date:

| Outcome | Points |
| --- | --- |
| Completed before due date | +10, plus +1 per full day early (max +5 bonus) |
| Completed on the due date | +8 |
| Completed late | +3, minus 2 per day late (floor 0, can go to -6) |
| Still open and past due | -3 |
| Dropped | -2 |
| Open, not yet due | 0 |

Priority weight multiplier: CRITICAL x1.5, HIGH x1.25, MEDIUM x1, LOW x0.75.

Department score = sum of its tasks' points; individual score = sum of tasks assigned to them. Ties break by higher completion rate, then more tasks completed early. Rounded to whole numbers for display.

## Data gap to close

`tasks` has no completion timestamp today (only `updated_at`), so "on time / before time / late" cannot be computed reliably.

- Migration: add `completed_at timestamptz` to `public.tasks`, plus a `BEFORE UPDATE` trigger that stamps it when status becomes `COMPLETED` and clears it when the task moves back out of `COMPLETED`.
- Backfill existing completed tasks with `updated_at` as a best-effort completion time.

## Technical notes

- New `src/pages/projects/detail/leaderboard/scoring.ts` — pure functions (`scoreTask`, `rankDepartments`, `rankPeople`) so the rules are unit-testable and reusable.
- New `src/pages/projects/detail/leaderboard/ProjectLeaderboard.tsx` — presentational, fed by the already-loaded `useProjectTasks(projectId)`, `useBusinessFunctions()` and the existing employee lookup used by the task table. No new fetch layer, no new RPC.
- Rendered in `ProjectGoalsPage.tsx` above the "Department goals" heading.
- Colours via existing `src/lib/employeeColors.ts` / semantic tokens; no hardcoded hex.
- `completed_at` added to the task type in `src/api/tasks.ts` after types regenerate.
